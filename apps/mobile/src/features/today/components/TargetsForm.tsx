import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  DAY_TYPES,
  WEEKDAYS,
  createNutritionPlan,
  createRange,
  createWeekSchedule,
  derivedCarbsG,
  exampleNutritionPlan,
  exampleWeekSchedule,
  rangeContains,
  weeklyAverageKcal,
  type DayType,
  type DayTypeTargets,
  type NutritionPlan,
  type Range,
  type WeekSchedule,
  type Weekday,
} from '@anti-recipes/shared';
import { saveBodyWeightKg, savePlan, saveSchedule } from '../../../db';
import { notifyDbChange, useDb } from '../../../db/context';
import {
  Button,
  Card,
  Chip,
  ConfirmModal,
  ErrorBanner,
  NoticeBanner,
  TextField,
} from '../../../components/ui';
import { i18n, useT } from '../../../i18n';
import {
  formatNumber,
  formatWeekdayShort,
  parseNumber,
} from '../../../lib/format';
import { colors } from '../../../theme/colors';
import { spacing, typography } from '../../../theme/theme';

interface RangeText {
  min: string;
  max: string;
}

interface DayTypeFormState {
  kcal: RangeText;
  carbs: RangeText;
  fiber: RangeText;
  waterMl: RangeText;
  fruitPortions: RangeText;
  vegPortions: RangeText;
}

type RangeKey = keyof DayTypeFormState;

function rangeToText(r: Range): RangeText {
  return { min: formatNumber(r.min), max: formatNumber(r.max) };
}

function dayTargetsToForm(dt: DayTypeTargets): DayTypeFormState {
  return {
    kcal: rangeToText(dt.kcal),
    carbs: rangeToText(dt.carbs),
    fiber: rangeToText(dt.fiber),
    waterMl: rangeToText(dt.waterMl),
    fruitPortions: rangeToText(dt.fruitPortions),
    vegPortions: rangeToText(dt.vegPortions),
  };
}

export interface TargetsFormProps {
  readonly initialPlan: NutritionPlan;
  readonly initialSchedule: WeekSchedule;
  readonly initialWeightKg: number | null;
}

export function TargetsForm({
  initialPlan,
  initialSchedule,
  initialWeightKg,
}: TargetsFormProps) {
  const db = useDb();
  const t = useT();
  const locale = i18n.language || 'en';

  // Loaded ONCE from initial props and kept strictly local.
  const [weight, setWeight] = useState(() =>
    initialWeightKg !== null ? formatNumber(initialWeightKg) : '',
  );
  const [protein, setProtein] = useState(() =>
    formatNumber(initialPlan.proteinGPerDay),
  );
  const [fat, setFat] = useState(() => formatNumber(initialPlan.fatGPerDay));
  const [meals, setMeals] = useState(() => String(initialPlan.mealsPerDay));
  const [proteinPerMeal, setProteinPerMeal] = useState<RangeText>(() =>
    rangeToText(initialPlan.proteinPerMeal),
  );
  const [dayTypes, setDayTypes] = useState<Record<DayType, DayTypeFormState>>(
    () => ({
      training: dayTargetsToForm(initialPlan.dayTypes.training),
      rest: dayTargetsToForm(initialPlan.dayTypes.rest),
    }),
  );
  const [days, setDays] = useState<Record<Weekday, DayType>>(() => ({
    ...initialSchedule,
  }));

  const [submitted, setSubmitted] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);

  const tryReadPlan = useMemo((): NutritionPlan | null => {
    const p = parseNumber(protein);
    const f = parseNumber(fat);
    const m = /^\d+$/.test(meals.trim()) ? Number.parseInt(meals.trim(), 10) : null;
    const ppmMin = parseNumber(proteinPerMeal.min);
    const ppmMax = parseNumber(proteinPerMeal.max);
    if (
      p === null ||
      f === null ||
      m === null ||
      m <= 0 ||
      ppmMin === null ||
      ppmMax === null ||
      ppmMax < ppmMin
    ) {
      return null;
    }

    const parseRangeField = (rt: RangeText): Range | null => {
      const a = parseNumber(rt.min);
      const b = parseNumber(rt.max);
      if (a === null || b === null || a < 0 || b < a) return null;
      return createRange(a, b);
    };

    const parsedDayTypes: Partial<Record<DayType, DayTypeTargets>> = {};
    for (const type of DAY_TYPES) {
      const fdt = dayTypes[type];
      const kcal = parseRangeField(fdt.kcal);
      const carbs = parseRangeField(fdt.carbs);
      const fiber = parseRangeField(fdt.fiber);
      const waterMl = parseRangeField(fdt.waterMl);
      const fruitPortions = parseRangeField(fdt.fruitPortions);
      const vegPortions = parseRangeField(fdt.vegPortions);
      if (
        !kcal ||
        !carbs ||
        !fiber ||
        !waterMl ||
        !fruitPortions ||
        !vegPortions
      ) {
        return null;
      }
      parsedDayTypes[type] = {
        kcal,
        carbs,
        fiber,
        waterMl,
        fruitPortions,
        vegPortions,
      };
    }

    try {
      return createNutritionPlan({
        proteinGPerDay: p,
        fatGPerDay: f,
        mealsPerDay: m,
        proteinPerMeal: createRange(ppmMin, ppmMax),
        dayTypes: parsedDayTypes,
      });
    } catch {
      return null;
    }
  }, [protein, fat, meals, proteinPerMeal, dayTypes]);

  const hints = useMemo(() => {
    const out: string[] = [];
    const w = parseNumber(weight);
    const p = parseNumber(protein);
    const f = parseNumber(fat);
    const m = /^\d+$/.test(meals.trim()) ? Number.parseInt(meals.trim(), 10) : null;
    if (w !== null && w > 0 && p !== null) {
      out.push(t('targetsHintProteinPerKg', { value: (p / w).toFixed(2) }));
    }
    if (w !== null && w > 0 && f !== null) {
      out.push(t('targetsHintFatPerKg', { value: (f / w).toFixed(2) }));
    }
    if (p !== null && m !== null && m > 0) {
      out.push(t('targetsHintProteinPerMeal', { value: (p / m).toFixed(1) }));
    }
    return out;
  }, [weight, protein, fat, meals, t]);

  const weeklyAvg = useMemo(() => {
    if (!tryReadPlan) return null;
    return weeklyAverageKcal(tryReadPlan, createWeekSchedule(days));
  }, [tryReadPlan, days]);

  const validateMin = (val: string, positive = false): string | null => {
    const n = parseNumber(val);
    if (n === null) return t('coreWidgetsEnterNumber');
    if (positive ? n <= 0 : n < 0) {
      return positive
        ? t('coreWidgetsMustBeAboveZero')
        : t('coreWidgetsMustBeZeroOrMore');
    }
    return null;
  };

  const validateMax = (minText: string, maxText: string): string | null => {
    const maxN = parseNumber(maxText);
    if (maxN === null) return t('coreWidgetsEnterNumber');
    if (maxN < 0) return t('coreWidgetsMustBeZeroOrMore');
    const minN = parseNumber(minText);
    if (minN !== null && maxN < minN) return t('targetsMustBeAtLeastMin');
    return null;
  };

  const updateDayRange = (
    type: DayType,
    field: RangeKey,
    bound: 'min' | 'max',
    value: string,
  ) => {
    setDayTypes((prev) => ({
      ...prev,
      [type]: {
        ...prev[type],
        [field]: {
          ...prev[type][field],
          [bound]: value,
        },
      },
    }));
  };

  const handleSave = () => {
    setSubmitted(true);
    setStatusMessage(null);
    setErrorMessage(null);

    const wTrim = weight.trim();
    const parsedWeight = wTrim.length > 0 ? parseNumber(wTrim) : null;
    if (wTrim.length > 0 && (parsedWeight === null || parsedWeight <= 0)) {
      return;
    }

    if (!/^\d+$/.test(meals.trim()) || Number.parseInt(meals.trim(), 10) <= 0) {
      setErrorMessage(t('targetsInvalidMeals'));
      return;
    }

    if (!tryReadPlan) {
      setErrorMessage(t('targetsInvalidValues'));
      return;
    }

    const schedule = createWeekSchedule(days);
    savePlan(db, tryReadPlan);
    saveSchedule(db, schedule);
    saveBodyWeightKg(db, parsedWeight);
    notifyDbChange();
    setStatusMessage(t('targetsSaved'));
  };

  const handleConfirmReset = () => {
    setResetOpen(false);
    const defPlan = exampleNutritionPlan();
    const defSched = exampleWeekSchedule();
    setProtein(formatNumber(defPlan.proteinGPerDay));
    setFat(formatNumber(defPlan.fatGPerDay));
    setMeals(String(defPlan.mealsPerDay));
    setProteinPerMeal(rangeToText(defPlan.proteinPerMeal));
    setDayTypes({
      training: dayTargetsToForm(defPlan.dayTypes.training),
      rest: dayTargetsToForm(defPlan.dayTypes.rest),
    });
    setDays({ ...defSched });
    setStatusMessage(null);
    setErrorMessage(null);
  };

  const renderRangeRow = (
    prefix: string,
    label: string,
    unit: string,
    value: RangeText,
    onChangeMin: (v: string) => void,
    onChangeMax: (v: string) => void,
  ) => (
    <View style={styles.rangeRow}>
      <View style={styles.half}>
        <TextField
          testID={`${prefix}-min`}
          label={t('targetsRangeMin', { label })}
          value={value.min}
          onChangeText={onChangeMin}
          suffix={unit}
          keyboardType="decimal-pad"
          errorText={submitted ? validateMin(value.min) : null}
        />
      </View>
      <View style={styles.half}>
        <TextField
          testID={`${prefix}-max`}
          label={t('targetsRangeMax', { label })}
          value={value.max}
          onChangeText={onChangeMax}
          suffix={unit}
          keyboardType="decimal-pad"
          errorText={submitted ? validateMax(value.min, value.max) : null}
        />
      </View>
    </View>
  );

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {statusMessage ? (
        <NoticeBanner
          testID="targets-saved-banner"
          message={statusMessage}
          tone="success"
        />
      ) : null}
      {errorMessage ? <ErrorBanner message={errorMessage} /> : null}

      <Card style={styles.card}>
        <Text style={typography.heading}>{t('targetsProfile')}</Text>
        <TextField
          testID="field-weight"
          label={t('targetsBodyWeight')}
          value={weight}
          onChangeText={setWeight}
          suffix="kg"
          keyboardType="decimal-pad"
          errorText={
            submitted && weight.trim().length > 0
              ? validateMin(weight, true)
              : null
          }
        />
        <TextField
          testID="field-protein"
          label={t('targetsProtein')}
          value={protein}
          onChangeText={setProtein}
          suffix="g"
          keyboardType="decimal-pad"
          errorText={submitted ? validateMin(protein, true) : null}
        />
        <TextField
          testID="field-fat"
          label={t('targetsFat')}
          value={fat}
          onChangeText={setFat}
          suffix="g"
          keyboardType="decimal-pad"
          errorText={submitted ? validateMin(fat, true) : null}
        />
        <TextField
          testID="field-meals"
          label={t('targetsMealsPerDay')}
          value={meals}
          onChangeText={setMeals}
          keyboardType="numeric"
          errorText={
            submitted &&
            (!/^\d+$/.test(meals.trim()) || Number.parseInt(meals.trim(), 10) <= 0)
              ? t('coreWidgetsMustBeAboveZero')
              : null
          }
        />
        {renderRangeRow(
          'field-protein-meal',
          t('targetsProteinPerMeal'),
          'g',
          proteinPerMeal,
          (min) => setProteinPerMeal((p) => ({ ...p, min })),
          (max) => setProteinPerMeal((p) => ({ ...p, max })),
        )}
        {hints.map((h) => (
          <Text key={h} style={styles.hint}>
            {h}
          </Text>
        ))}
      </Card>

      {DAY_TYPES.map((type) => {
        const dt = dayTypes[type];
        const derived = tryReadPlan ? derivedCarbsG(tryReadPlan, type) : null;
        const outsideRange =
          tryReadPlan !== null &&
          derived !== null &&
          !rangeContains(tryReadPlan.dayTypes[type].carbs, derived);

        return (
          <Card key={type} style={styles.card}>
            <Text style={typography.heading}>
              {type === 'training'
                ? t('targetsTrainingDay')
                : t('targetsRestDay')}
            </Text>

            {renderRangeRow(
              `${type}-kcal`,
              t('targetsFieldCalories'),
              'kcal',
              dt.kcal,
              (v) => updateDayRange(type, 'kcal', 'min', v),
              (v) => updateDayRange(type, 'kcal', 'max', v),
            )}
            {renderRangeRow(
              `${type}-carbs`,
              t('targetsFieldCarbs'),
              'g',
              dt.carbs,
              (v) => updateDayRange(type, 'carbs', 'min', v),
              (v) => updateDayRange(type, 'carbs', 'max', v),
            )}

            <Text style={styles.hint}>
              {derived === null
                ? t('targetsDerivedCarbsNone')
                : t('targetsDerivedCarbs', { grams: Math.round(derived) })}
            </Text>

            {outsideRange ? (
              <View testID={`${type}-carbs-warning`} style={styles.warningWrap}>
                <Text style={styles.warningTitle}>
                  {t('targetsCarbsOutsideRange')}
                </Text>
                <Text style={styles.hint}>{t('targetsCarbsExplain')}</Text>
              </View>
            ) : null}

            {renderRangeRow(
              `${type}-fiber`,
              t('targetsFieldFiber'),
              'g',
              dt.fiber,
              (v) => updateDayRange(type, 'fiber', 'min', v),
              (v) => updateDayRange(type, 'fiber', 'max', v),
            )}
            {renderRangeRow(
              `${type}-water`,
              t('targetsFieldWater'),
              'ml',
              dt.waterMl,
              (v) => updateDayRange(type, 'waterMl', 'min', v),
              (v) => updateDayRange(type, 'waterMl', 'max', v),
            )}
            {renderRangeRow(
              `${type}-fruit`,
              t('targetsFieldFruit'),
              t('targetsUnitPortions'),
              dt.fruitPortions,
              (v) => updateDayRange(type, 'fruitPortions', 'min', v),
              (v) => updateDayRange(type, 'fruitPortions', 'max', v),
            )}
            {renderRangeRow(
              `${type}-veg`,
              t('targetsFieldVegetables'),
              t('targetsUnitPortions'),
              dt.vegPortions,
              (v) => updateDayRange(type, 'vegPortions', 'min', v),
              (v) => updateDayRange(type, 'vegPortions', 'max', v),
            )}
          </Card>
        );
      })}

      <Card style={styles.card}>
        <Text style={typography.heading}>{t('targetsWeeklySchedule')}</Text>
        <Text style={styles.hint}>{t('targetsScheduleHint')}</Text>
        <View style={styles.chipsWrap}>
          {WEEKDAYS.map((weekday) => {
            const isTraining = days[weekday] === 'training';
            return (
              <Chip
                key={weekday}
                testID={`schedule-${weekday}`}
                label={formatWeekdayShort(weekday, locale)}
                selected={isTraining}
                onPress={() =>
                  setDays((prev) => ({
                    ...prev,
                    [weekday]:
                      prev[weekday] === 'training' ? 'rest' : 'training',
                  }))
                }
              />
            );
          })}
        </View>
        <Text style={styles.hint}>
          {weeklyAvg === null
            ? t('targetsWeeklyAverageNone')
            : t('targetsWeeklyAverage', { kcal: Math.round(weeklyAvg) })}
        </Text>
      </Card>

      <Button
        testID="save-targets"
        label={t('targetsSave')}
        variant="primary"
        onPress={handleSave}
      />
      <Button
        testID="reset-targets"
        label={t('targetsResetToDefaults')}
        variant="ghost"
        onPress={() => setResetOpen(true)}
      />

      <ConfirmModal
        visible={resetOpen}
        title={t('targetsResetTitle')}
        message={t('targetsResetMessage')}
        cancelLabel={t('targetsCancel')}
        confirmLabel={t('targetsReset')}
        confirmTestID="confirm-reset"
        confirmVariant="primary"
        onCancel={() => setResetOpen(false)}
        onConfirm={handleConfirmReset}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: colors.ink,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxl * 2,
  },
  card: {
    gap: spacing.md,
  },
  rangeRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  half: {
    flex: 1,
  },
  hint: {
    ...typography.caption,
    color: colors.creamMuted,
  },
  warningWrap: {
    gap: 2,
  },
  warningTitle: {
    ...typography.caption,
    color: colors.warning,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
});
