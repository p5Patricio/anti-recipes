import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { MealSlotSummary, Range } from '@anti-recipes/shared';
import { Card } from '../../../components/ui';
import { useT } from '../../../i18n';
import { formatNumber, withAlpha } from '../../../lib/format';
import { colors, statusColor } from '../../../theme/colors';
import { radius, spacing, typography } from '../../../theme/theme';

export function ProteinDistributionCard({
  slots,
  band,
}: {
  readonly slots: readonly MealSlotSummary[];
  readonly band: Range;
}) {
  const t = useT();
  const scaleMax = Math.max(
    band.max * 1.25,
    ...slots.map((s) => s.proteinG),
    1,
  );
  const bandStartPct = (band.min / scaleMax) * 100;
  const bandWidthPct = ((band.max - band.min) / scaleMax) * 100;

  return (
    <Card testID="protein-distribution" style={styles.card}>
      <View style={styles.header}>
        <Text style={typography.heading}>{t('mealLogProteinPerMealTitle')}</Text>
        <Text style={typography.caption}>
          {t('mealLogProteinBand', {
            range: `${formatNumber(band.min)}-${formatNumber(band.max)} g`,
          })}
        </Text>
      </View>

      {slots.map((s) => {
        const barColor = s.isEmpty
          ? colors.kraft
          : s.proteinStatus
            ? statusColor(s.proteinStatus)
            : colors.kraft;
        const pct = Math.min(100, Math.max(0, (s.proteinG / scaleMax) * 100));

        return (
          <View key={s.slot} style={styles.row}>
            <Text style={styles.slotLabel}>
              {t('mealLogMealN', { slot: s.slot })}
            </Text>
            <View testID={`protein-bar-${s.slot}`} style={styles.track}>
              <View
                style={[
                  styles.bandOverlay,
                  { left: `${bandStartPct}%`, width: `${bandWidthPct}%` },
                ]}
              />
              <View
                style={[
                  styles.barFill,
                  { width: `${pct}%`, backgroundColor: barColor },
                ]}
              />
            </View>
            <Text style={styles.gramsLabel}>
              {s.isEmpty ? '-' : `${Math.round(s.proteinG)} g`}
            </Text>
          </View>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
  },
  header: {
    gap: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  slotLabel: {
    ...typography.caption,
    color: colors.cream,
    width: 60,
  },
  track: {
    flex: 1,
    height: 14,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceRaised,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
  },
  bandOverlay: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    backgroundColor: withAlpha(colors.statusWithin, 0.25),
  },
  barFill: {
    height: 8,
    borderRadius: 4,
  },
  gramsLabel: {
    ...typography.caption,
    color: colors.cream,
    width: 52,
    textAlign: 'right',
  },
});
