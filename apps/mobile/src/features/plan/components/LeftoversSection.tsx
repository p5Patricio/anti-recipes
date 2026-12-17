import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { StockItem } from '../../../db';
import { Card } from '../../../components/ui';
import { i18n, useT } from '../../../i18n';
import { formatShortDate } from '../../../lib/format';
import { colors } from '../../../theme/colors';
import { radius, spacing, typography } from '../../../theme/theme';

export interface LeftoversSectionProps {
  readonly items: readonly StockItem[];
  readonly selectedIds: ReadonlySet<string>;
  readonly onToggle: (batchItemId: string, use: boolean) => void;
}

export function LeftoversSection({
  items,
  selectedIds,
  onToggle,
}: LeftoversSectionProps) {
  const t = useT();
  const locale = i18n.language || 'en';

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <Text style={typography.subheading}>{t('plannerLeftoversTitle')}</Text>
        <Text style={styles.subtitle}>{t('plannerLeftoversSubtitle')}</Text>
      </View>

      {items.length === 0 ? (
        <Text style={styles.subtitle}>{t('plannerNoLeftovers')}</Text>
      ) : (
        items.map((item) => {
          const checked = selectedIds.has(item.batchItemId);
          return (
            <Pressable
              key={item.batchItemId}
              testID={`leftover-${item.batchItemId}`}
              accessibilityRole="checkbox"
              accessibilityState={{ checked }}
              onPress={() => onToggle(item.batchItemId, !checked)}
              style={styles.row}
            >
              <View style={[styles.box, checked && styles.boxChecked]}>
                {checked ? <Text style={styles.check}>✓</Text> : null}
              </View>
              <View style={styles.info}>
                <Text style={typography.body}>{item.recipeName}</Text>
                <Text style={styles.subtitle}>
                  {t('plannerLeftoverSubtitle', {
                    grams: Math.round(item.remainingG),
                    date: formatShortDate(item.cookedOn, locale),
                  })}
                </Text>
              </View>
            </Pressable>
          );
        })
      )}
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
  subtitle: {
    ...typography.caption,
    color: colors.creamMuted,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  box: {
    width: 22,
    height: 22,
    borderRadius: radius.sm / 2,
    borderWidth: 1.5,
    borderColor: colors.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxChecked: {
    backgroundColor: colors.inkRed,
    borderColor: colors.inkRed,
  },
  check: {
    color: colors.cream,
    fontSize: 13,
    fontWeight: '700',
  },
  info: {
    flex: 1,
    gap: 2,
  },
});
