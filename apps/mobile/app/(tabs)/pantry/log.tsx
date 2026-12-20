import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  addIsoDays,
  measuredYieldFactor,
  newId,
  yieldDeviates,
  yieldDeviation,
  type IsoDateString,
} from '@anti-recipes/shared';
import {
  createBatch,
  listRecipeLines,
  listRecipes,
  updateExpectedYield,
} from '../../../src/db';
import {
  notifyDbChange,
  useDb,
  useDbVersion,
  useToday,
} from '../../../src/db/context';
import {
  Button,
  Card,
  ErrorBanner,
  ScreenContainer,
  ScreenHeader,
  TextField,
} from '../../../src/components/ui';
import { i18n, useT } from '../../../src/i18n';
import { formatIsoDate, formatNumber, parseNumber } from '../../../src/lib/format';
import {
  buildRecipeSummaries,
  type RecipeSummaryItem,
} from '../../../src/features/recipes/labels';
import { RecipePickerModal } from '../../../src/features/pantry/components/RecipePickerModal';
import { colors } from '../../../src/theme/colors';
import { spacing, typography } from '../../../src/theme/theme';

const MAX_YIELD_FACTOR = 3;

interface BatchPrefillParam {
  recipeId: string;
  rawTotalG: number;
}

interface BatchItemState {
  readonly key: string;
  readonly summary: RecipeSummaryItem;
  readonly rawText: string;
  readonly cookedText: string;
  readonly updateYield: boolean;
}

function parsePrefillParam(raw: string | undefined): BatchPrefillParam[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is BatchPrefillParam =>
        typeof x === 'object' &&
        x !== null &&
        typeof x.recipeId === 'string' &&
        typeof x.rawTotalG === 'number',
    );
  } catch {
    return [];
  }
}

export default function LogBatchScreen() {
  const db = useDb();
  const dbVersion = useDbVersion();
  const today = useToday();
  const router = useRouter();
  const t = useT();
  const locale = i18n.language || 'en';
  const params = useLocalSearchParams<{
    prefill?: string;
    coversFrom?: string;
    coversTo?: string;
  }>();

  // One-shot initial state so DB updates never reset fields being edited.
  const [cookedOn, setCookedOn] = useState<IsoDateString>(() => today);
  const [coversFrom, setCoversFrom] = useState<IsoDateString>(() =>
    typeof params.coversFrom === 'string' && params.coversFrom.length === 10
      ? params.coversFrom
      : today,
  );
  const [coversTo, setCoversTo] = useState<IsoDateString>(() => {
    if (typeof params.coversTo === 'string' && params.coversTo.length === 10) {
      return params.coversTo;
    }
    const base =
      typeof params.coversFrom === 'string' && params.coversFrom.length === 10
        ? params.coversFrom
        : today;
    return addIsoDays(base, 3);
  });

  const [items, setItems] = useState<BatchItemState[]>(() => {
    const prefill = parsePrefillParam(
      typeof params.prefill === 'string' ? params.prefill : undefined,
    );
    if (prefill.length === 0) return [];
    const summaries = buildRecipeSummaries(listRecipes(db), listRecipeLines(db));
    const out: BatchItemState[] = [];
    for (const p of prefill) {
      const summary = summaries.find((s) => s.recipe.id === p.recipeId);
      if (summary) {
        out.push({
          key: newId(),
          summary,
          rawText: formatNumber(p.rawTotalG),
          cookedText: '',
          updateYield: false,
        });
      }
    }
    return out;
  });

  const [pickerOpen, setPickerOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const allSummaries = useMemo(
    () => buildRecipeSummaries(listRecipes(db), listRecipeLines(db)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, dbVersion],
  );

  const datesValid = coversTo >= coversFrom;

  const validatePositive = (val: string): string | null => {
    const n = parseNumber(val);
    if (n === null) return t('coreWidgetsEnterNumber');
    if (n <= 0) return t('coreWidgetsMustBeAboveZero');
    return null;
  };

  const handleAddRecipe = (summary: RecipeSummaryItem) => {
    setItems((prev) => [
      ...prev,
      {
        key: newId(),
        summary,
        rawText: formatNumber(summary.nutrition.rawTotalG),
        cookedText: '',
        updateYield: false,
      },
    ]);
    setPickerOpen(false);
  };

  const updateItem = (
    key: string,
    patch: Partial<Omit<BatchItemState, 'key' | 'summary'>>,
  ) => {
    setItems((prev) =>
      prev.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    );
  };

  const removeItem = (key: string) => {
    setItems((prev) => prev.filter((item) => item.key !== key));
  };

  const handleSave = () => {
    setSubmitted(true);
    setErrorBanner(null);

    if (!datesValid || items.length === 0) return;
    if (
      items.some(
        (i) =>
          validatePositive(i.rawText) !== null ||
          validatePositive(i.cookedText) !== null,
      )
    ) {
      return;
    }

    try {
      db.transaction((tx) => {
        createBatch(tx, {
          cookedOn,
          coversFrom,
          coversTo,
          items: items.map((i) => ({
            recipeId: i.summary.recipe.id,
            rawTotalG: parseNumber(i.rawText)!,
            cookedTotalG: parseNumber(i.cookedText)!,
          })),
        });

        for (const i of items) {
          const measured = measuredYieldFactor(
            parseNumber(i.rawText)!,
            parseNumber(i.cookedText)!,
          );
          const expected = i.summary.recipe.expectedYieldFactor;
          if (
            i.updateYield &&
            measured !== null &&
            yieldDeviates(measured, expected) &&
            measured <= MAX_YIELD_FACTOR
          ) {
            updateExpectedYield(tx, i.summary.recipe.id, measured);
          }
        }
      });
      notifyDbChange();
      router.back();
    } catch (e) {
      setErrorBanner(t('pantrySaveError', { error: String(e) }));
    }
  };

  const renderDateRow = (
    testID: string,
    label: string,
    value: IsoDateString,
    onChange: (next: IsoDateString) => void,
  ) => (
    <View testID={testID} style={styles.dateRow}>
      <Text style={typography.body}>{label}</Text>
      <View style={styles.dateControls}>
        <Button
          testID={`${testID}-prev`}
          label="‹"
          variant="secondary"
          compact
          onPress={() => onChange(addIsoDays(value, -1))}
        />
        <Text style={typography.subheading}>{formatIsoDate(value, locale)}</Text>
        <Button
          testID={`${testID}-next`}
          label="›"
          variant="secondary"
          compact
          onPress={() => onChange(addIsoDays(value, 1))}
        />
      </View>
    </View>
  );

  return (
    <ScreenContainer>
      <ScreenHeader title={t('pantryLogBatch')} onBack={() => router.back()} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {errorBanner ? <ErrorBanner message={errorBanner} /> : null}

        <Card style={styles.datesCard}>
          {renderDateRow(
            'pick-cooked-on',
            t('pantryCookedOn'),
            cookedOn,
            setCookedOn,
          )}
          {renderDateRow(
            'pick-covers-from',
            t('pantryCoversFrom'),
            coversFrom,
            setCoversFrom,
          )}
          {renderDateRow(
            'pick-covers-to',
            t('pantryCoversTo'),
            coversTo,
            setCoversTo,
          )}
          {!datesValid ? (
            <Text testID="dates-error" style={styles.inlineError}>
              {t('pantryDatesError')}
            </Text>
          ) : null}
        </Card>

        <Text style={typography.heading}>{t('pantryBatchItems')}</Text>

        {items.map((item, index) => {
          const rawN = parseNumber(item.rawText) ?? 0;
          const cookedN = parseNumber(item.cookedText) ?? 0;
          const measured = measuredYieldFactor(rawN, cookedN);
          const expected = item.summary.recipe.expectedYieldFactor;
          const expectedCooked =
            (parseNumber(item.rawText) ?? item.summary.nutrition.rawTotalG) *
            expected;
          const deviates =
            measured !== null && yieldDeviates(measured, expected);
          const canUpdateRecipe =
            deviates && measured !== null && measured <= MAX_YIELD_FACTOR;

          return (
            <Card key={item.key} style={styles.itemCard}>
              <View style={styles.itemHeader}>
                <Text style={typography.subheading}>
                  {item.summary.recipe.name}
                </Text>
                <Button
                  testID={`remove-batch-item-${index}`}
                  label="✕"
                  variant="ghost"
                  compact
                  onPress={() => removeItem(item.key)}
                />
              </View>

              <View style={styles.weightsRow}>
                <View style={styles.half}>
                  <TextField
                    testID={`batch-raw-${index}`}
                    label={t('pantryRawTotal')}
                    value={item.rawText}
                    onChangeText={(rawText) => updateItem(item.key, { rawText })}
                    suffix="g"
                    keyboardType="decimal-pad"
                    errorText={submitted ? validatePositive(item.rawText) : null}
                  />
                </View>
                <View style={styles.half}>
                  <TextField
                    testID={`batch-cooked-${index}`}
                    label={t('pantryCookedTotal')}
                    value={item.cookedText}
                    onChangeText={(cookedText) =>
                      updateItem(item.key, { cookedText })
                    }
                    suffix="g"
                    keyboardType="decimal-pad"
                    errorText={
                      submitted ? validatePositive(item.cookedText) : null
                    }
                  />
                </View>
              </View>

              <Text testID={`yield-info-${index}`} style={styles.yieldInfo}>
                {measured === null
                  ? t('pantryYieldExpects', {
                      factor: expected.toFixed(2),
                      grams: Math.round(expectedCooked),
                    })
                  : t('pantryYieldMeasured', {
                      measured: measured.toFixed(2),
                      expected: expected.toFixed(2),
                    })}
              </Text>

              {deviates && measured !== null ? (
                <View style={styles.deviationWrap}>
                  <Text testID={`yield-note-${index}`} style={styles.warning}>
                    {t('pantryYieldDeviation', {
                      percent: Math.round(
                        yieldDeviation(measured, expected) * 100,
                      ),
                    })}
                  </Text>
                  {canUpdateRecipe ? (
                    <View style={styles.switchRow}>
                      <Text style={typography.body}>
                        {t('pantryUpdateYield')}
                      </Text>
                      <Switch
                        testID={`update-yield-${index}`}
                        value={item.updateYield}
                        onValueChange={(updateYield) =>
                          updateItem(item.key, { updateYield })
                        }
                        trackColor={{
                          false: colors.outline,
                          true: colors.inkRed,
                        }}
                        thumbColor={colors.cream}
                      />
                    </View>
                  ) : null}
                </View>
              ) : null}
            </Card>
          );
        })}

        {submitted && items.length === 0 ? (
          <Text testID="items-error" style={styles.inlineError}>
            {t('pantryAddAtLeastOne')}
          </Text>
        ) : null}

        <Button
          testID="add-batch-item"
          label={`+ ${t('pantryAddRecipe')}`}
          variant="secondary"
          onPress={() => setPickerOpen(true)}
        />

        <Button
          testID="save-batch"
          label={t('pantrySaveBatch')}
          variant="primary"
          onPress={handleSave}
        />
      </ScrollView>

      <RecipePickerModal
        visible={pickerOpen}
        recipes={allSummaries}
        onSelect={handleAddRecipe}
        onClose={() => setPickerOpen(false)}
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
  datesCard: {
    gap: spacing.sm,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  dateControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  itemCard: {
    gap: spacing.sm,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  weightsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  half: {
    flex: 1,
  },
  yieldInfo: {
    ...typography.caption,
    color: colors.creamMuted,
  },
  deviationWrap: {
    gap: spacing.xs,
  },
  warning: {
    ...typography.caption,
    color: colors.warning,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  inlineError: {
    ...typography.caption,
    color: colors.error,
  },
});
