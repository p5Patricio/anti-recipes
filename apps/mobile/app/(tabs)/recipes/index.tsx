import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { RECIPE_KINDS, type RecipeKind } from '@anti-recipes/shared';
import { listRecipeLines, listRecipes } from '../../../src/db';
import { useDb, useDbVersion } from '../../../src/db/context';
import {
  Button,
  Chip,
  EmptyState,
  ScreenContainer,
  ScreenHeader,
  TextField,
} from '../../../src/components/ui';
import { useT } from '../../../src/i18n';
import {
  buildRecipeSummaries,
  recipeKindLabel,
} from '../../../src/features/recipes/labels';
import { RecipeCard } from '../../../src/features/recipes/components/RecipeCard';
import { spacing } from '../../../src/theme/theme';

export default function RecipesTabScreen() {
  const db = useDb();
  const dbVersion = useDbVersion();
  const router = useRouter();
  const t = useT();

  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<RecipeKind | null>(null);

  const summaries = useMemo(() => {
    const allRecipes = listRecipes(db);
    const allLines = listRecipeLines(db);
    return buildRecipeSummaries(allRecipes, allLines);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, dbVersion]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return summaries.filter((s) => {
      if (kindFilter !== null && s.recipe.kind !== kindFilter) return false;
      if (q.length > 0 && !s.recipe.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [summaries, kindFilter, query]);

  return (
    <ScreenContainer>
      <ScreenHeader
        title={t('recipesTitle')}
        right={
          <>
            <Button
              testID="open-ingredients"
              label={t('recipesIngredientsTooltip')}
              variant="secondary"
              compact
              onPress={() => router.push('/ingredients' as never)}
            />
            <Button
              testID="open-tools"
              label={t('recipesToolsTooltip')}
              variant="secondary"
              compact
              onPress={() => router.push('/tools' as never)}
            />
            <Button
              testID="add-recipe"
              label="+"
              variant="primary"
              compact
              onPress={() => router.push('/recipes/edit' as never)}
            />
          </>
        }
      />

      <View style={styles.controls}>
        <TextField
          testID="recipe-search"
          value={query}
          onChangeText={setQuery}
          placeholder={t('recipesSearchPlaceholder')}
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          <Chip
            testID="filter-all"
            label={t('recipesFilterAll')}
            selected={kindFilter === null}
            onPress={() => setKindFilter(null)}
          />
          {RECIPE_KINDS.map((kind) => (
            <Chip
              key={kind}
              testID={`filter-${kind}`}
              label={recipeKindLabel(t, kind)}
              selected={kindFilter === kind}
              onPress={() => setKindFilter(kind)}
            />
          ))}
        </ScrollView>
      </View>

      {shown.length === 0 ? (
        <EmptyState
          title={
            summaries.length > 0
              ? t('recipesEmptyFilteredTitle')
              : t('recipesEmptyTitle')
          }
          body={
            summaries.length > 0
              ? t('recipesEmptyFilteredBody')
              : t('recipesEmptyBody')
          }
        />
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          {shown.map((item) => (
            <RecipeCard
              key={item.recipe.id}
              id={item.recipe.id}
              name={item.recipe.name}
              kind={item.recipe.kind}
              yieldFactor={item.recipe.expectedYieldFactor}
              imagePath={item.recipe.imagePath}
              per100Cooked={item.nutrition.per100Cooked}
              onPress={() =>
                router.push({
                  pathname: '/recipes/[id]',
                  params: { id: item.recipe.id },
                } as never)
              }
            />
          ))}
        </ScrollView>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  controls: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.sm,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    paddingBottom: spacing.sm,
  },
  list: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
});
