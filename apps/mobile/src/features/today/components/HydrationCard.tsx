import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { MetricProgress } from '@anti-recipes/shared';
import { Button, Card, StatusPill } from '../../../components/ui';
import { useT } from '../../../i18n';
import { statusColor } from '../../../theme/colors';
import { spacing, typography } from '../../../theme/theme';
import { MetricBar, rangeText, statusLabel } from './MetricBar';

export const HYDRATION_QUICK_AMOUNTS = [250, 500, 750] as const;

export interface HydrationCardProps {
  readonly water: MetricProgress;
  readonly onAdd: (ml: number) => void;
  readonly onCustom: () => void;
  readonly onUndo: (() => void) | null;
}

export function HydrationCard({
  water,
  onAdd,
  onCustom,
  onUndo,
}: HydrationCardProps) {
  const t = useT();

  return (
    <Card testID="hydration-card" style={styles.card}>
      <View style={styles.header}>
        <Text style={typography.heading}>{t('mealLogHydrationTitle')}</Text>
        <StatusPill
          testID="status-water"
          label={statusLabel(t, water.status)}
          color={statusColor(water.status)}
        />
      </View>

      <MetricBar
        testID="bar-water"
        label={t('mealLogWater')}
        progress={water}
        unit="ml"
        detail={t('mealLogGoalRange', { range: rangeText(water, 'ml') })}
      />

      <View style={styles.actions}>
        {HYDRATION_QUICK_AMOUNTS.map((ml) => (
          <Button
            key={ml}
            testID={`hydration-add-${ml}`}
            label={`+${ml} ml`}
            variant="secondary"
            compact
            onPress={() => onAdd(ml)}
          />
        ))}
        <Button
          testID="hydration-custom"
          label={t('mealLogCustom')}
          variant="secondary"
          compact
          onPress={onCustom}
        />
        <Button
          testID="hydration-undo"
          label={t('mealLogUndoLast')}
          variant="ghost"
          compact
          disabled={onUndo === null}
          onPress={onUndo ?? undefined}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});
