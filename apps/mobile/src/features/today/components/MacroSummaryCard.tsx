import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { DaySummary, MetricProgress } from '@anti-recipes/shared';
import { Card, NoticeBanner, StatusPill } from '../../../components/ui';
import { useT } from '../../../i18n';
import { statusColor } from '../../../theme/colors';
import { spacing, typography } from '../../../theme/theme';
import { MetricBar, rangeText } from './MetricBar';

export function MacroSummaryCard({ summary }: { readonly summary: DaySummary }) {
  const t = useT();

  // Derived from the rounded values MetricBar shows, so the texts agree.
  const remainingParams = (p: MetricProgress) => {
    const diff = Math.round(p.target) - Math.round(p.consumed);
    return {
      context: diff >= 0 ? 'left' : 'over',
      amount: Math.abs(diff),
    };
  };

  const leftText = (p: MetricProgress, unit: string) =>
    t('mealLogRemaining', { ...remainingParams(p), unit });

  const withRangeText = (
    key: 'mealLogRangeWithRemaining' | 'mealLogConfiguredWithRemaining',
    p: MetricProgress,
    unit: string,
  ) =>
    t(key, {
      ...remainingParams(p),
      range: rangeText(p, unit),
      unit,
    });

  return (
    <Card testID="macro-summary" style={styles.card}>
      <Text style={typography.heading}>{t('mealLogMacrosTitle')}</Text>

      <MetricBar
        testID="bar-kcal"
        label={t('mealLogCalories')}
        progress={summary.kcal}
        unit="kcal"
        detail={withRangeText('mealLogRangeWithRemaining', summary.kcal, 'kcal')}
      />

      <MetricBar
        testID="bar-protein"
        label={t('mealLogProtein')}
        progress={summary.protein}
        unit="g"
        detail={leftText(summary.protein, 'g')}
      />

      <MetricBar
        testID="bar-fat"
        label={t('mealLogFat')}
        progress={summary.fat}
        unit="g"
        detail={leftText(summary.fat, 'g')}
      />

      <MetricBar
        testID="bar-carbs"
        label={t('mealLogCarbs')}
        progress={summary.carbs}
        unit="g"
        detail={withRangeText(
          'mealLogConfiguredWithRemaining',
          summary.carbs,
          'g',
        )}
      />

      <MetricBar
        testID="bar-fiber"
        label={t('mealLogFiber')}
        progress={summary.fiber}
        unit="g"
        detail={t('mealLogRangeOnly', { range: rangeText(summary.fiber, 'g') })}
      />

      {summary.carbsOutsideConfiguredRange ? (
        <NoticeBanner
          testID="carbs-info"
          message={t('mealLogCarbsDerivedInfo', {
            grams: Math.round(summary.carbs.target),
          })}
        />
      ) : null}

      <View style={styles.chipsRow}>
        <StatusPill
          testID="status-kcal"
          color={statusColor(summary.kcal.status)}
          label={t('mealLogCaloriesStatus', { context: summary.kcal.status })}
        />
        <StatusPill
          testID="status-fiber"
          color={statusColor(summary.fiber.status)}
          label={t('mealLogFiberStatus', { context: summary.fiber.status })}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});
