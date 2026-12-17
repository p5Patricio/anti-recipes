import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Button,
  Card,
  ErrorBanner,
  NoticeBanner,
  ScreenContainer,
  ScreenHeader,
  StatusPill,
  TextField,
} from '../../../src/components/ui';
import { pendingOutbox } from '../../../src/db';
import { notifyDbChange, useDb, useDbVersion } from '../../../src/db/context';
import {
  loadCloudConfig,
  normalizeBaseUrl,
  saveCloudConfig,
} from '../../../src/cloud/config';
import { useCloudApiFactory } from '../../../src/cloud/context';
import { syncNow, type SyncProgress } from '../../../src/cloud/sync';
import { useT } from '../../../src/i18n';
import { backupEntityLabel } from '../../../src/lib/backupFiles';
import { useBackupRestore } from '../../../src/features/settings/components/BackupRestoreModals';
import { colors } from '../../../src/theme/colors';
import { spacing, typography } from '../../../src/theme/theme';

type ConnectionStatus =
  | 'idle'
  | 'checking'
  | 'connected'
  | 'unreachable'
  | 'unauthorized';

export default function CloudScreen() {
  const router = useRouter();
  const db = useDb();
  const dbVersion = useDbVersion();
  const t = useT();
  const makeApi = useCloudApiFactory();
  const restore = useBackupRestore();

  // Form loads once from SecureStore and keeps local state.
  const [baseUrl, setBaseUrl] = useState('');
  const [token, setToken] = useState('');
  const [status, setStatus] = useState<ConnectionStatus>('idle');
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [progress, setProgress] = useState<SyncProgress | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const loaded = await loadCloudConfig();
      if (cancelled) return;
      setBaseUrl(loaded.baseUrl);
      setToken(loaded.token);
      if (loaded.baseUrl.length > 0 && loaded.token.length > 0) {
        setStatus('checking');
        const res = await makeApi(loaded).checkConnection();
        if (cancelled) return;
        setStatus(
          res.ok
            ? 'connected'
            : res.error === 'unauthorized'
              ? 'unauthorized'
              : 'unreachable',
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [makeApi]);

  const pendingCount = useMemo(() => {
    const batches = pendingOutbox(db, 10_000);
    return batches.reduce((sum, batch) => sum + batch.rows.length, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, dbVersion]);

  const handleSaveConfig = async () => {
    setSaving(true);
    setInfoMessage(null);
    setErrorMessage(null);
    try {
      const normalized = {
        baseUrl: normalizeBaseUrl(baseUrl),
        token: token.trim(),
      };
      await saveCloudConfig(normalized);
      setBaseUrl(normalized.baseUrl);
      setToken(normalized.token);
      setInfoMessage(t('cloudSettingsSaved'));

      if (normalized.baseUrl.length === 0 || normalized.token.length === 0) {
        setStatus('idle');
        return;
      }

      setStatus('checking');
      const res = await makeApi(normalized).checkConnection();
      setStatus(
        res.ok
          ? 'connected'
          : res.error === 'unauthorized'
            ? 'unauthorized'
            : 'unreachable',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    setProgress(null);
    setInfoMessage(null);
    setErrorMessage(null);
    try {
      const cfg = {
        baseUrl: normalizeBaseUrl(baseUrl),
        token: token.trim(),
      };
      await saveCloudConfig(cfg);
      const api = makeApi(cfg);
      const result = await syncNow(db, api, (p) => setProgress(p));

      if ('error' in result) {
        if (result.error === 'unauthorized') {
          setStatus('unauthorized');
          setErrorMessage(t('cloudErrorUnauthorized'));
        } else if (result.error === 'unreachable') {
          setStatus('unreachable');
          setErrorMessage(t('cloudErrorUnreachable'));
        } else {
          setErrorMessage(t('cloudErrorServer'));
        }
        return;
      }

      setStatus('connected');
      notifyDbChange();
      setInfoMessage(
        result.pushed === 0
          ? t('cloudSyncUpToDate')
          : t('cloudSyncSuccess', { count: result.pushed }),
      );
    } finally {
      setProgress(null);
      setSyncing(false);
    }
  };

  const statusPill = (() => {
    switch (status) {
      case 'checking':
        return { label: t('cloudStatusChecking'), color: colors.kraft };
      case 'connected':
        return { label: t('cloudStatusConnected'), color: colors.blossom };
      case 'unauthorized':
        return { label: t('cloudStatusUnauthorized'), color: colors.error };
      case 'unreachable':
        return { label: t('cloudStatusUnreachable'), color: colors.inkRedLight };
      default:
        return { label: t('cloudStatusNotConfigured'), color: colors.creamMuted };
    }
  })();

  const busy = saving || syncing || restore.busy;

  return (
    <ScreenContainer>
      <ScreenHeader title={t('cloudTitle')} onBack={() => router.back()} />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Card style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Text style={typography.subheading}>
              {t('cloudSectionConnection')}
            </Text>
            <StatusPill
              testID="cloud-status-pill"
              label={statusPill.label}
              color={statusPill.color}
            />
          </View>

          <TextField
            testID="cloud-base-url"
            label={t('cloudBaseUrlLabel')}
            value={baseUrl}
            onChangeText={setBaseUrl}
            placeholder={t('cloudBaseUrlPlaceholder')}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
          />

          <TextField
            testID="cloud-token"
            label={t('cloudTokenLabel')}
            value={token}
            onChangeText={setToken}
            placeholder={t('cloudTokenPlaceholder')}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
          />

          <Button
            testID="cloud-save-config"
            label={t('cloudSaveSettings')}
            variant="secondary"
            disabled={busy}
            onPress={() => void handleSaveConfig()}
          />
        </Card>

        {infoMessage ? (
          <NoticeBanner
            testID="cloud-info-banner"
            message={infoMessage}
            tone="success"
          />
        ) : null}

        {errorMessage ? (
          <ErrorBanner testID="cloud-error-banner" message={errorMessage} />
        ) : null}

        <Card style={styles.sectionCard}>
          <Text style={typography.subheading}>{t('cloudSectionSync')}</Text>
          <Text testID="cloud-pending-count" style={styles.caption}>
            {pendingCount === 0
              ? t('cloudNoPendingChanges')
              : t('cloudPendingChanges', { count: pendingCount })}
          </Text>
          {progress ? (
            <Text testID="cloud-sync-progress" style={styles.progressText}>
              {t('cloudSyncProgress', {
                entity: backupEntityLabel(t, progress.entity),
                count: progress.pushedSoFar,
              })}
            </Text>
          ) : null}
          <Button
            testID="cloud-sync-now"
            label={syncing ? t('cloudSyncing') : t('cloudSyncNow')}
            variant="primary"
            disabled={busy}
            onPress={() => void handleSyncNow()}
          />
        </Card>

        <Card style={styles.sectionCard}>
          <Text style={typography.subheading}>{t('cloudSectionRestore')}</Text>
          <Text style={styles.caption}>{t('cloudRestoreDescription')}</Text>
          <Button
            testID="cloud-restore-json"
            label={t('cloudRestoreButton')}
            variant="secondary"
            disabled={busy}
            onPress={() => void restore.startRestore()}
          />
        </Card>
      </ScrollView>

      {restore.modals}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  sectionCard: {
    gap: spacing.md,
  },
  sectionHeader: {
    gap: spacing.sm,
  },
  caption: {
    ...typography.caption,
    color: colors.creamMuted,
  },
  progressText: {
    ...typography.caption,
    color: colors.blossom,
  },
});
