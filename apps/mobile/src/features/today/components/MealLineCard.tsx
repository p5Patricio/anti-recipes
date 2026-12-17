import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Nutrients } from '@anti-recipes/shared';
import { Button, Card, Chip, TextField } from '../../../components/ui';
import { useT } from '../../../i18n';
import { macroLineText } from '../../recipes/labels';
import { colors } from '../../../theme/colors';
import { spacing, typography } from '../../../theme/theme';

export const QUICK_GRAM_CHIPS = [50, 100] as const;

export interface MealLineCardProps {
  readonly idKey: string;
  readonly label: string;
  readonly subtitle: string;
  readonly gramsText: string;
  readonly onChangeGrams: (val: string) => void;
  readonly gramsError?: string | null;
  readonly nutrients: Nutrients;
  readonly warning?: string | null;
  readonly onAdd?: (delta: number) => void;
  readonly onAll?: () => void;
  readonly onRemove: () => void;
}

export function MealLineCard({
  idKey,
  label,
  subtitle,
  gramsText,
  onChangeGrams,
  gramsError,
  nutrients,
  warning,
  onAdd,
  onAll,
  onRemove,
}: MealLineCardProps) {
  const t = useT();

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <View style={styles.titleWrap}>
          <Text style={typography.subheading}>{label}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>
        <Button
          testID={`remove-${idKey}`}
          label="✕"
          variant="ghost"
          compact
          onPress={onRemove}
        />
      </View>

      <TextField
        testID={`grams-${idKey}`}
        value={gramsText}
        onChangeText={onChangeGrams}
        suffix="g"
        keyboardType="decimal-pad"
        errorText={gramsError}
      />

      {onAdd || onAll ? (
        <View style={styles.chipsRow}>
          {onAdd
            ? QUICK_GRAM_CHIPS.map((d) => (
                <Chip
                  key={d}
                  testID={`chip-${idKey}-${d}`}
                  label={`+${d} g`}
                  selected={false}
                  onPress={() => onAdd(d)}
                />
              ))
            : null}
          {onAll ? (
            <Chip
              testID={`chip-${idKey}-all`}
              label={t('mealLogAllRemaining')}
              selected={false}
              onPress={onAll}
            />
          ) : null}
        </View>
      ) : null}

      <Text style={styles.macros}>{macroLineText(t, nutrients)}</Text>

      {warning ? (
        <Text testID={`warning-${idKey}`} style={styles.warning}>
          {warning}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  titleWrap: {
    flex: 1,
    gap: 2,
  },
  subtitle: {
    ...typography.caption,
    color: colors.creamMuted,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  macros: {
    ...typography.caption,
    color: colors.creamMuted,
  },
  warning: {
    ...typography.caption,
    color: colors.warning,
  },
});
