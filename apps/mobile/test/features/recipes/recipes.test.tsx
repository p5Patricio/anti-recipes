import React from 'react';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import { recipeNutrition, type RecipeKind } from '@anti-recipes/shared';
import { i18n, setLocaleOverride } from '../../../src/i18n';
import { createTestDb, type TestDbHandle } from '../../db/helpers';
import {
  createBatch,
  getRecipeDetail,
  listIngredients,
  listRecipes,
  listTools,
  pendingOutbox,
  saveRecipe,
  seedDatabase,
} from '../../../src/db';
import { DatabaseProvider, notifyDbChange } from '../../../src/db/context';
import RecipesScreen from '../../../app/(tabs)/recipes/index';
import RecipeDetailScreen from '../../../app/(tabs)/recipes/[id]';
import RecipeEditScreen from '../../../app/(tabs)/recipes/edit';

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
    back: mockBack,
    replace: mockReplace,
  }),
  useLocalSearchParams: () => mockParams,
  Stack: { Screen: () => null },
}));

jest.mock('../../../src/lib/images', () => ({
  pickAndStoreImage: jest.fn(async () => 'file:///docs/images/picked.jpg'),
}));

describe('Recipes library, detail and editor', () => {
  let handle: TestDbHandle;

  beforeEach(async () => {
    handle = createTestDb();
    seedDatabase(handle.db);
    await setLocaleOverride('en');
    mockPush.mockReset();
    mockBack.mockReset();
    mockReplace.mockReset();
    mockParams = {};
  });

  afterEach(() => {
    handle.close();
  });

  function wrap(ui: React.ReactElement) {
    return (
      <I18nextProvider i18n={i18n}>
        <DatabaseProvider db={handle.db}>{ui}</DatabaseProvider>
      </I18nextProvider>
    );
  }

  function ingredientByName(name: string) {
    const found = listIngredients(handle.db).find((i) => i.name === name);
    if (!found) throw new Error(`Missing ingredient ${name}`);
    return found;
  }

  function seedRecipeFixture(
    name: string,
    opts: {
      kind?: RecipeKind;
      yieldFactor?: number;
      ingredientName?: string;
      rawG?: number;
      imagePath?: string | null;
    } = {},
  ) {
    const ing = ingredientByName(opts.ingredientName ?? 'Chicken breast');
    return saveRecipe(handle.db, {
      name,
      kind: opts.kind ?? 'proteinBase',
      expectedYieldFactor: opts.yieldFactor ?? 0.75,
      imagePath: opts.imagePath ?? null,
      ingredients: [{ ingredientId: ing.id, rawG: opts.rawG ?? 400 }],
    });
  }

  it('shows empty state inviting first recipe', async () => {
    await render(wrap(<RecipesScreen />));
    expect(screen.getByText('No recipes yet')).toBeTruthy();
    expect(screen.getByTestId('add-recipe')).toBeTruthy();
  });

  it('renders Spanish copy when locale is es', async () => {
    await setLocaleOverride('es');
    await render(wrap(<RecipesScreen />));
    expect(screen.getByText('Recetas')).toBeTruthy();
    expect(screen.getByText('Todas')).toBeTruthy();
    expect(screen.getByText('Base de proteína')).toBeTruthy();
    expect(screen.getByText('Aún no hay recetas')).toBeTruthy();
    expect(screen.queryByText('No recipes yet')).toBeNull();
  });

  it('filters recipes by search text ("egg") and by kind chips', async () => {
    seedRecipeFixture('Grilled chicken', { kind: 'proteinBase' });
    seedRecipeFixture('Scrambled egg bowl', {
      kind: 'complete',
      ingredientName: 'Egg',
      rawG: 150,
      yieldFactor: 0.9,
    });
    seedRecipeFixture('Garlic sauce', { kind: 'sauce', yieldFactor: 1 });

    await render(wrap(<RecipesScreen />));
    expect(screen.getByText('Grilled chicken')).toBeTruthy();
    expect(screen.getByText('Scrambled egg bowl')).toBeTruthy();
    expect(screen.getByText('Garlic sauce')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('recipe-search'), 'egg');
    expect(screen.getByText('Scrambled egg bowl')).toBeTruthy();
    expect(screen.queryByText('Grilled chicken')).toBeNull();
    expect(screen.queryByText('Garlic sauce')).toBeNull();

    await fireEvent.changeText(screen.getByTestId('recipe-search'), '');
    await fireEvent.press(screen.getByTestId('filter-sauce'));
    expect(screen.getByText('Garlic sauce')).toBeTruthy();
    expect(screen.queryByText('Grilled chicken')).toBeNull();

    await fireEvent.press(screen.getByTestId('filter-carbBase'));
    expect(screen.getByText('Nothing in this group yet')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('filter-all'));
    expect(screen.getByText('Grilled chicken')).toBeTruthy();
  });

  it('displays macros per 100 g cooked matching shared recipeNutrition', async () => {
    const chicken = ingredientByName('Chicken breast');
    const id = seedRecipeFixture('Lemon chicken', {
      kind: 'complete',
      yieldFactor: 0.75,
      rawG: 400,
      imagePath: 'file:///docs/images/lemon.jpg',
    });

    const expected = recipeNutrition(
      [
        {
          per100: {
            kcal: chicken.kcal100,
            protein: chicken.protein100,
            fat: chicken.fat100,
            carbs: chicken.carbs100,
            fiber: chicken.fiber100,
          },
          rawGrams: 400,
        },
      ],
      0.75,
    );

    await render(wrap(<RecipesScreen />));
    expect(screen.getByTestId(`recipe-card-${id}`)).toBeTruthy();
    expect(screen.getByTestId(`recipe-thumb-${id}`)).toBeTruthy();
    expect(screen.getByText('Complete · yield 0.75')).toBeTruthy();
    expect(
      screen.getByText(
        `${Math.round(expected.per100Cooked.kcal)} kcal · P ${Math.round(expected.per100Cooked.protein)} · F ${Math.round(expected.per100Cooked.fat)} · C ${Math.round(expected.per100Cooked.carbs)} · Fiber ${Math.round(expected.per100Cooked.fiber)}`,
      ),
    ).toBeTruthy();
    expect(screen.getByText('160 kcal · P 30 · F 3 · C 0 · Fiber 0')).toBeTruthy();
  });

  it('creates a recipe end to end with ingredients, steps, tools and writes to outbox', async () => {
    const chicken = ingredientByName('Chicken breast');
    const oven = listTools(handle.db).find((t) => t.name === 'Oven')!;

    await render(wrap(<RecipeEditScreen />));
    await fireEvent.changeText(
      screen.getByTestId('recipe-name'),
      'Sheet pan chicken',
    );
    await fireEvent.press(screen.getByTestId('kind-option-complete'));
    await fireEvent.changeText(screen.getByTestId('recipe-yield'), '0.75');

    await fireEvent.press(screen.getByTestId('add-ingredient-line'));
    await fireEvent.changeText(screen.getByTestId('ingredient-search'), 'chick');
    await fireEvent.press(screen.getByTestId(`pick-ingredient-${chicken.id}`));
    await fireEvent.changeText(
      screen.getByTestId(`line-grams-${chicken.id}`),
      '400',
    );

    expect(screen.getByText('Raw weight: 400 g')).toBeTruthy();
    expect(screen.getByText('Expected cooked weight: 300 g')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('add-step'));
    await fireEvent.press(screen.getByTestId('add-step'));
    expect(screen.getByTestId('step-technique-0').props.multiline).toBe(true);
    await fireEvent.changeText(screen.getByTestId('step-technique-0'), 'Season');
    await fireEvent.changeText(screen.getByTestId('step-technique-1'), 'Roast');
    await fireEvent.changeText(screen.getByTestId('step-temp-1'), '200');
    await fireEvent.changeText(screen.getByTestId('step-minutes-1'), '25');
    await fireEvent.press(screen.getByTestId('step-down-0'));

    await fireEvent.press(screen.getByTestId(`tool-chip-${oven.id}`));
    await fireEvent.press(screen.getByTestId('add-tool'));
    await fireEvent.changeText(screen.getByTestId('new-tool-name'), 'Blender');
    await fireEvent.press(screen.getByTestId('confirm-add-tool'));

    await fireEvent.press(screen.getByTestId('save-recipe'));

    expect(mockBack).toHaveBeenCalled();
    const saved = listRecipes(handle.db);
    expect(saved).toHaveLength(1);
    const detail = getRecipeDetail(handle.db, saved[0].id)!;
    expect(detail.recipe.name).toBe('Sheet pan chicken');
    expect(detail.recipe.kind).toBe('complete');
    expect(detail.recipe.expectedYieldFactor).toBe(0.75);
    expect(detail.steps.map((s) => s.technique)).toEqual(['Roast', 'Season']);
    expect(detail.steps[0].tempC).toBe(200);
    expect(detail.steps[0].minutes).toBe(25);
    expect(new Set(detail.tools.map((t) => t.name))).toEqual(
      new Set(['Oven', 'Blender']),
    );
    const outboxRecipes = pendingOutbox(handle.db, 500).find(
      (b) => b.entity === 'recipes',
    );
    expect(outboxRecipes?.rows.some((r) => r.id === saved[0].id)).toBe(true);
  });

  it('rejects a recipe without name, ingredients or valid yield', async () => {
    await render(wrap(<RecipeEditScreen />));
    await fireEvent.changeText(screen.getByTestId('recipe-yield'), '3.5');
    await fireEvent.press(screen.getByTestId('save-recipe'));

    expect(screen.getByText('Enter a name')).toBeTruthy();
    expect(screen.getByText('Must be above 0 and at most 3')).toBeTruthy();
    expect(screen.getByTestId('lines-error')).toBeTruthy();
    expect(listRecipes(handle.db)).toHaveLength(0);
  });

  it('does not reset a field being edited when the database emits a change', async () => {
    const id = seedRecipeFixture('Grilled chicken');
    mockParams = { id };

    await render(wrap(<RecipeEditScreen />));
    const nameInput = screen.getByTestId('recipe-name');
    expect(nameInput.props.value).toBe('Grilled chicken');

    await fireEvent.changeText(nameInput, 'Smoked chicken in progress');
    saveRecipe(handle.db, {
      id,
      name: 'Externally renamed chicken',
      kind: 'proteinBase',
      expectedYieldFactor: 0.75,
      ingredients: [
        { ingredientId: ingredientByName('Chicken breast').id, rawG: 400 },
      ],
    });
    await act(async () => {
      notifyDbChange();
    });

    expect(screen.getByTestId('recipe-name').props.value).toBe(
      'Smoked chicken in progress',
    );
  });

  it('detail opens composer prefilled via ?recipeId= on Log as meal and deletes unused recipe', async () => {
    const id = seedRecipeFixture('Grilled chicken');
    mockParams = { id };

    await render(wrap(<RecipeDetailScreen />));
    expect(screen.getByText('Grilled chicken')).toBeTruthy();
    expect(screen.getByText('Chicken breast')).toBeTruthy();
    expect(screen.getByText('400 g raw')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('log-as-meal'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/compose',
      params: { recipeId: id },
    });

    await fireEvent.press(screen.getByTestId('delete-recipe'));
    expect(screen.getByText('Delete "Grilled chicken"?')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('confirm-delete'));

    expect(getRecipeDetail(handle.db, id)).toBeNull();
    expect(mockBack).toHaveBeenCalled();
  });

  it('blocks deleting a recipe used by a cooked batch', async () => {
    const id = seedRecipeFixture('Grilled chicken');
    createBatch(handle.db, {
      cookedOn: '2026-10-05',
      coversFrom: '2026-10-05',
      coversTo: '2026-10-08',
      items: [{ recipeId: id, rawTotalG: 400, cookedTotalG: 300 }],
    });
    mockParams = { id };

    await render(wrap(<RecipeDetailScreen />));
    await fireEvent.press(screen.getByTestId('delete-recipe'));
    await fireEvent.press(screen.getByTestId('confirm-delete'));

    expect(
      screen.getByText(
        'This recipe is used by a cooked batch, so it cannot be deleted.',
      ),
    ).toBeTruthy();
    expect(getRecipeDetail(handle.db, id)).not.toBeNull();
  });
});
