import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { StockItem } from '../../../db';
import { BottomSheetModal } from '../../../components/ui';
import { i18n, useT } from '../../../i18n';
import { formatShortDate } from '../../../lib/format';
import { colors } from '../../../theme/colors';
import { spacing, typography } from '../../../theme/theme';

export interface PantryPickerModalProps {
  readonly visible: boolean;
  readonly items: readonly StockItem[];
  readonly onSelect: (item: StockItem) => void;
  readonly onClose: () => void;
}

export function PantryPickerModal({
  visible,
  items,
  onSelect,
  onClose,
}: PantryPickerModalProps) {
  const t = useT();
  const locale = i18n.language || 'en';

  return (
    <BottomSheetModal
      visible={visible}
      title={t('mealLogAddFromPantry')}
      onClose={onClose}
      closeLabel={t('mealLogCancel')}
    >
      {items.length === 0 ? (
        <Text style={styles.empty}>{t('mealLogPantryEmpty')}</Text>
      ) : (
        <View style={styles.list}>
          {items.map((item) => (
            <Pressable
              key={item.batchItemId}
              testID={`pick-stock-${item.batchItemId}`}
              accessibilityRole="button"
              onPress={() => onSelect(item)}
              style={styles.row}
            >
              <Text style={typography.subheading}>{item.recipeName}</Text>
              <Text style={styles.sub}>
                {t('mealLogPantryItemSubtitle', {
                  grams: Math.round(item.remainingG),
                  date: formatShortDate(item.cookedOn, locale),
                })}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  empty: {
    ...typography.body,
    color: colors.creamMuted,
    textAlign: 'center',
    paddingVertical: spacing.xl,
  },
  list: {
    gap: spacing.xs,
  },
  row: {
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.outline,
    gap: 2,
  },
  sub: {
    ...typography.caption,
    color: colors.creamMuted,
  },
});
