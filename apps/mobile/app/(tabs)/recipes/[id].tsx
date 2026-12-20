import React, { useMemo, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { recipeNutrition } from '@anti-recipes/shared';
import {
  deleteRecipe,
  getRecipeDetail,
  ingredientPer100g,
  isRecipeInUse,
  listTools,
} from '../../../src/db';
import { notifyDbChange, useDb, useDbVersion } from '../../../src/db/context';
import {
  Button,
  Chip,
  ConfirmModal,
  EmptyState,
  ErrorBanner,
  ScreenContainer,
  ScreenHeader,
} from '../../../src/components/ui';
import { useT } from '../../../src/i18n';
import { recipeKindLabel } from '../../../src/features/recipes/labels';
import { RecipeSummaryCard } from '../../../src/features/recipes/components/RecipeSummaryCard';
import { colors } from '../../../src/theme/colors';
import { radius, spacing, typography } from '../../../src/theme/theme';

export default function RecipeDetailScreen() {
  const db = useDb();
  const dbVersion = useDbVersion();
  const router = useRouter();
  const t = useT();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const detail = useMemo(
    () => (id ? getRecipeDetail(db, id) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, id, dbVersion],
  );

  const toolNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const tool of listTools(db)) {
      map.set(tool.id, tool.name);
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, dbVersion]);

  const nutrition = useMemo(() => {
    if (!detail) return null;
    return recipeNutrition(
      detail.ingredients.map((l) => ({
        per100: ingredientPer100g(l.ingredient),
        rawGrams: l.rawG,
      })),
      detail.recipe.expectedYieldFactor,
    );
  }, [detail]);

  const handleConfirmDelete = () => {
    setConfirmDeleteOpen(false);
    if (!detail) return;
    if (isRecipeInUse(db, detail.recipe.id)) {
      setErrorBanner(t('recipesRecipeInUse'));
      return;
    }
    deleteRecipe(db, detail.recipe.id);
    notifyDbChange();
    router.back();
  };

  return (
    <ScreenContainer>
      <ScreenHeader
        title={detail?.recipe.name ?? t('recipesDetailTitleFallback')}
        onBack={() => router.back()}
        right={
          detail ? (
            <>
              <Button
                testID="edit-recipe"
                label={t('recipesEditTooltip')}
                variant="secondary"
                compact
                onPress={() =>
                  router.push({
                    pathname: '/recipes/edit',
                    params: { id: detail.recipe.id },
                  } as never)
                }
              />
              <Button
                testID="delete-recipe"
                label={t('recipesDeleteTooltip')}
                variant="danger"
                compact
                onPress={() => setConfirmDeleteOpen(true)}
              />
            </>
          ) : null
        }
      />

      {!detail || !nutrition ? (
        <EmptyState title={t('recipesRecipeMissing')} />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          {errorBanner ? (
            <ErrorBanner testID="detail-error-banner" message={errorBanner} />
          ) : null}

          {detail.recipe.imagePath ? (
            <Image
              testID="recipe-detail-photo"
              source={{ uri: detail.recipe.imagePath }}
              style={styles.heroImage}
              resizeMode="cover"
            />
          ) : null}

          <Text style={styles.kindYield}>
            {t('recipesCardKindYield', {
              kind: recipeKindLabel(t, detail.recipe.kind),
              yieldFactor: detail.recipe.expectedYieldFactor.toFixed(2),
            })}
          </Text>

          <Button
            testID="log-as-meal"
            label={t('recipesLogAsMeal')}
            variant="primary"
            onPress={() =>
              router.push({
                pathname: '/compose',
                params: { recipeId: detail.recipe.id },
              } as never)
            }
          />

          <RecipeSummaryCard nutrition={nutrition} />

          <View style={styles.section}>
            <Text style={typography.heading}>
              {t('recipesIngredientsTitle')}
            </Text>
            {detail.ingredients.map((line) => (
              <View key={line.ingredient.id} style={styles.ingredientRow}>
                <Text style={typography.body}>{line.ingredient.name}</Text>
                <Text style={styles.gramsText}>
                  {t('recipesRawGramsLine', { grams: Math.round(line.rawG) })}
                </Text>
              </View>
            ))}
          </View>

          <View style={styles.section}>
            <Text style={typography.heading}>{t('recipesSectionTools')}</Text>
            {detail.tools.length === 0 ? (
              <Text style={styles.muted}>{t('recipesNoToolsSelected')}</Text>
            ) : (
              <View style={styles.chipsWrap}>
                {detail.tools.map((tool) => (
                  <Chip key={tool.id} label={tool.name} selected={false} />
                ))}
              </View>
            )}
          </View>

          <View style={styles.section}>
            <Text style={typography.heading}>{t('recipesSectionSteps')}</Text>
            {detail.steps.length === 0 ? (
              <Text style={styles.muted}>{t('recipesNoSteps')}</Text>
            ) : (
              detail.steps.map((step, i) => {
                const meta = [
                  step.tempC !== null ? `${step.tempC} °C` : null,
                  step.minutes !== null ? `${step.minutes} min` : null,
                  step.toolId ? toolNames.get(step.toolId) ?? null : null,
                ]
                  .filter((v): v is string => v !== null)
                  .join(' · ');

                return (
                  <View key={step.id} style={styles.stepRow}>
                    <View style={styles.stepBadge}>
                      <Text style={styles.stepBadgeText}>{i + 1}</Text>
                    </View>
                    <View style={styles.stepContent}>
                      <Text style={typography.body}>{step.technique}</Text>
                      {meta.length > 0 ? (
                        <Text style={styles.muted}>{meta}</Text>
                      ) : null}
                    </View>
                  </View>
                );
              })
            )}
          </View>

          {detail.recipe.notes ? (
            <View style={styles.section}>
              <Text style={typography.heading}>{t('recipesSectionNotes')}</Text>
              <Text style={typography.body}>{detail.recipe.notes}</Text>
            </View>
          ) : null}
        </ScrollView>
      )}

      <ConfirmModal
        visible={confirmDeleteOpen}
        title={t('recipesDeleteRecipeTitle', {
          name: detail?.recipe.name ?? '',
        })}
        message={t('recipesDeleteRecipeMessage')}
        cancelLabel={t('recipesCancel')}
        confirmLabel={t('recipesDelete')}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxl * 2,
  },
  heroImage: {
    width: '100%',
    height: 200,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceRaised,
  },
  kindYield: {
    ...typography.subheading,
    color: colors.creamMuted,
  },
  section: {
    gap: spacing.sm,
  },
  ingredientRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.outline,
  },
  gramsText: {
    ...typography.body,
    color: colors.creamMuted,
  },
  muted: {
    ...typography.caption,
    color: colors.creamMuted,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  stepBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.blossom,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadgeText: {
    color: colors.cream,
    fontSize: 12,
    fontWeight: '700',
  },
  stepContent: {
    flex: 1,
    gap: 2,
  },
});
