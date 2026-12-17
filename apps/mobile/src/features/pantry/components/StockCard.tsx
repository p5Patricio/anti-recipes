import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { scaleNutrients } from '@anti-recipes/shared';
import type { StockItem } from '../../../db';
import { StatusPill } from '../../../components/ui';
import { i18n, useT } from '../../../i18n';
import { formatShortDate } from '../../../lib/format';
import { macroLineText } from '../../recipes/labels';
import { colors } from '../../../theme/colors';
import { radius, spacing, typography } from '../../../theme/theme';

export interface StockCardProps {
  readonly item: StockItem;
  readonly onPress: () => void;
}

export function StockCard({ item, onPress }: StockCardProps) {
  const t = useT();
  const locale = i18n.language || 'en';
  const left = Math.max(0, item.remainingG);
  const per100 = scaleNutrients(item.nutrientsPerCookedGram, 100);
  const barColor = item.isEmpty
    ? colors.statusAbove
    : item.isLow
      ? colors.statusBelow
      : colors.statusWithin;

  return (
    <Pressable
      testID={`stock-card-${item.batchItemId}`}
      accessibilityRole="button"
      onPress={onPress}
      style={styles.card}
    >
      <View style={styles.header}>
        <View style={styles.titleWrap}>
          <Text style={typography.subheading}>{item.recipeName}</Text>
          <Text style={styles.sub}>
            {t('pantryCooked', { date: formatShortDate(item.cookedOn, locale) })}
          </Text>
        </View>
        {item.isEmpty ? (
          <StatusPill label={t('pantryStatusEmpty')} color={colors.statusAbove} />
        ) : item.isLow ? (
          <StatusPill label={t('pantryStatusLow')} color={colors.statusBelow} />
        ) : null}
      </View>

      <Text style={typography.body}>
        {t('pantryGramsLeft', {
          left: Math.round(left),
          total: Math.round(item.cookedTotalG),
        })}
      </Text>

      <View style={styles.track}>
        <View
          style={[
            styles.fill,
            {
              width: `${Math.round(item.remainingFraction * 100)}%`,
              backgroundColor: barColor,
            },
          ]}
        />
      </View>

      <Text style={styles.macros}>{macroLineText(t, per100)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.outline,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  titleWrap: {
    flex: 1,
    gap: 2,
  },
  sub: {
    ...typography.caption,
    color: colors.creamMuted,
  },
  track: {
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceRaised,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radius.pill,
  },
  macros: {
    ...typography.caption,
    color: colors.creamMuted,
  },
});
