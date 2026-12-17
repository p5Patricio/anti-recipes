import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BottomSheetModal, TextField } from '../../../components/ui';
import { useT } from '../../../i18n';
import {
  recipeKindLabel,
  type RecipeSummaryItem,
} from '../../recipes/labels';
import { colors } from '../../../theme/colors';
import { spacing, typography } from '../../../theme/theme';

export interface RecipePickerModalProps {
  readonly visible: boolean;
  readonly recipes: readonly RecipeSummaryItem[];
  readonly onSelect: (recipe: RecipeSummaryItem) => void;
  readonly onClose: () => void;
}

export function RecipePickerModal({
  visible,
  recipes,
  onSelect,
  onClose,
}: RecipePickerModalProps) {
  const t = useT();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length === 0) return recipes;
    return recipes.filter((r) => r.recipe.name.toLowerCase().includes(q));
  }, [recipes, query]);

  const handleClose = () => {
    setQuery('');
    onClose();
  };

  return (
    <BottomSheetModal
      visible={visible}
      title={t('recipesTitle')}
      onClose={handleClose}
      closeLabel={t('recipesCancel')}
    >
      <View style={styles.searchWrap}>
        <TextField
          testID="recipe-picker-search"
          value={query}
          onChangeText={setQuery}
          placeholder={t('pantrySearchRecipes')}
        />
      </View>
      {filtered.length === 0 ? (
        <Text style={styles.empty}>{t('pantryNoMatchingRecipes')}</Text>
      ) : (
        <View style={styles.list}>
          {filtered.map((item) => (
            <Pressable
              key={item.recipe.id}
              testID={`pick-recipe-${item.recipe.id}`}
              accessibilityRole="button"
              onPress={() => {
                setQuery('');
                onSelect(item);
              }}
              style={styles.row}
            >
              <Text style={typography.subheading}>{item.recipe.name}</Text>
              <Text style={styles.sub}>
                {t('recipesCardKindYield', {
                  kind: recipeKindLabel(t, item.recipe.kind),
                  yieldFactor: item.recipe.expectedYieldFactor.toFixed(2),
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
