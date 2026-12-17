import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Button,
  Card,
  ErrorBanner,
  NoticeBanner,
  ScreenContainer,
  ScreenHeader,
} from '../../../src/components/ui';
import { useDb } from '../../../src/db/context';
import { useT } from '../../../src/i18n';
import {
  describeBackupCounts,
  exportBackupToFile,
} from '../../../src/lib/backupFiles';
import { useBackupRestore } from '../../../src/features/settings/components/BackupRestoreModals';
import { colors } from '../../../src/theme/colors';
import { spacing, typography } from '../../../src/theme/theme';

export default function BackupScreen() {
  const router = useRouter();
  const db = useDb();
  const t = useT();
  const [exporting, setExporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const restore = useBackupRestore();
  const busy = exporting || restore.busy;

  const handleExport = async () => {
    setExporting(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const result = await exportBackupToFile(db, t('backupDialogSaveTitle'));
      if (!result.exported) {
        setErrorMessage(t('backupSaveFailed'));
        return;
      }
      const counts = describeBackupCounts(t, result.counts);
      setStatusMessage(
        t('backupSaved', { count: result.totalRows, counts }),
      );
    } catch {
      setErrorMessage(t('backupSaveFailed'));
    } finally {
      setExporting(false);
    }
  };

  return (
    <ScreenContainer>
      <ScreenHeader title={t('backupTitle')} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content}>
        <Card testID="backup-privacy-note" style={styles.noteCard}>
          <Text style={styles.noteText}>{t('backupPrivacyNote')}</Text>
        </Card>

        {statusMessage ? (
          <NoticeBanner
            testID="backup-status-banner"
            message={statusMessage}
            tone="success"
          />
        ) : null}

        {errorMessage ? (
          <ErrorBanner testID="backup-error-banner" message={errorMessage} />
        ) : null}

        <View style={styles.actions}>
          <Button
            testID="export-backup"
            label={t('backupExport')}
            variant="primary"
            disabled={busy}
            onPress={() => void handleExport()}
          />
          <Button
            testID="import-backup"
            label={t('backupImport')}
            variant="secondary"
            disabled={busy}
            onPress={() => void restore.startRestore()}
          />
        </View>

        <Text style={styles.helper}>{t('backupMergeWarning')}</Text>
      </ScrollView>

      {restore.modals}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  noteCard: {
    borderColor: colors.kraft,
  },
  noteText: {
    ...typography.body,
    color: colors.cream,
  },
  actions: {
    gap: spacing.md,
  },
  helper: {
    ...typography.caption,
    color: colors.creamMuted,
  },
});
