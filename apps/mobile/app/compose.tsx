import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  MEAL_SLOTS,
  addNutrients,
  checkMeal,
  dayTotalsExcludingSlot,
  mealTotals,
  nutrientsFromPer100g,
  progress,
  proteinOutsideRangeG,
  rangeMidpoint,
  scaleNutrients,
  suggestGramsForProtein,
  targetsFor,
  type IsoDateString,
  type MealLineInput,
  type NutritionPlan,
} from '@anti-recipes/shared';
import {
  getRecipeDetail,
  ingredientPer100g,
  listIngredients,
  loadDay,
  loadPlan,
  loadSchedule,
  loadStock,
  upsertMeal,
  type AppDb,
  type IngredientRow,
  type MealView,
  type StockItem,
} from '../src/db';
import { notifyDbChange, useDb, useToday } from '../src/db/context';
import {
  Button,
  Chip,
  ConfirmModal,
  EmptyState,
  ErrorBanner,
  NoticeBanner,
  ScreenContainer,
  ScreenHeader,
} from '../src/components/ui';
import { useLocale, useT } from '../src/i18n';
import { formatIsoDate, formatNumber, parseNumber } from '../src/lib/format';
import { mealPortionFactor, portionGrams } from '../src/features/compose/portion';
import { IngredientPickerModal } from '../src/features/recipes/components/IngredientPickerModal';
import { MealLineCard } from '../src/features/today/components/MealLineCard';
import { MealTotalsCard } from '../src/features/today/components/MealTotalsCard';
import { PantryPickerModal } from '../src/features/today/components/PantryPickerModal';
import { colors } from '../src/theme/colors';
import { spacing, typography } from '../src/theme/theme';

const DEFAULT_RECIPE_PORTION_G = 150;

function floor1(v: number): number {
  return Math.floor(v * 10) / 10;
}

interface ComposeLine {
  readonly idKey: string;
  readonly stock: StockItem | null;
  readonly ingredient: IngredientRow | null;
  /** Grams of this pantry item already held by the saved version of this meal slot. */
  readonly heldG: number;
  readonly gramsText: string;
}

function linePer100(line: ComposeLine) {
  if (line.stock) {
    return scaleNutrients(line.stock.nutrientsPerCookedGram, 100);
  }
  return ingredientPer100g(line.ingredient!);
}

function lineGramsValue(line: ComposeLine): number {
  return Math.max(0, parseNumber(line.gramsText) ?? 0);
}

function lineInput(line: ComposeLine): MealLineInput {
  return { per100g: linePer100(line), grams: lineGramsValue(line) };
}

function buildLinesForSlot(
  db: AppDb,
  slot: number,
  dayMeals: readonly MealView[],
  stock: readonly StockItem[],
  ingredients: readonly IngredientRow[],
  prefillRecipeId: string | null,
  plan: NutritionPlan | null,
): ComposeLine[] {
  const existing = dayMeals.find((m) => m.slot === slot);
  if (existing) {
    const out: ComposeLine[] = [];
    for (const c of existing.components) {
      if (c.batchItemId) {
        const item = stock.find((s) => s.batchItemId === c.batchItemId);
        if (item) {
          out.push({
            idKey: `b${item.batchItemId}`,
            stock: item,
            ingredient: null,
            heldG: c.grams,
            gramsText: c.grams > 0 ? formatNumber(c.grams) : '',
          });
        }
      } else if (c.ingredientId) {
        const food = ingredients.find((i) => i.id === c.ingredientId);
        if (food) {
          out.push({
            idKey: `i${food.id}`,
            stock: null,
            ingredient: food,
            heldG: 0,
            gramsText: c.grams > 0 ? formatNumber(c.grams) : '',
          });
        }
      }
    }
    return out;
  }

  if (prefillRecipeId) {
    const matchingStock = stock.find(
      (s) => s.recipeId === prefillRecipeId && s.remainingG > 0,
    );
    if (matchingStock) {
      const grams = Math.min(
        DEFAULT_RECIPE_PORTION_G,
        floor1(matchingStock.remainingG),
      );
      return [
        {
          idKey: `b${matchingStock.batchItemId}`,
          stock: matchingStock,
          ingredient: null,
          heldG: 0,
          gramsText: grams > 0 ? formatNumber(grams) : '',
        },
      ];
    }

    const detail = getRecipeDetail(db, prefillRecipeId);
    if (detail) {
      const factor = mealPortionFactor({
        recipeProteinG: mealTotals(
          detail.ingredients.map((l) => ({
            per100g: ingredientPer100g(l.ingredient),
            grams: l.rawG,
          })),
        ).protein,
        proteinPerMeal: plan?.proteinPerMeal,
        mealsPerDay: plan?.mealsPerDay,
      });
      return detail.ingredients.map((l) => ({
        idKey: `i${l.ingredient.id}`,
        stock: null,
        ingredient: l.ingredient,
        heldG: 0,
        gramsText: formatNumber(portionGrams(l.rawG, factor)),
      }));
    }
  }

  return [];
}

function firstFreeSlot(dayMeals: readonly MealView[]): number {
  const taken = new Set(dayMeals.map((m) => m.slot));
  for (const s of MEAL_SLOTS) {
    if (!taken.has(s)) return s;
  }
  return 1;
}

export default function ComposeMealScreen() {
  const db = useDb();
  const today = useToday();
  const router = useRouter();
  const t = useT();
  const locale = useLocale();
  const params = useLocalSearchParams<{
    date?: string;
    slot?: string;
    recipeId?: string;
  }>();

  const date: IsoDateString =
    typeof params.date === 'string' && params.date.length === 10
      ? params.date
      : today;
  const recipeIdParam =
    typeof params.recipeId === 'string' && params.recipeId.length > 0
      ? params.recipeId
      : null;

  // One-shot snapshot loaded on mount so DB updates do not reset edited form fields.
  const [snapshot] = useState(() => {
    const plan = loadPlan(db);
    const schedule = loadSchedule(db);
    const dayMeals = loadDay(db, date);
    const stock = loadStock(db);
    const ingredients = listIngredients(db);
    const parsedSlot =
      typeof params.slot === 'string' ? Number.parseInt(params.slot, 10) : NaN;
    const initialSlot =
      parsedSlot === 1 || parsedSlot === 2 || parsedSlot === 3
        ? parsedSlot
        : firstFreeSlot(dayMeals);
    return { plan, schedule, dayMeals, stock, ingredients, initialSlot };
  });

  const [slot, setSlot] = useState<number>(snapshot.initialSlot);
  const [lines, setLines] = useState<ComposeLine[]>(() =>
    buildLinesForSlot(
      db,
      snapshot.initialSlot,
      snapshot.dayMeals,
      snapshot.stock,
      snapshot.ingredients,
      recipeIdParam,
      snapshot.plan,
    ),
  );
  const [submitted, setSubmitted] = useState(false);
  const [pantryOpen, setPantryOpen] = useState(false);
  const [freshOpen, setFreshOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [overrideNames, setOverrideNames] = useState<string | null>(null);

  const { plan, schedule, dayMeals, stock, ingredients } = snapshot;

  const availableG = (line: ComposeLine): number => {
    if (!line.stock) return 0;
    return Math.max(0, line.stock.remainingG + line.heldG);
  };

  const isOver = (line: ComposeLine): boolean =>
    line.stock !== null && lineGramsValue(line) > availableG(line) + 1e-9;

  const totals = useMemo(() => mealTotals(lines.map(lineInput)), [lines]);

  const proteinBaseLine = useMemo(
    () => lines.find((l) => l.stock?.recipeKind === 'proteinBase') ?? null,
    [lines],
  );

  const handleSelectSlot = (nextSlot: number) => {
    if (nextSlot === slot) return;
    setSlot(nextSlot);
    setSubmitted(false);
    setNotice(null);
    setLines(
      buildLinesForSlot(
        db,
        nextSlot,
        dayMeals,
        stock,
        ingredients,
        null,
        plan,
      ),
    );
  };

  const updateGrams = (idKey: string, gramsText: string) => {
    setLines((prev) =>
      prev.map((l) => (l.idKey === idKey ? { ...l, gramsText } : l)),
    );
  };

  const bumpGrams = (line: ComposeLine, delta: number) => {
    const capped = floor1(
      Math.min(lineGramsValue(line) + delta, availableG(line)),
    );
    updateGrams(line.idKey, capped > 0 ? formatNumber(capped) : '');
  };

  const handleSuggestProtein = () => {
    if (!plan || !proteinBaseLine || !proteinBaseLine.stock) return;
    setNotice(null);
    const range = plan.proteinPerMeal;
    const otherProtein = mealTotals(
      lines.filter((l) => l.idKey !== proteinBaseLine.idKey).map(lineInput),
    ).protein;
    const avail = availableG(proteinBaseLine);
    const grams = suggestGramsForProtein({
      targetProteinG: rangeMidpoint(range),
      otherProteinG: otherProtein,
      proteinPerGram: proteinBaseLine.stock.nutrientsPerCookedGram.protein,
      maxGrams: floor1(avail),
    });

    if (grams === null) {
      setNotice(t('mealLogNoProteinToSuggest'));
      return;
    }

    const nextLines = lines.map((l) =>
      l.idKey === proteinBaseLine.idKey
        ? { ...l, gramsText: grams > 0 ? formatNumber(grams) : '' }
        : l,
    );
    setLines(nextLines);
    if (mealTotals(nextLines.map(lineInput)).protein < range.min) {
      setNotice(t('mealLogOnlyLeftBelowTarget', { grams: Math.round(avail) }));
    }
  };

  const validateLineGrams = (text: string): string | null => {
    const n = parseNumber(text);
    if (n === null) return t('coreWidgetsEnterNumber');
    if (n <= 0) return t('coreWidgetsMustBeAboveZero');
    return null;
  };

  const persistMeal = () => {
    if (!plan || !schedule) return;
    try {
      const targets = targetsFor(plan, schedule, date);
      upsertMeal(db, {
        date,
        slot,
        dayType: targets.dayType,
        components: lines.map((l) => ({
          batchItemId: l.stock?.batchItemId ?? null,
          ingredientId: l.ingredient?.id ?? null,
          grams: lineGramsValue(l),
        })),
      });
      notifyDbChange();
      if (recipeIdParam) {
        router.dismissTo('/(tabs)/today' as never);
      } else {
        router.back();
      }
    } catch (e) {
      setErrorBanner(t('mealLogSaveError', { error: String(e) }));
    }
  };

  const handleSave = () => {
    setSubmitted(true);
    setErrorBanner(null);

    if (lines.length === 0) return;
    if (lines.some((l) => validateLineGrams(l.gramsText) !== null)) return;

    const overLines = lines.filter(isOver);
    if (overLines.length > 0) {
      setOverrideNames(
        overLines
          .map((l) => l.stock?.recipeName ?? l.ingredient?.name ?? '')
          .join(', '),
      );
      return;
    }

    persistMeal();
  };

  const usedStockIds = useMemo(
    () =>
      new Set(
        lines
          .map((l) => l.stock?.batchItemId)
          .filter((id): id is string => Boolean(id)),
      ),
    [lines],
  );
  const usedIngredientIds = useMemo(
    () =>
      new Set(
        lines
          .map((l) => l.ingredient?.id)
          .filter((id): id is string => Boolean(id)),
      ),
    [lines],
  );
  const availablePantryItems = useMemo(
    () => stock.filter((s) => s.remainingG > 0 && !usedStockIds.has(s.batchItemId)),
    [stock, usedStockIds],
  );

  if (!plan || !schedule) {
    return (
      <ScreenContainer>
        <ScreenHeader title={t('mealLogComposeMeal')} onBack={() => router.back()} />
        <EmptyState title={t('mealLogComposeSetupHint')} />
      </ScreenContainer>
    );
  }

  const targets = targetsFor(plan, schedule, date);
  const others = dayTotalsExcludingSlot(
    dayMeals.map((m) => ({ slot: m.slot, nutrients: m.nutrients })),
    slot,
  );
  const dayProg = progress(plan, schedule, date, {
    consumed: addNutrients(others, totals),
    waterMl: 0,
    fruitPortions: 0,
    vegPortions: 0,
  });

  return (
    <ScreenContainer>
      <ScreenHeader title={t('mealLogComposeMeal')} onBack={() => router.back()} />

      <View style={styles.topBar}>
        <Text testID="compose-date" style={typography.subheading}>
          {formatIsoDate(date, locale)}
        </Text>
        <View style={styles.slotsRow}>
          {MEAL_SLOTS.map((s) => (
            <Chip
              key={s}
              testID={`slot-${s}`}
              label={t('mealLogMealN', { slot: s })}
              selected={slot === s}
              onPress={() => handleSelectSlot(s)}
            />
          ))}
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {errorBanner ? <ErrorBanner message={errorBanner} /> : null}
        {notice ? <NoticeBanner testID="compose-notice" message={notice} /> : null}

        {lines.map((line) => {
          const lineNutrients = nutrientsFromPer100g(
            linePer100(line),
            lineGramsValue(line),
          );
          const avail = availableG(line);
          return (
            <MealLineCard
              key={line.idKey}
              idKey={line.idKey}
              label={line.stock?.recipeName ?? line.ingredient!.name}
              subtitle={
                line.stock
                  ? t('mealLogFromPantry', { grams: Math.round(avail) })
                  : t('mealLogFreshIngredient')
              }
              gramsText={line.gramsText}
              onChangeGrams={(val) => updateGrams(line.idKey, val)}
              gramsError={submitted ? validateLineGrams(line.gramsText) : null}
              nutrients={lineNutrients}
              warning={
                isOver(line)
                  ? t('mealLogOnlyLeftInPantry', { grams: Math.round(avail) })
                  : null
              }
              onAdd={line.stock ? (d) => bumpGrams(line, d) : undefined}
              onAll={
                line.stock
                  ? () => updateGrams(line.idKey, formatNumber(floor1(avail)))
                  : undefined
              }
              onRemove={() =>
                setLines((prev) => prev.filter((l) => l.idKey !== line.idKey))
              }
            />
          );
        })}

        {submitted && lines.length === 0 ? (
          <Text testID="lines-error" style={styles.inlineError}>
            {t('mealLogAddAtLeastOne')}
          </Text>
        ) : null}

        <View style={styles.addButtons}>
          <Button
            testID="add-from-pantry"
            label={`+ ${t('mealLogAddFromPantry')}`}
            variant="secondary"
            compact
            onPress={() => setPantryOpen(true)}
          />
          <Button
            testID="add-fresh"
            label={`+ ${t('mealLogAddFresh')}`}
            variant="secondary"
            compact
            onPress={() => setFreshOpen(true)}
          />
        </View>

        <Button
          testID="suggest-protein"
          label={t('mealLogSuggestProtein')}
          variant="primary"
          disabled={proteinBaseLine === null}
          onPress={handleSuggestProtein}
        />

        {proteinBaseLine === null ? (
          <Text testID="suggest-hint" style={styles.hint}>
            {t('mealLogSuggestHint')}
          </Text>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        <MealTotalsCard
          totals={totals}
          proteinRange={plan.proteinPerMeal}
          proteinStatus={checkMeal(plan, totals).protein}
          proteinOutsideG={proteinOutsideRangeG(
            plan.proteinPerMeal,
            totals.protein,
          )}
          dayType={targets.dayType}
          remainingKcal={dayProg.remainingKcal}
          remainingCarbsG={dayProg.remainingCarbsG}
        />
        <Button
          testID="save-meal"
          label={t('mealLogSaveMeal')}
          variant="primary"
          onPress={handleSave}
        />
      </View>

      <PantryPickerModal
        visible={pantryOpen}
        items={availablePantryItems}
        onSelect={(item) => {
          setLines((prev) => [
            ...prev,
            {
              idKey: `b${item.batchItemId}`,
              stock: item,
              ingredient: null,
              heldG: 0,
              gramsText: '',
            },
          ]);
          setPantryOpen(false);
        }}
        onClose={() => setPantryOpen(false)}
      />

      <IngredientPickerModal
        visible={freshOpen}
        ingredients={ingredients}
        excludeIds={usedIngredientIds}
        onSelect={(food) => {
          setLines((prev) => [
            ...prev,
            {
              idKey: `i${food.id}`,
              stock: null,
              ingredient: food,
              heldG: 0,
              gramsText: '',
            },
          ]);
          setFreshOpen(false);
        }}
        onClose={() => setFreshOpen(false)}
      />

      <ConfirmModal
        visible={overrideNames !== null}
        title={t('mealLogNotEnoughTitle')}
        message={t('mealLogNotEnoughMessage', { names: overrideNames ?? '' })}
        cancelLabel={t('mealLogCancel')}
        confirmLabel={t('mealLogSaveAnyway')}
        confirmTestID="confirm-override"
        confirmVariant="primary"
        onCancel={() => setOverrideNames(null)}
        onConfirm={() => {
          setOverrideNames(null);
          persistMeal();
        }}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topBar: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.outline,
  },
  slotsRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  addButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  hint: {
    ...typography.caption,
    color: colors.creamMuted,
  },
  inlineError: {
    ...typography.caption,
    color: colors.error,
  },
  footer: {
    padding: spacing.lg,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.outline,
    backgroundColor: colors.ink,
    gap: spacing.sm,
  },
});
