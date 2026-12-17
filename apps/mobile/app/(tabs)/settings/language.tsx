import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Card,
  ScreenContainer,
  ScreenHeader,
} from '../../../src/components/ui';
import { createSettingsLocaleStorage, syncSeedNames } from '../../../src/db';
import { notifyDbChange, useDb } from '../../../src/db/context';
import {
  getLocaleOverride,
  setLocaleOverride,
  useT,
  type LocaleOverride,
} from '../../../src/i18n';
import { colors } from '../../../src/theme/colors';
import { spacing, typography } from '../../../src/theme/theme';

const LANGUAGE_OPTIONS: ReadonlyArray<{
  readonly value: LocaleOverride;
  readonly labelKey: string;
}> = [
  { value: 'system', labelKey: 'settingsLanguageSystem' },
  { value: 'en', labelKey: 'settingsLanguageEnglish' },
  { value: 'es', labelKey: 'settingsLanguageSpanish' },
];

export default function LanguageScreen() {
  const router = useRouter();
  const db = useDb();
  const t = useT();
  const [selected, setSelected] = useState<LocaleOverride>(() =>
    getLocaleOverride(),
  );
  const [busy, setBusy] = useState(false);

  const handleSelect = async (choice: LocaleOverride) => {
    if (busy) return;
    setBusy(true);
    try {
      const storage = createSettingsLocaleStorage(db);
      const effective = await setLocaleOverride(choice, storage);
      syncSeedNames(db, effective);
      notifyDbChange();
      setSelected(choice);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenContainer>
      <ScreenHeader
        title={t('settingsLanguageTitle')}
        onBack={() => router.back()}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.subtitle}>{t('settingsLanguageSubtitle')}</Text>
        <View style={styles.list}>
          {LANGUAGE_OPTIONS.map((opt) => {
            const isSelected = selected === opt.value;
            return (
              <Pressable
                key={opt.value}
                testID={`language-option-${opt.value}`}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
                disabled={busy}
                onPress={() => void handleSelect(opt.value)}
              >
                <Card
                  style={[
                    styles.optionCard,
                    isSelected ? styles.optionCardSelected : undefined,
                  ]}
                >
                  <Text style={typography.subheading}>{t(opt.labelKey)}</Text>
                  <Text style={styles.check}>
                    {isSelected ? '✓' : ''}
                  </Text>
                </Card>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  subtitle: {
    ...typography.caption,
    color: colors.creamMuted,
  },
  list: {
    gap: spacing.sm,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  optionCardSelected: {
    borderColor: colors.inkRed,
  },
  check: {
    color: colors.blossom,
    fontSize: 18,
    fontWeight: '700',
  },
});
