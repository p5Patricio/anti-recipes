import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import {
  deriveCarbs,
  kcalDeviatesFromMacros,
  kcalFromMacros,
  type AiLocale,
} from '@anti-recipes/shared';
import {
  deleteIngredient,
  isIngredientInUse,
  listIngredients,
  saveIngredient,
  type IngredientRow,
} from '../../../db';
import { notifyDbChange, useDb } from '../../../db/context';
import { useCloudHealth } from '../../../cloud/context';
import type { AiErrorCode } from '../../../cloud/api';
import {
  Button,
  Chip,
  ConfirmModal,
  ErrorBanner,
  NoticeBanner,
  TextField,
} from '../../../components/ui';
import { i18n, useT } from '../../../i18n';
import { formatNumber, parseNumber } from '../../../lib/format';
import { colors } from '../../../theme/colors';
import { spacing, typography } from '../../../theme/theme';
import {
  INGREDIENT_CATEGORIES,
  capitalize,
  ingredientCategoryLabel,
} from '../labels';

export interface IngredientFormProps {
  /** Snapshot loaded once; null creates a new ingredient. */
  readonly initial: IngredientRow | null;
  readonly onSaved: (id: string) => void;
  readonly onDeleted?: () => void;
}

export function IngredientForm({
  initial,
  onSaved,
  onDeleted,
}: IngredientFormProps) {
  const db = useDb();
  const t = useT();

  // Form state loaded once and kept strictly local.
  const [name, setName] = useState(() => initial?.name ?? '');
  const [category, setCategory] = useState(() => initial?.category ?? 'other');
  const [kcal, setKcal] = useState(() =>
    initial ? formatNumber(initial.kcal100) : '',
  );
  const [protein, setProtein] = useState(() =>
    initial ? formatNumber(initial.protein100) : '',
  );
  const [fat, setFat] = useState(() =>
    initial ? formatNumber(initial.fat100) : '',
  );
  const [carbs, setCarbs] = useState(() =>
    initial ? formatNumber(initial.carbs100) : '',
  );
  const [fiber, setFiber] = useState(() =>
    initial ? formatNumber(initial.fiber100) : '',
  );
  const [serving, setServing] = useState(() =>
    initial?.servingG != null ? formatNumber(initial.servingG) : '',
  );
  const [isFruit, setIsFruit] = useState(() => initial?.isFruit ?? false);
  const [isVegetable, setIsVegetable] = useState(
    () => initial?.isVegetable ?? false,
  );

  const [submitted, setSubmitted] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const cloud = useCloudHealth();

  const aiErrorMessage = (code: AiErrorCode): string => {
    switch (code) {
      case 'aiBadOutput':
        return t('aiBadOutput');
      case 'aiNotConfigured':
        return t('aiNotConfigured');
      case 'unauthorized':
        return t('cloudErrorUnauthorized');
      case 'unreachable':
        return t('cloudErrorUnreachable');
      default:
        return t('cloudErrorServer');
    }
  };

  const handleAiFillMacros = async () => {
    if (!cloud.api || !cloud.available || aiBusy) return;
    const trimmedName = name.trim();
    if (trimmedName.length === 0) {
      setErrorBanner(t('aiEnterNameFirst'));
      return;
    }
    setAiBusy(true);
    setErrorBanner(null);
    setAiNotice(null);
    try {
      const locale: AiLocale = i18n.language.startsWith('es') ? 'es' : 'en';
      const result = await cloud.api.ingredientMacros({
        locale,
        name: trimmedName,
      });
      if (!result.ok) {
        setErrorBanner(aiErrorMessage(result.error));
        return;
      }
      const {
        kcal: k,
        protein: p,
        fat: f,
        fiber: fi,
        category: suggested,
      } = result.data;
      if (suggested) {
        // Never override a category the user already chose.
        setCategory((current) => (current === 'other' ? suggested : current));
      }
      const derivedCarbs = Math.max(0, deriveCarbs(k, p, f));
      setKcal(formatNumber(k));
      setProtein(formatNumber(p));
      setFat(formatNumber(f));
      setCarbs(formatNumber(derivedCarbs));
      setFiber(formatNumber(fi));
      setAiNotice(t('aiReviewBeforeSaving'));
    } finally {
      setAiBusy(false);
    }
  };

  const categories = useMemo(() => {
    const set = new Set<string>(INGREDIENT_CATEGORIES);
    if (initial?.category) set.add(initial.category);
    return Array.from(set);
  }, [initial?.category]);

  const impliedKcal = useMemo(() => {
    const k = parseNumber(kcal);
    const p = parseNumber(protein);
    const f = parseNumber(fat);
    const c = parseNumber(carbs);
    if (k === null || p === null || f === null || c === null) return null;
    if (k < 0 || p < 0 || f < 0 || c < 0) return null;
    const deviates = kcalDeviatesFromMacros({
      kcal: k,
      protein: p,
      fat: f,
      carbs: c,
    });
    return deviates ? kcalFromMacros(p, f, c) : null;
  }, [kcal, protein, fat, carbs]);

  const validateNonNeg = (val: string): string | null => {
    const n = parseNumber(val);
    if (n === null) return t('coreWidgetsEnterNumber');
    if (n < 0) return t('coreWidgetsMustBeZeroOrMore');
    return null;
  };

  const validateServing = (val: string): string | null => {
    if (val.trim().length === 0) return null;
    const n = parseNumber(val);
    if (n === null) return t('coreWidgetsEnterNumber');
    if (n <= 0) return t('coreWidgetsMustBeAboveZero');
    return null;
  };

  const validateName = (val: string): string | null => {
    const trimmed = val.trim();
    if (trimmed.length === 0) return t('recipesEnterName');
    const existing = listIngredients(db);
    const taken = existing.some(
      (i) =>
        i.id !== initial?.id &&
        i.name.toLowerCase() === trimmed.toLowerCase(),
    );
    return taken ? t('recipesIngredientNameTaken') : null;
  };

  const handleSave = () => {
    setSubmitted(true);
    setErrorBanner(null);

    const errs = [
      validateName(name),
      validateNonNeg(kcal),
      validateNonNeg(protein),
      validateNonNeg(fat),
      validateNonNeg(carbs),
      validateNonNeg(fiber),
      validateServing(serving),
    ];
    if (errs.some((e) => e !== null)) return;

    try {
      const id = saveIngredient(db, {
        id: initial?.id,
        name: name.trim(),
        category,
        isFruit,
        isVegetable,
        servingG: serving.trim().length > 0 ? parseNumber(serving) : null,
        kcal100: parseNumber(kcal)!,
        protein100: parseNumber(protein)!,
        fat100: parseNumber(fat)!,
        carbs100: parseNumber(carbs)!,
        fiber100: parseNumber(fiber)!,
      });
      notifyDbChange();
      onSaved(id);
    } catch (e) {
      setErrorBanner(t('recipesSaveIngredientError', { error: String(e) }));
    }
  };

  const handleConfirmDelete = () => {
    setConfirmDeleteOpen(false);
    if (!initial) return;
    if (isIngredientInUse(db, initial.id)) {
      setErrorBanner(t('recipesIngredientInUse'));
      return;
    }
    deleteIngredient(db, initial.id);
    notifyDbChange();
    onDeleted?.();
  };

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {errorBanner ? (
        <ErrorBanner testID="ingredient-error-banner" message={errorBanner} />
      ) : null}

      <TextField
        testID="ingredient-name"
        label={t('recipesFieldName')}
        value={name}
        onChangeText={setName}
        errorText={submitted ? validateName(name) : null}
      />

      <View style={styles.section}>
        <Text style={typography.caption}>{t('recipesFieldCategory')}</Text>
        <View testID="ingredient-category" style={styles.chipsWrap}>
          {categories.map((cat) => (
            <Chip
              key={cat}
              testID={`category-option-${cat}`}
              label={capitalize(ingredientCategoryLabel(t, cat))}
              selected={category === cat}
              onPress={() => setCategory(cat)}
            />
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={typography.subheading}>{t('recipesPer100Raw')}</Text>
        <Button
          testID="ai-fill-macros"
          label={aiBusy ? t('aiFillingMacros') : t('aiFillMacros')}
          variant="secondary"
          compact
          disabled={!cloud.available || aiBusy || name.trim().length === 0}
          onPress={() => void handleAiFillMacros()}
        />
        {!cloud.checking && !cloud.available ? (
          <NoticeBanner
            testID="ai-unavailable-notice"
            message={t('aiBackendUnreachableNotice')}
          />
        ) : null}
        {aiNotice ? (
          <NoticeBanner
            testID="ai-review-notice"
            message={aiNotice}
            tone="success"
          />
        ) : null}
      </View>

      <TextField
        testID="ingredient-kcal"
        label={t('recipesFieldCalories')}
        value={kcal}
        onChangeText={setKcal}
        suffix="kcal"
        keyboardType="decimal-pad"
        errorText={submitted ? validateNonNeg(kcal) : null}
      />
      <TextField
        testID="ingredient-protein"
        label={t('recipesFieldProtein')}
        value={protein}
        onChangeText={setProtein}
        suffix="g"
        keyboardType="decimal-pad"
        errorText={submitted ? validateNonNeg(protein) : null}
      />
      <TextField
        testID="ingredient-fat"
        label={t('recipesFieldFat')}
        value={fat}
        onChangeText={setFat}
        suffix="g"
        keyboardType="decimal-pad"
        errorText={submitted ? validateNonNeg(fat) : null}
      />
      <TextField
        testID="ingredient-carbs"
        label={t('recipesFieldCarbs')}
        value={carbs}
        onChangeText={setCarbs}
        suffix="g"
        keyboardType="decimal-pad"
        errorText={submitted ? validateNonNeg(carbs) : null}
      />
      <TextField
        testID="ingredient-fiber"
        label={t('recipesFieldFiber')}
        value={fiber}
        onChangeText={setFiber}
        suffix="g"
        keyboardType="decimal-pad"
        errorText={submitted ? validateNonNeg(fiber) : null}
      />

      {impliedKcal !== null ? (
        <NoticeBanner
          testID="energy-warning"
          message={t('recipesEnergyWarning', {
            kcal: Math.round(impliedKcal),
          })}
        />
      ) : null}

      <View style={styles.switchRow}>
        <Text style={typography.body}>{t('recipesCountsAsFruit')}</Text>
        <Switch
          testID="ingredient-is-fruit"
          value={isFruit}
          onValueChange={setIsFruit}
          trackColor={{ false: colors.outline, true: colors.inkRed }}
          thumbColor={colors.cream}
        />
      </View>

      <View style={styles.switchRow}>
        <Text style={typography.body}>{t('recipesCountsAsVegetable')}</Text>
        <Switch
          testID="ingredient-is-vegetable"
          value={isVegetable}
          onValueChange={setIsVegetable}
          trackColor={{ false: colors.outline, true: colors.inkRed }}
          thumbColor={colors.cream}
        />
      </View>

      <TextField
        testID="ingredient-serving"
        label={t('recipesServingLabel')}
        value={serving}
        onChangeText={setServing}
        suffix="g"
        keyboardType="decimal-pad"
        errorText={submitted ? validateServing(serving) : null}
      />

      <View style={styles.footerActions}>
        <Button
          testID="save-ingredient"
          label={t('recipesSaveIngredient')}
          variant="primary"
          onPress={handleSave}
        />
        {initial ? (
          <Button
            testID="delete-ingredient"
            label={t('recipesDelete')}
            variant="danger"
            onPress={() => setConfirmDeleteOpen(true)}
          />
        ) : null}
      </View>

      <ConfirmModal
        visible={confirmDeleteOpen}
        title={t('recipesDeleteIngredientTitle', {
          name: initial?.name ?? '',
        })}
        message={t('recipesDeleteIngredientMessage')}
        cancelLabel={t('recipesCancel')}
        confirmLabel={t('recipesDelete')}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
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
  section: {
    gap: spacing.xs,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  footerActions: {
    gap: spacing.sm,
    marginTop: spacing.md,
  },
});
