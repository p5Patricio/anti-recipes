import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { IngredientRow } from '../../../db';
import { BottomSheetModal, TextField } from '../../../components/ui';
import { useT } from '../../../i18n';
import { colors } from '../../../theme/colors';
import { spacing, typography } from '../../../theme/theme';
import { ingredientCategoryLabel } from '../labels';

export interface IngredientPickerModalProps {
  readonly visible: boolean;
  readonly ingredients: readonly IngredientRow[];
  readonly excludeIds?: ReadonlySet<string>;
  readonly onSelect: (ingredient: IngredientRow) => void;
  readonly onClose: () => void;
}

export function IngredientPickerModal({
  visible,
  ingredients,
  excludeIds,
  onSelect,
  onClose,
}: IngredientPickerModalProps) {
  const t = useT();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ingredients.filter((item) => {
      if (excludeIds?.has(item.id)) return false;
      if (q.length === 0) return true;
      return item.name.toLowerCase().includes(q);
    });
  }, [ingredients, excludeIds, query]);

  const handleClose = () => {
    setQuery('');
    onClose();
  };

  return (
    <BottomSheetModal
      visible={visible}
      title={t('recipesIngredientsTitle')}
      onClose={handleClose}
      closeLabel={t('recipesCancel')}
    >
      <View style={styles.searchWrap}>
        <TextField
          testID="ingredient-search"
          value={query}
          onChangeText={setQuery}
          placeholder={t('recipesSearchIngredients')}
        />
      </View>
      {filtered.length === 0 ? (
        <Text style={styles.empty}>{t('recipesNoMatchingIngredients')}</Text>
      ) : (
        <View style={styles.list}>
          {filtered.map((item) => (
            <Pressable
              key={item.id}
              testID={`pick-ingredient-${item.id}`}
              accessibilityRole="button"
              onPress={() => {
                setQuery('');
                onSelect(item);
              }}
              style={styles.row}
            >
              <Text style={typography.subheading}>{item.name}</Text>
              <Text style={styles.sub}>
                {t('recipesIngredientSubtitle', {
                  category: ingredientCategoryLabel(t, item.category),
                  kcal: Math.round(item.kcal100),
                  protein: Math.round(item.protein100),
                  fat: Math.round(item.fat100),
                  carbs: Math.round(item.carbs100),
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
  searchWrap: {
    marginBottom: spacing.md,
  },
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
