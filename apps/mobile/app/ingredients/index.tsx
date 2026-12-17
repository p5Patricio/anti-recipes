import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { listIngredients } from '../../src/db';
import { useDb, useDbVersion } from '../../src/db/context';
import {
  Button,
  EmptyState,
  ScreenContainer,
  ScreenHeader,
  TextField,
} from '../../src/components/ui';
import { useT } from '../../src/i18n';
import { ingredientCategoryLabel } from '../../src/features/recipes/labels';
import { colors } from '../../src/theme/colors';
import { spacing, typography } from '../../src/theme/theme';

export default function IngredientLibraryScreen() {
  const db = useDb();
  const dbVersion = useDbVersion();
  const router = useRouter();
  const t = useT();
  const [query, setQuery] = useState('');

  const all = useMemo(
    () => listIngredients(db),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, dbVersion],
  );

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length === 0) return all;
    return all.filter((i) => i.name.toLowerCase().includes(q));
  }, [all, query]);

  return (
    <ScreenContainer>
      <ScreenHeader
        title={t('recipesIngredientsTitle')}
        onBack={() => router.back()}
        right={
          <Button
            testID="add-ingredient"
            label="+"
            variant="primary"
            compact
            onPress={() => router.push('/ingredients/edit' as never)}
          />
        }
      />

      <View style={styles.searchWrap}>
        <TextField
          testID="ingredient-library-search"
          value={query}
          onChangeText={setQuery}
          placeholder={t('recipesSearchIngredients')}
        />
      </View>

      {shown.length === 0 ? (
        <EmptyState
          title={
            all.length === 0
              ? t('recipesIngredientsEmpty')
              : t('recipesNoMatchingIngredients')
          }
        />
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          {shown.map((item) => (
            <Pressable
              key={item.id}
              testID={`ingredient-${item.id}`}
              accessibilityRole="button"
              onPress={() =>
                router.push({
                  pathname: '/ingredients/edit',
                  params: { id: item.id },
                } as never)
              }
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
        </ScrollView>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  searchWrap: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  list: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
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
