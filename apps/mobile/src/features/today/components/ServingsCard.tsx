import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { MetricProgress } from '@anti-recipes/shared';
import { Button, Card, StatusPill } from '../../../components/ui';
import { useT } from '../../../i18n';
import { formatNumber } from '../../../lib/format';
import { statusColor } from '../../../theme/colors';
import { spacing, typography } from '../../../theme/theme';
import { statusLabel } from './MetricBar';

export interface ServingsCardProps {
  readonly fruit: MetricProgress;
  readonly veg: MetricProgress;
  readonly onFruit: (delta: number) => void;
  readonly onVeg: (delta: number) => void;
}

export function ServingsCard({
  fruit,
  veg,
  onFruit,
  onVeg,
}: ServingsCardProps) {
  const t = useT();
  return (
    <Card testID="servings-card" style={styles.card}>
      <Text style={typography.heading}>{t('mealLogServingsTitle')}</Text>
      <ServingRow
        id="fruit"
        label={t('mealLogFruit')}
        progress={fruit}
        onStep={onFruit}
      />
      <ServingRow
        id="veg"
        label={t('mealLogVegetables')}
        progress={veg}
        onStep={onVeg}
      />
    </Card>
  );
}

function ServingRow({
  id,
  label,
  progress,
  onStep,
}: {
  readonly id: string;
  readonly label: string;
  readonly progress: MetricProgress;
  readonly onStep: (delta: number) => void;
}) {
  const t = useT();
  const range = progress.range!;

  return (
    <View style={styles.row}>
      <View style={styles.info}>
        <Text style={typography.subheading}>{label}</Text>
        <Text style={typography.caption}>
          {t('mealLogPortionsGoal', {
            range: `${formatNumber(range.min)}-${formatNumber(range.max)}`,
          })}
        </Text>
      </View>
      <StatusPill
        testID={`${id}-status`}
        label={statusLabel(t, progress.status)}
        color={statusColor(progress.status)}
      />
      <View style={styles.stepper}>
        <Button
          testID={`${id}-minus`}
          label="−"
          variant="secondary"
          compact
          disabled={progress.consumed <= 0}
          onPress={() => onStep(-1)}
        />
        <Text testID={`${id}-count`} style={styles.count}>
          {Math.round(progress.consumed)}
        </Text>
        <Button
          testID={`${id}-plus`}
          label="+"
          variant="secondary"
          compact
          onPress={() => onStep(1)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  info: {
    flex: 1,
    gap: 2,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  count: {
    ...typography.subheading,
    minWidth: 24,
    textAlign: 'center',
  },
});
