import React, { useCallback, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  ENTITY_NAMES,
  parseBackup,
  type BackupV3,
} from '@anti-recipes/shared';
import { importBackup } from '../../../db';
import { notifyDbChange, useDb } from '../../../db/context';
import { Button } from '../../../components/ui';
import { useT } from '../../../i18n';
import { withAlpha } from '../../../lib/format';
import {
  backupEntityLabel,
  countBackupRows,
  formatParseBackupError,
  pickBackupJson,
} from '../../../lib/backupFiles';
import { colors } from '../../../theme/colors';
import { radius, spacing, typography } from '../../../theme/theme';

export interface UseBackupRestoreResult {
  readonly busy: boolean;
  readonly startRestore: () => Promise<void>;
  readonly modals: React.ReactNode;
}

function formatExportTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/**
 * Shared pick -> parseBackup -> confirm -> importBackup flow used by both
 * Settings > Backup and Settings > Cloud ("Restore from JSON").
 *
 * Accepts v3 backups as well as legacy Flutter v1/v2 backups via `parseBackup`.
 */
export function useBackupRestore(): UseBackupRestoreResult {
  const db = useDb();
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [pendingBackup, setPendingBackup] = useState<BackupV3 | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successCount, setSuccessCount] = useState<number | null>(null);

  const startRestore = useCallback(async () => {
    setBusy(true);
    try {
      const picked = await pickBackupJson();
      if (picked.canceled) return;
      if ('error' in picked) {
        setErrorMessage(t('backupErrorUnreadable'));
        return;
      }

      const parsed = parseBackup(picked.content);
      if (!parsed.ok) {
        setErrorMessage(
          formatParseBackupError(t, parsed.error, parsed.detail),
        );
        return;
      }

      setPendingBackup(parsed.backup);
    } catch {
      setErrorMessage(t('backupImportFailedGeneric'));
    } finally {
      setBusy(false);
    }
  }, [t]);

  const handleConfirmImport = useCallback(() => {
    if (!pendingBackup) return;
    setBusy(true);
    try {
      const { applied } = importBackup(db, pendingBackup);
      notifyDbChange();
      setPendingBackup(null);
      setSuccessCount(applied);
    } catch {
      setPendingBackup(null);
      setErrorMessage(t('backupImportFailedGeneric'));
    } finally {
      setBusy(false);
    }
  }, [db, pendingBackup, t]);

  const pendingCounts = pendingBackup ? countBackupRows(pendingBackup) : null;

  const modals = (
    <>
      {pendingBackup && pendingCounts ? (
        <Modal
          visible
          transparent
          animationType="fade"
          onRequestClose={() => setPendingBackup(null)}
        >
          <View style={styles.modalBackdrop}>
            <View testID="confirm-import-dialog" style={styles.modalCard}>
              <Text style={typography.heading}>
                {t('backupConfirmMergeTitle')}
              </Text>
              <ScrollView style={styles.modalBody}>
                <View style={styles.modalContent}>
                  <Text style={styles.bodyText}>
                    {t('backupExportedOn', {
                      stamp: formatExportTimestamp(pendingBackup.exportedAt),
                    })}
                  </Text>
                  <Text style={styles.bodyText}>
                    {t('backupConfirmMergeIntro')}
                  </Text>
                  {pendingCounts.total === 0 ? (
                    <Text style={styles.mutedText}>
                      {t('backupEmptyBackup')}
                    </Text>
                  ) : (
                    ENTITY_NAMES.map((entity) => {
                      const count = pendingCounts.counts[entity];
                      if (count <= 0) return null;
                      return (
                        <Text
                          key={entity}
                          testID={`import-count-${entity}`}
                          style={styles.countLine}
                        >
                          {t('backupCountEntry', {
                            label: backupEntityLabel(t, entity),
                            count,
                          })}
                        </Text>
                      );
                    })
                  )}
                </View>
              </ScrollView>
              <View style={styles.modalActions}>
                <Button
                  testID="cancel-import"
                  label={t('backupCancel')}
                  variant="ghost"
                  onPress={() => setPendingBackup(null)}
                />
                <Button
                  testID="confirm-import"
                  label={t('backupConfirmMergeButton')}
                  variant="primary"
                  disabled={busy}
                  onPress={handleConfirmImport}
                />
              </View>
            </View>
          </View>
        </Modal>
      ) : null}

      {errorMessage !== null ? (
        <Modal
          visible
          transparent
          animationType="fade"
          onRequestClose={() => setErrorMessage(null)}
        >
          <View style={styles.modalBackdrop}>
            <View testID="import-error" style={styles.modalCard}>
              <Text style={typography.heading}>
                {t('backupImportFailedTitle')}
              </Text>
              <Text style={styles.bodyText}>
                {t('backupImportFailedBody', { message: errorMessage })}
              </Text>
              <View style={styles.modalActions}>
                <Button
                  testID="dismiss-import-error"
                  label={t('backupOk')}
                  variant="primary"
                  onPress={() => setErrorMessage(null)}
                />
              </View>
            </View>
          </View>
        </Modal>
      ) : null}

      {successCount !== null ? (
        <Modal
          visible
          transparent
          animationType="fade"
          onRequestClose={() => setSuccessCount(null)}
        >
          <View style={styles.modalBackdrop}>
            <View testID="import-success" style={styles.modalCard}>
              <Text style={typography.heading}>
                {t('backupRestoredTitle')}
              </Text>
              <Text style={styles.bodyText}>
                {successCount === 0
                  ? t('backupMergedNoChanges')
                  : t('backupMergedBody', { count: successCount })}
              </Text>
              <View style={styles.modalActions}>
                <Button
                  testID="dismiss-import-success"
                  label={t('backupOk')}
                  variant="primary"
                  onPress={() => setSuccessCount(null)}
                />
              </View>
            </View>
          </View>
        </Modal>
      ) : null}
    </>
  );

  return { busy, startRestore, modals };
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: withAlpha(colors.ink, 0.78),
    justifyContent: 'center',
    padding: spacing.xl,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.outline,
    padding: spacing.xl,
    gap: spacing.md,
    maxHeight: '80%',
  },
  modalBody: {
    flexGrow: 0,
  },
  modalContent: {
    gap: spacing.sm,
  },
  bodyText: {
    ...typography.body,
    color: colors.cream,
  },
  mutedText: {
    ...typography.body,
    color: colors.creamMuted,
  },
  countLine: {
    ...typography.caption,
    color: colors.cream,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
});
