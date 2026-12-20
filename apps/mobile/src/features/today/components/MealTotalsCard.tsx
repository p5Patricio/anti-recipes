import React from 'react';
import { StyleSheet, Text } from 'react-native';
import type {
  DayType,
  Nutrients,
  Range,
  TargetStatus,
} from '@anti-recipes/shared';
import { Card, StatusPill } from '../../../components/ui';
import { useT } from '../../../i18n';
import { formatNumber } from '../../../lib/format';
import { macroLineText } from '../../recipes/labels';
import { colors } from '../../../theme/colors';
import { spacing, typography } from '../../../theme/theme';

export interface MealTotalsCardProps {
  readonly totals: Nutrients;
  readonly proteinRange: Range;
  readonly proteinStatus: TargetStatus;
  readonly proteinOutsideG: number;
  readonly dayType: DayType;
  readonly remainingKcal: number;
  readonly remainingCarbsG: number;
}

export function MealTotalsCard({
  totals,
  proteinRange,
  proteinStatus,
  proteinOutsideG,
  dayType,
  remainingKcal,
  remainingCarbsG,
}: MealTotalsCardProps) {
  const t = useT();
  const range = `${formatNumber(proteinRange.min)}-${formatNumber(proteinRange.max)} g`;

  const proteinText = () => {
    switch (proteinStatus) {
      case 'within':
        return t('mealLogMealProteinOnTarget', { range });
      case 'below':
        return t('mealLogMealProteinBelow', {
          grams: Math.round(Math.abs(proteinOutsideG)),
          range,
        });
      case 'above':
        return t('mealLogMealProteinAbove', {
          grams: Math.round(proteinOutsideG),
          range,
        });
    }
  };

  const pillColor =
    proteinStatus === 'within' ? colors.statusWithin : colors.statusAbove;

  return (
    <Card testID="meal-totals" style={styles.card}>
      <Text style={typography.subheading}>{macroLineText(t, totals)}</Text>
      <StatusPill
        testID="protein-status"
        label={proteinText()}
        color={pillColor}
      />
      <Text testID="day-remaining" style={styles.remaining}>
        {t('mealLogDayRemaining', {
          context: dayType,
          kcal: Math.round(remainingKcal),
          carbs: Math.round(remainingCarbsG),
        })}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
    padding: spacing.md,
  },
  remaining: {
    ...typography.caption,
    color: colors.creamMuted,
  },
});
