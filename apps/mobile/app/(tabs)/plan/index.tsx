import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  PLAN_ROLES,
  consecutiveDays,
  isBaseRole,
  type PlanRole,
} from '@anti-recipes/shared';
import {
  listIngredients,
  listRecipeLines,
  listRecipes,
  loadStock,
} from '../../../src/db';
import {
  notifyDbChange,
  useDb,
  useDbVersion,
  useToday,
} from '../../../src/db/context';
import {
  Button,
  ScreenContainer,
  ScreenHeader,
} from '../../../src/components/ui';
import { useT } from '../../../src/i18n';
import { buildRecipeSummaries } from '../../../src/features/recipes/labels';
import { IngredientPickerModal } from '../../../src/features/recipes/components/IngredientPickerModal';
import { RecipePickerModal } from '../../../src/features/pantry/components/RecipePickerModal';
import {
  DEFAULT_SIDE_GRAMS_PER_MEAL,
  buildBatchPlanFromSelection,
  loadPlanSelection,
  savePlanSelection,
  type PlanSelection,
} from '../../../src/features/plan/persistence';
import { DayRangeSelector } from '../../../src/features/plan/components/DayRangeSelector';
import { RolePickerCard } from '../../../src/features/plan/components/RolePickerCard';
import { FreshAdditionsSection } from '../../../src/features/plan/components/FreshAdditionsSection';
import { LeftoversSection } from '../../../src/features/plan/components/LeftoversSection';
import {
  DayNeedCard,
  PlanTotalsCard,
  PlannedRecipeCard,
} from '../../../src/features/plan/components/PlanResults';
import { colors } from '../../../src/theme/colors';
import { spacing, typography } from '../../../src/theme/theme';

export default function PlanTabScreen() {
  const db = useDb();
  const dbVersion = useDbVersion();
  const today = useToday();
  const router = useRouter();
  const t = useT();

  const [selection, setSelection] = useState<PlanSelection>(() =>
    loadPlanSelection(db, today),
  );
  const [pickingRole, setPickingRole] = useState<PlanRole | null>(null);
  const [freshPickerOpen, setFreshPickerOpen] = useState(false);

  const updateSelection = (updater: (prev: PlanSelection) => PlanSelection) => {
    const next = updater(selection);
    setSelection(next);
    savePlanSelection(db, next);
    notifyDbChange();
  };

  const summaries = useMemo(
    () => buildRecipeSummaries(listRecipes(db), listRecipeLines(db)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, dbVersion],
  );
  const allIngredients = useMemo(
    () => listIngredients(db),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, dbVersion],
  );
  const stock = useMemo(
    () => loadStock(db).filter((s) => s.remainingG > 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, dbVersion],
  );

  const batchPlan = useMemo(
    () => buildBatchPlanFromSelection(db, selection),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, selection, dbVersion],
  );

  const recipeNameById = useMemo(
    () => new Map(summaries.map((s) => [s.recipe.id, s.recipe.name])),
    [summaries],
  );
  const ingredientById = useMemo(
    () => new Map(allIngredients.map((i) => [i.id, i])),
    [allIngredients],
  );
  const leftoverIdSet = useMemo(
    () => new Set(selection.leftoverIds),
    [selection.leftoverIds],
  );
  const freshIdSet = useMemo(
    () => new Set(selection.fresh.map((f) => f.ingredientId)),
    [selection.fresh],
  );

  const dates = consecutiveDays(selection.from, selection.dayCount);
  const dayTypes = dates.map((_, idx) =>
    batchPlan ? batchPlan.days[idx]?.dayType ?? null : null,
  );

  const cookingRecipes = batchPlan
    ? batchPlan.recipes.filter((r) => r.isNeeded)
    : [];
  const hasCoverage = batchPlan
    ? batchPlan.recipes.some((r) => r.isNeeded) ||
      batchPlan.fresh.length > 0 ||
      batchPlan.leftovers.length > 0
    : false;

  return (
    <ScreenContainer>
      <ScreenHeader title={t('plannerTitle')} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={typography.heading}>{t('plannerSectionDays')}</Text>
        <DayRangeSelector
          dates={dates}
          dayTypes={dayTypes}
          onChangeFrom={(from) => updateSelection((prev) => ({ ...prev, from }))}
          onDayCount={(dayCount) =>
            updateSelection((prev) => ({ ...prev, dayCount }))
          }
        />

        <Text style={typography.heading}>{t('plannerSectionRecipes')}</Text>
        {PLAN_ROLES.map((role) => {
          const pickedId = selection.recipeIds[role];
          const pickedName = pickedId
            ? (recipeNameById.get(pickedId) ?? null)
            : null;
          return (
            <RolePickerCard
              key={role}
              role={role}
              recipeName={pickedName}
              onPick={() => setPickingRole(role)}
              onClear={() =>
                updateSelection((prev) => {
                  const nextIds = { ...prev.recipeIds };
                  delete nextIds[role];
                  return { ...prev, recipeIds: nextIds };
                })
              }
              gramsPerMeal={
                isBaseRole(role)
                  ? null
                  : (selection.sideGramsPerMeal[role] ??
                    DEFAULT_SIDE_GRAMS_PER_MEAL[role] ??
                    0)
              }
              onGramsPerMeal={(grams) =>
                updateSelection((prev) => ({
                  ...prev,
                  sideGramsPerMeal: {
                    ...prev.sideGramsPerMeal,
                    [role]: grams,
                  },
                }))
              }
            />
          );
        })}

        <FreshAdditionsSection
          rows={selection.fresh
            .map((f) => {
              const food = ingredientById.get(f.ingredientId);
              return food
                ? {
                    ingredientId: food.id,
                    name: food.name,
                    gramsPerMeal: f.gramsPerMeal,
                  }
                : null;
            })
            .filter((r): r is NonNullable<typeof r> => r !== null)}
          onAdd={() => setFreshPickerOpen(true)}
          onGrams={(ingredientId, gramsPerMeal) =>
            updateSelection((prev) => ({
              ...prev,
              fresh: prev.fresh.map((f) =>
                f.ingredientId === ingredientId ? { ...f, gramsPerMeal } : f,
              ),
            }))
          }
          onRemove={(ingredientId) =>
            updateSelection((prev) => ({
              ...prev,
              fresh: prev.fresh.filter((f) => f.ingredientId !== ingredientId),
            }))
          }
        />

        <LeftoversSection
          items={stock}
          selectedIds={leftoverIdSet}
          onToggle={(batchItemId, use) =>
            updateSelection((prev) => {
              const next = new Set(prev.leftoverIds);
              if (use) next.add(batchItemId);
              else next.delete(batchItemId);
              return { ...prev, leftoverIds: Array.from(next) };
            })
          }
        />

        <Text style={typography.heading}>{t('plannerSectionResults')}</Text>

        {!batchPlan ? (
          <Text testID="plan-setup-hint" style={styles.setupHint}>
            {t('plannerSetupTargetsHint')}
          </Text>
        ) : (
          <>
            {batchPlan.days.map((need, idx) => (
              <DayNeedCard
                key={need.date}
                testID={`day-card-${idx}`}
                need={need}
                covered={batchPlan.coveredPerDay}
                hasCoverage={hasCoverage}
              />
            ))}

            {batchPlan.recipes.length === 0 ? (
              <Text testID="choose-recipes-hint" style={styles.muted}>
                {t('plannerChooseRecipesHint')}
              </Text>
            ) : null}

            {batchPlan.recipes.map((planned) => (
              <PlannedRecipeCard key={planned.role} planned={planned} />
            ))}

            {hasCoverage ? <PlanTotalsCard plan={batchPlan} /> : null}

            <View style={styles.actions}>
              <Button
                testID="shopping-list"
                label={t('plannerShoppingListButton')}
                variant="primary"
                onPress={() => router.push('/plan/shopping' as never)}
              />
              <Button
                testID="start-cooking"
                label={t('plannerStartCooking')}
                variant="secondary"
                disabled={cookingRecipes.length === 0}
                onPress={() =>
                  router.push({
                    pathname: '/pantry/log',
                    params: {
                      prefill: JSON.stringify(
                        cookingRecipes.map((r) => ({
                          recipeId: r.recipe.id,
                          rawTotalG: r.rawG,
                        })),
                      ),
                      coversFrom: batchPlan.days[0].date,
                      coversTo: batchPlan.days[batchPlan.days.length - 1].date,
                    },
                  } as never)
                }
              />
            </View>
          </>
        )}
      </ScrollView>

      <RecipePickerModal
        visible={pickingRole !== null}
        recipes={summaries}
        onSelect={(summary) => {
          const role = pickingRole;
          setPickingRole(null);
          if (!role) return;
          updateSelection((prev) => ({
            ...prev,
            recipeIds: { ...prev.recipeIds, [role]: summary.recipe.id },
          }));
        }}
        onClose={() => setPickingRole(null)}
      />

      <IngredientPickerModal
        visible={freshPickerOpen}
        ingredients={allIngredients}
        excludeIds={freshIdSet}
        onSelect={(food) => {
          setFreshPickerOpen(false);
          updateSelection((prev) => ({
            ...prev,
            fresh: [...prev.fresh, { ingredientId: food.id, gramsPerMeal: 100 }],
          }));
        }}
        onClose={() => setFreshPickerOpen(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxl * 2,
  },
  setupHint: {
    ...typography.body,
    color: colors.creamMuted,
    textAlign: 'center',
    padding: spacing.lg,
  },
  muted: {
    ...typography.body,
    color: colors.creamMuted,
  },
  actions: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
});
