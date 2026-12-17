import React, { useMemo, useState } from 'react';
import {
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  RECIPE_KINDS,
  newId,
  recipeNutrition,
  type RawIngredient,
  type RecipeKind,
} from '@anti-recipes/shared';
import {
  addTool,
  deleteRecipe,
  ingredientPer100g,
  isRecipeInUse,
  listIngredients,
  listTools,
  saveRecipe,
  type IngredientRow,
  type RecipeDetail,
  type ToolRow,
} from '../../../db';
import { notifyDbChange, useDb, useDbVersion } from '../../../db/context';
import {
  Button,
  Chip,
  ConfirmModal,
  ErrorBanner,
  TextField,
} from '../../../components/ui';
import { useT } from '../../../i18n';
import { formatNumber, parseNumber, withAlpha } from '../../../lib/format';
import { pickAndStoreImage } from '../../../lib/images';
import { colors } from '../../../theme/colors';
import { radius, spacing, typography } from '../../../theme/theme';
import { recipeKindLabel } from '../labels';
import { IngredientPickerModal } from './IngredientPickerModal';
import { RecipeSummaryCard } from './RecipeSummaryCard';
import { StepEditorCard, type StepDraftState } from './StepEditorCard';

const MAX_YIELD_FACTOR = 3;

interface LineState {
  readonly ingredient: IngredientRow;
  readonly grams: string;
}

export interface RecipeEditorFormProps {
  /** Snapshot loaded once by the screen; null when creating a new recipe. */
  readonly initial: RecipeDetail | null;
  readonly onSaved: (id: string) => void;
  readonly onDeleted?: () => void;
}

export function RecipeEditorForm({
  initial,
  onSaved,
  onDeleted,
}: RecipeEditorFormProps) {
  const db = useDb();
  const dbVersion = useDbVersion();
  const t = useT();

  // Form state initialized ONCE from `initial` and kept local.
  const [name, setName] = useState(() => initial?.recipe.name ?? '');
  const [kind, setKind] = useState<RecipeKind>(
    () => initial?.recipe.kind ?? 'proteinBase',
  );
  const [yieldText, setYieldText] = useState(() =>
    initial ? formatNumber(initial.recipe.expectedYieldFactor) : '1',
  );
  const [notes, setNotes] = useState(() => initial?.recipe.notes ?? '');
  const [imagePath, setImagePath] = useState<string | null>(
    () => initial?.recipe.imagePath ?? null,
  );
  const [lines, setLines] = useState<LineState[]>(() =>
    (initial?.ingredients ?? []).map((l) => ({
      ingredient: l.ingredient,
      grams: formatNumber(l.rawG),
    })),
  );
  const [steps, setSteps] = useState<StepDraftState[]>(() =>
    (initial?.steps ?? []).map((s) => ({
      key: s.id,
      technique: s.technique,
      tempC: s.tempC !== null ? String(s.tempC) : '',
      minutes: s.minutes !== null ? String(s.minutes) : '',
      toolId: s.toolId,
    })),
  );
  const [toolIds, setToolIds] = useState<Set<string>>(
    () => new Set((initial?.tools ?? []).map((tool) => tool.id)),
  );

  // Pickers & dialogs
  const [ingredientPickerOpen, setIngredientPickerOpen] = useState(false);
  const [addToolOpen, setAddToolOpen] = useState(false);
  const [newToolName, setNewToolName] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  // Validation & feedback
  const [submitted, setSubmitted] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Catalog lists for pickers refresh cleanly without touching form fields.
  const allIngredients = useMemo(
    () => listIngredients(db),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, dbVersion],
  );
  const allTools = useMemo(
    () => listTools(db),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, dbVersion],
  );

  const nutrition = useMemo(() => {
    const factor = parseNumber(yieldText);
    const validFactor =
      factor !== null && factor > 0 && factor <= MAX_YIELD_FACTOR ? factor : 0;
    const rawInputs: RawIngredient[] = [];
    for (const line of lines) {
      const g = parseNumber(line.grams);
      if (g !== null && g > 0) {
        rawInputs.push({
          per100: ingredientPer100g(line.ingredient),
          rawGrams: g,
        });
      }
    }
    return recipeNutrition(rawInputs, validFactor);
  }, [lines, yieldText]);

  const validateName = (val: string): string | null =>
    val.trim().length === 0 ? t('recipesEnterName') : null;

  const validateYield = (val: string): string | null => {
    const n = parseNumber(val);
    if (n === null) return t('coreWidgetsEnterNumber');
    if (n <= 0 || n > MAX_YIELD_FACTOR) return t('recipesYieldRange');
    return null;
  };

  const validateLineGrams = (val: string): string | null => {
    const n = parseNumber(val);
    if (n === null) return t('coreWidgetsEnterNumber');
    if (n <= 0) return t('coreWidgetsMustBeAboveZero');
    return null;
  };

  const validateWholeOptional = (val: string): string | null => {
    const trimmed = val.trim();
    if (trimmed.length === 0) return null;
    if (!/^\d+$/.test(trimmed)) return t('recipesWholeNumber');
    return null;
  };

  const nameError = submitted ? validateName(name) : null;
  const yieldError = submitted ? validateYield(yieldText) : null;
  const linesError = submitted && lines.length === 0;

  const handlePickPhoto = async () => {
    const stored = await pickAndStoreImage();
    if (stored) {
      setImagePath(stored);
    }
  };

  const handleAddIngredient = (ingredient: IngredientRow) => {
    setLines((prev) => [...prev, { ingredient, grams: '' }]);
    setIngredientPickerOpen(false);
  };

  const handleUpdateLineGrams = (ingredientId: string, grams: string) => {
    setLines((prev) =>
      prev.map((l) =>
        l.ingredient.id === ingredientId ? { ...l, grams } : l,
      ),
    );
  };

  const handleRemoveLine = (ingredientId: string) => {
    setLines((prev) => prev.filter((l) => l.ingredient.id !== ingredientId));
  };

  const handleToggleTool = (id: string) => {
    setToolIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleConfirmAddTool = () => {
    const trimmed = newToolName.trim();
    if (trimmed.length === 0) return;
    const match = allTools.find(
      (tool: ToolRow) => tool.name.toLowerCase() === trimmed.toLowerCase(),
    );
    const id = match ? match.id : addTool(db, trimmed);
    if (!match) {
      notifyDbChange();
    }
    setToolIds((prev) => new Set(prev).add(id));
    setNewToolName('');
    setAddToolOpen(false);
  };

  const handleAddStep = () => {
    setSteps((prev) => [
      ...prev,
      {
        key: newId(),
        technique: '',
        tempC: '',
        minutes: '',
        toolId: null,
      },
    ]);
  };

  const handleUpdateStep = (
    index: number,
    patch: Partial<Omit<StepDraftState, 'key'>>,
  ) => {
    setSteps((prev) =>
      prev.map((s, i) => (i === index ? { ...s, ...patch } : s)),
    );
  };

  const handleMoveStep = (index: number, delta: number) => {
    setSteps((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleRemoveStep = (index: number) => {
    setSteps((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSave = () => {
    setSubmitted(true);
    setErrorBanner(null);

    const nErr = validateName(name);
    const yErr = validateYield(yieldText);
    const hasLineErrors = lines.some((l) => validateLineGrams(l.grams) !== null);
    const hasStepErrors = steps.some(
      (s) =>
        s.technique.trim().length === 0 ||
        validateWholeOptional(s.tempC) !== null ||
        validateWholeOptional(s.minutes) !== null,
    );

    if (nErr || yErr || lines.length === 0 || hasLineErrors || hasStepErrors) {
      return;
    }

    try {
      const trimmedNotes = notes.trim();
      const id = saveRecipe(db, {
        id: initial?.recipe.id,
        name: name.trim(),
        kind,
        expectedYieldFactor: parseNumber(yieldText)!,
        notes: trimmedNotes.length > 0 ? trimmedNotes : null,
        imagePath,
        ingredients: lines.map((l) => ({
          ingredientId: l.ingredient.id,
          rawG: parseNumber(l.grams)!,
        })),
        steps: steps.map((s) => ({
          technique: s.technique.trim(),
          tempC:
            s.tempC.trim().length > 0 ? Number.parseInt(s.tempC.trim(), 10) : null,
          minutes:
            s.minutes.trim().length > 0
              ? Number.parseInt(s.minutes.trim(), 10)
              : null,
          toolId: s.toolId,
        })),
        toolIds: Array.from(toolIds),
      });
      notifyDbChange();
      onSaved(id);
    } catch (e) {
      setErrorBanner(t('recipesSaveRecipeError', { error: String(e) }));
    }
  };

  const handleConfirmDelete = () => {
    setConfirmDeleteOpen(false);
    if (!initial) return;
    if (isRecipeInUse(db, initial.recipe.id)) {
      setErrorBanner(t('recipesRecipeInUse'));
      return;
    }
    deleteRecipe(db, initial.recipe.id);
    notifyDbChange();
    onDeleted?.();
  };

  const excludeIngredientIds = useMemo(
    () => new Set(lines.map((l) => l.ingredient.id)),
    [lines],
  );

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {errorBanner ? (
        <ErrorBanner testID="recipe-error-banner" message={errorBanner} />
      ) : null}

      <View style={styles.section}>
        <Text style={typography.subheading}>{t('recipesPhotoSection')}</Text>
        {imagePath ? (
          <Image
            testID="recipe-photo-preview"
            source={{ uri: imagePath }}
            style={styles.photoPreview}
            resizeMode="cover"
          />
        ) : null}
        <View style={styles.photoActions}>
          <Button
            testID="pick-recipe-photo"
            label={imagePath ? t('recipesChangePhoto') : t('recipesAddPhoto')}
            variant="secondary"
            compact
            onPress={handlePickPhoto}
          />
          {imagePath ? (
            <Button
              testID="remove-recipe-photo"
              label={t('recipesRemovePhoto')}
              variant="ghost"
              compact
              onPress={() => setImagePath(null)}
            />
          ) : null}
        </View>
      </View>

      <TextField
        testID="recipe-name"
        label={t('recipesFieldName')}
        value={name}
        onChangeText={setName}
        errorText={nameError}
      />

      <View style={styles.section}>
        <Text style={typography.caption}>{t('recipesFieldKind')}</Text>
        <View testID="recipe-kind" style={styles.chipsWrap}>
          {RECIPE_KINDS.map((k) => (
            <Chip
              key={k}
              testID={`kind-option-${k}`}
              label={recipeKindLabel(t, k)}
              selected={kind === k}
              onPress={() => setKind(k)}
            />
          ))}
        </View>
      </View>

      <TextField
        testID="recipe-yield"
        label={t('recipesYieldLabel')}
        value={yieldText}
        onChangeText={setYieldText}
        helperText={t('recipesYieldHelper')}
        keyboardType="decimal-pad"
        errorText={yieldError}
      />

      <View style={styles.section}>
        <Text style={typography.subheading}>{t('recipesIngredientsTitle')}</Text>
        {lines.map((line) => (
          <View key={line.ingredient.id} style={styles.lineRow}>
            <Text style={styles.lineName} numberOfLines={2}>
              {line.ingredient.name}
            </Text>
            <View style={styles.lineGramsWrap}>
              <TextField
                testID={`line-grams-${line.ingredient.id}`}
                label={t('recipesLineRawLabel')}
                value={line.grams}
                onChangeText={(val) =>
                  handleUpdateLineGrams(line.ingredient.id, val)
                }
                suffix="g"
                keyboardType="decimal-pad"
                errorText={submitted ? validateLineGrams(line.grams) : null}
              />
            </View>
            <Button
              testID={`remove-line-${line.ingredient.id}`}
              label="✕"
              variant="ghost"
              compact
              onPress={() => handleRemoveLine(line.ingredient.id)}
            />
          </View>
        ))}

        {linesError ? (
          <Text testID="lines-error" style={styles.inlineError}>
            {t('recipesLinesError')}
          </Text>
        ) : null}

        <Button
          testID="add-ingredient-line"
          label={`+ ${t('recipesAddIngredient')}`}
          variant="secondary"
          onPress={() => setIngredientPickerOpen(true)}
        />
      </View>

      <RecipeSummaryCard nutrition={nutrition} />

      <View style={styles.section}>
        <Text style={typography.subheading}>{t('recipesSectionTools')}</Text>
        <View style={styles.chipsWrap}>
          {allTools.map((tool) => (
            <Chip
              key={tool.id}
              testID={`tool-chip-${tool.id}`}
              label={tool.name}
              selected={toolIds.has(tool.id)}
              onPress={() => handleToggleTool(tool.id)}
            />
          ))}
          <Chip
            testID="add-tool"
            label={`+ ${t('recipesAddTool')}`}
            selected={false}
            onPress={() => setAddToolOpen(true)}
          />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={typography.subheading}>{t('recipesSectionSteps')}</Text>
        {steps.map((step, index) => (
          <StepEditorCard
            key={step.key}
            index={index}
            step={step}
            tools={allTools}
            techniqueError={
              submitted && step.technique.trim().length === 0
                ? t('recipesDescribeStep')
                : null
            }
            tempError={submitted ? validateWholeOptional(step.tempC) : null}
            minutesError={submitted ? validateWholeOptional(step.minutes) : null}
            onChange={(patch) => handleUpdateStep(index, patch)}
            onMoveUp={index === 0 ? undefined : () => handleMoveStep(index, -1)}
            onMoveDown={
              index === steps.length - 1
                ? undefined
                : () => handleMoveStep(index, 1)
            }
            onRemove={() => handleRemoveStep(index)}
          />
        ))}
        <Button
          testID="add-step"
          label={`+ ${t('recipesAddStep')}`}
          variant="secondary"
          onPress={handleAddStep}
        />
      </View>

      <TextField
        testID="recipe-notes"
        label={t('recipesFieldNotes')}
        value={notes}
        onChangeText={setNotes}
        multiline
      />

      <View style={styles.footerActions}>
        <Button
          testID="save-recipe"
          label={t('recipesSaveRecipe')}
          variant="primary"
          onPress={handleSave}
        />
        {initial ? (
          <Button
            testID="delete-recipe-editor"
            label={t('recipesDeleteRecipe')}
            variant="danger"
            onPress={() => setConfirmDeleteOpen(true)}
          />
        ) : null}
      </View>

      <IngredientPickerModal
        visible={ingredientPickerOpen}
        ingredients={allIngredients}
        excludeIds={excludeIngredientIds}
        onSelect={handleAddIngredient}
        onClose={() => setIngredientPickerOpen(false)}
      />

      <Modal
        visible={addToolOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAddToolOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={typography.heading}>{t('recipesAddTool')}</Text>
            <TextField
              testID="new-tool-name"
              label={t('recipesToolNameLabel')}
              value={newToolName}
              onChangeText={setNewToolName}
            />
            <View style={styles.modalActions}>
              <Button
                label={t('recipesCancel')}
                variant="ghost"
                onPress={() => {
                  setNewToolName('');
                  setAddToolOpen(false);
                }}
              />
              <Button
                testID="confirm-add-tool"
                label={t('recipesAddConfirm')}
                variant="primary"
                onPress={handleConfirmAddTool}
              />
            </View>
          </View>
        </View>
      </Modal>

      <ConfirmModal
        visible={confirmDeleteOpen}
        title={t('recipesDeleteRecipeTitle', {
          name: initial?.recipe.name ?? '',
        })}
        message={t('recipesDeleteRecipeMessage')}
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
    gap: spacing.lg,
    paddingBottom: spacing.xxl * 2,
  },
  section: {
    gap: spacing.sm,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  photoPreview: {
    width: '100%',
    height: 180,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceRaised,
  },
  photoActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  lineName: {
    ...typography.body,
    flex: 3,
  },
  lineGramsWrap: {
    flex: 2,
  },
  inlineError: {
    ...typography.caption,
    color: colors.error,
  },
  footerActions: {
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: withAlpha(colors.ink, 0.78),
    justifyContent: 'center',
    padding: spacing.xl,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.outline,
    padding: spacing.xl,
    gap: spacing.md,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
});
