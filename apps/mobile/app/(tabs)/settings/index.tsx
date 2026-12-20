import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Card,
  ScreenContainer,
  ScreenHeader,
} from '../../../src/components/ui';
import { getLocaleOverride, useT } from '../../../src/i18n';
import { useDbVersion } from '../../../src/db/context';
import { colors } from '../../../src/theme/colors';
import { spacing, typography } from '../../../src/theme/theme';

interface SettingsRowProps {
  readonly testID: string;
  readonly title: string;
  readonly subtitle: string;
  readonly onPress: () => void;
}

function SettingsRow({ testID, title, subtitle, onPress }: SettingsRowProps) {
  return (
    <Pressable testID={testID} accessibilityRole="button" onPress={onPress}>
      <Card style={styles.rowCard}>
        <View style={styles.rowText}>
          <Text style={typography.subheading}>{title}</Text>
          <Text style={styles.rowSubtitle}>{subtitle}</Text>
        </View>
        <Text style={styles.chevron}>›</Text>
      </Card>
    </Pressable>
  );
}

export default function SettingsScreen() {
  const router = useRouter();
  const t = useT();
  // Subscribe to DB version so language override label refreshes after changes.
  useDbVersion();

  const override = getLocaleOverride();
  const languageLabel =
    override === 'en'
      ? t('settingsLanguageEnglish')
      : override === 'es'
        ? t('settingsLanguageSpanish')
        : t('settingsLanguageSystem');

  return (
    <ScreenContainer>
      <ScreenHeader title={t('settingsTitle')} />
      <ScrollView contentContainerStyle={styles.content}>
        <SettingsRow
          testID="settings-targets-tile"
          title={t('settingsNutritionTargetsTitle')}
          subtitle={t('settingsNutritionTargetsSubtitle')}
          onPress={() => router.push('/targets' as never)}
        />
        <SettingsRow
          testID="settings-backup-tile"
          title={t('settingsBackupTitle')}
          subtitle={t('settingsBackupSubtitle')}
          onPress={() => router.push('/settings/backup' as never)}
        />
        <SettingsRow
          testID="settings-cloud-tile"
          title={t('settingsCloudTitle')}
          subtitle={t('settingsCloudSubtitle')}
          onPress={() => router.push('/settings/cloud' as never)}
        />
        <SettingsRow
          testID="settings-language-tile"
          title={t('settingsLanguageTitle')}
          subtitle={languageLabel}
          onPress={() => router.push('/settings/language' as never)}
        />
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  rowText: {
    flex: 1,
    gap: spacing.xs,
  },
  rowSubtitle: {
    ...typography.caption,
    color: colors.creamMuted,
  },
  chevron: {
    color: colors.creamMuted,
    fontSize: 22,
    fontWeight: '600',
  },
});
