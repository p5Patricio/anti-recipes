import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { MetricProgress, TargetStatus } from '@anti-recipes/shared';
import type { TFunction } from 'i18next';
import { StatusPill } from '../../../components/ui';
import { colors, statusColor } from '../../../theme/colors';
import { radius, spacing, typography } from '../../../theme/theme';
import { formatNumber } from '../../../lib/format';

export function statusLabel(t: TFunction, status: TargetStatus): string {
  switch (status) {
    case 'within':
      return t('mealLogStatusOnTarget');
    case 'below':
      return t('mealLogStatusBelow');
    case 'above':
      return t('mealLogStatusAbove');
  }
}

export function rangeText(p: MetricProgress, unit: string): string {
  const r = p.range!;
  return `${formatNumber(r.min)}-${formatNumber(r.max)} ${unit}`;
}

export function TargetStatusChip({
  status,
  label,
  testID,
}: {
  readonly status: TargetStatus;
  readonly label?: string;
  readonly testID?: string;
}) {
  return (
    <StatusPill
      testID={testID}
      label={label ?? ''}
      color={statusColor(status)}
    />
  );
}

export interface MetricBarProps {
  readonly testID?: string;
  readonly label: string;
  readonly progress: MetricProgress;
  readonly unit: string;
  readonly detail: string;
}

export function MetricBar({
  testID,
  label,
  progress,
  unit,
  detail,
}: MetricBarProps) {
  const fillColor = statusColor(progress.status);
  const pct = Math.max(0, Math.min(1, progress.fraction)) * 100;

  return (
    <View testID={testID} style={styles.wrap}>
      <View style={styles.topRow}>
        <Text style={typography.subheading}>{label}</Text>
        <Text style={typography.body}>
          {`${Math.round(progress.consumed)} / ${Math.round(progress.target)} ${unit}`}
        </Text>
      </View>
      <View style={styles.track}>
        <View
          testID={testID ? `${testID}-fill` : undefined}
          style={[
            styles.fill,
            { width: `${pct}%`, backgroundColor: fillColor },
          ]}
        />
      </View>
      <Text style={styles.detail}>{detail}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.xs,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  track: {
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceRaised,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radius.pill,
  },
  detail: {
    ...typography.caption,
    color: colors.creamMuted,
  },
});
