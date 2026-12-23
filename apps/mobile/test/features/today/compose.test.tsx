import React from 'react';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { i18n, setLocaleOverride } from '../../../src/i18n';
import { colors } from '../../../src/theme/colors';
import { createTestDb, type TestDbHandle } from '../../db/helpers';
import {
  createBatch,
  listIngredients,
  loadDay,
  loadStock,
  saveRecipe,
  seedDatabase,
  upsertMeal,
} from '../../../src/db';
import { DatabaseProvider, notifyDbChange } from '../../../src/db/context';
import ComposeMealScreen from '../../../app/compose';

const MONDAY = '2026-10-05';
const mockBack = jest.fn();
const mockDismissTo = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: jest.fn(),
    back: mockBack,
    dismissTo: mockDismissTo,
  }),
  useLocalSearchParams: () => mockParams,
  Stack: { Screen: () => null },
}));

describe('Compose meal screen', () => {
  let handle: TestDbHandle;
  let chickenRecipeId: string;
  let chickenItemId: string;

  beforeEach(async () => {
    handle = createTestDb();
    seedDatabase(handle.db);
    await setLocaleOverride('en');
    mockBack.mockReset();
    mockDismissTo.mockReset();
    mockParams = { date: MONDAY, slot: '1' };

    const chicken = listIngredients(handle.db).find(
      (i) => i.name === 'Chicken breast',
    )!;
    chickenRecipeId = saveRecipe(handle.db, {
      name: 'Grilled chicken',
      kind: 'proteinBase',
      expectedYieldFactor: 0.75,
      ingredients: [{ ingredientId: chicken.id, rawG: 400 }],
    });
    createBatch(handle.db, {
      cookedOn: '2026-10-01',
      coversFrom: '2026-10-01',
      coversTo: '2026-10-05',
      items: [{ recipeId: chickenRecipeId, rawTotalG: 400, cookedTotalG: 300 }],
    });
    chickenItemId = loadStock(handle.db)[0].batchItemId;
  });

  afterEach(() => {
    handle.close();
  });

  function renderComposer() {
    return render(
      <I18nextProvider i18n={i18n}>
        <DatabaseProvider db={handle.db} today={MONDAY}>
          <ComposeMealScreen />
        </DatabaseProvider>
      </I18nextProvider>,
    );
  }

  function ingredientByName(name: string) {
    return listIngredients(handle.db).find((i) => i.name === name)!;
  }

  it('composes a meal from pantry stock and a fresh ingredient', async () => {
    await renderComposer();
    expect(screen.getByText('Mon, Oct 5')).toBeTruthy();
    expect(screen.getByText('Protein 50 g below 50-55 g')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('add-from-pantry'));
    await fireEvent.press(screen.getByTestId(`pick-stock-${chickenItemId}`));
    await fireEvent.press(screen.getByTestId(`chip-b${chickenItemId}-100`));
    await fireEvent.press(screen.getByTestId(`chip-b${chickenItemId}-50`));
    expect(screen.getByTestId(`grams-b${chickenItemId}`).props.value).toBe('150');
    expect(screen.getByText('Protein 5 g below 50-55 g')).toBeTruthy();
    expect(
      StyleSheet.flatten(screen.getByTestId('protein-status').props.style)
        .borderColor,
    ).toBe(colors.statusAbove);

    const egg = ingredientByName('Egg');
    await fireEvent.press(screen.getByTestId('add-fresh'));
    await fireEvent.press(screen.getByTestId(`pick-ingredient-${egg.id}`));
    await fireEvent.changeText(screen.getByTestId(`grams-i${egg.id}`), '50');
    expect(screen.getByText('Protein on target (50-55 g)')).toBeTruthy();
    expect(
      StyleSheet.flatten(screen.getByTestId('protein-status').props.style)
        .borderColor,
    ).toBe(colors.statusWithin);

    await fireEvent.press(screen.getByTestId('save-meal'));
    expect(mockBack).toHaveBeenCalled();
    expect(mockDismissTo).not.toHaveBeenCalled();

    const meal = loadDay(handle.db, MONDAY)[0];
    expect(meal.slot).toBe(1);
    expect(meal.dayType).toBe('training');
    expect(
      meal.components.map((c) => [c.batchItemId, c.ingredientId, c.grams]),
    ).toEqual([
      [chickenItemId, null, 150],
      [null, egg.id, 50],
    ]);
    expect(loadStock(handle.db)[0].remainingG).toBe(150);
  });

  it('shows remaining kcal/carbs of the day after this meal and over-range protein status', async () => {
    const oil = ingredientByName('Olive oil');
    upsertMeal(handle.db, {
      date: MONDAY,
      slot: 2,
      dayType: 'training',
      components: [{ ingredientId: oil.id, grams: 10 }],
    });

    await renderComposer();
    await fireEvent.press(screen.getByTestId('add-from-pantry'));
    await fireEvent.press(screen.getByTestId(`pick-stock-${chickenItemId}`));
    await fireEvent.changeText(
      screen.getByTestId(`grams-b${chickenItemId}`),
      '100',
    );
    expect(
      screen.getByText(
        'Left today after this meal (training day): 2202 kcal · 295 g carbs',
      ),
    ).toBeTruthy();

    await fireEvent.changeText(
      screen.getByTestId(`grams-b${chickenItemId}`),
      '200',
    );
    expect(screen.getByText('Protein 5 g above 50-55 g')).toBeTruthy();
    expect(
      StyleSheet.flatten(screen.getByTestId('protein-status').props.style)
        .borderColor,
    ).toBe(colors.statusAbove);
  });

  it('suggests protein grams accounting for other components and remaining stock', async () => {
    await renderComposer();
    expect(
      screen.getByTestId('suggest-protein').props.accessibilityState?.disabled,
    ).toBe(true);
    expect(screen.getByTestId('suggest-hint')).toBeTruthy();

    const egg = ingredientByName('Egg');
    await fireEvent.press(screen.getByTestId('add-fresh'));
    await fireEvent.press(screen.getByTestId(`pick-ingredient-${egg.id}`));
    await fireEvent.changeText(screen.getByTestId(`grams-i${egg.id}`), '100');

    await fireEvent.press(screen.getByTestId('add-from-pantry'));
    await fireEvent.press(screen.getByTestId(`pick-stock-${chickenItemId}`));
    await fireEvent.press(screen.getByTestId('suggest-protein'));

    // (52.5 - 12.6) / 0.3 = 133 g
    expect(screen.getByTestId(`grams-b${chickenItemId}`).props.value).toBe('133');
    expect(screen.getByText('Protein on target (50-55 g)')).toBeTruthy();
    expect(screen.queryByTestId('suggest-hint')).toBeNull();
  });

  it('caps quick chips to remaining stock and asks confirmation when exceeding stock', async () => {
    await renderComposer();
    await fireEvent.press(screen.getByTestId('add-from-pantry'));
    await fireEvent.press(screen.getByTestId(`pick-stock-${chickenItemId}`));
    for (let i = 0; i < 4; i += 1) {
      await fireEvent.press(screen.getByTestId(`chip-b${chickenItemId}-100`));
    }
    expect(screen.getByTestId(`grams-b${chickenItemId}`).props.value).toBe('300');

    await fireEvent.changeText(
      screen.getByTestId(`grams-b${chickenItemId}`),
      '350',
    );
    expect(screen.getByText('Only 300 g left in the pantry.')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('save-meal'));
    expect(screen.getByText('Not enough in the pantry')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('cancel-modal'));
    expect(loadDay(handle.db, MONDAY)).toHaveLength(0);

    await fireEvent.press(screen.getByTestId('save-meal'));
    await fireEvent.press(screen.getByTestId('confirm-override'));
    expect(loadDay(handle.db, MONDAY)[0].components[0].grams).toBe(350);
    expect(loadStock(handle.db)[0].remainingG).toBe(-50);
  });

  it('editing a meal gives its grams back to available stock and switching slots loads each slot', async () => {
    const oil = ingredientByName('Olive oil');
    upsertMeal(handle.db, {
      date: MONDAY,
      slot: 1,
      dayType: 'training',
      components: [{ batchItemId: chickenItemId, grams: 100 }],
    });
    upsertMeal(handle.db, {
      date: MONDAY,
      slot: 2,
      dayType: 'training',
      components: [{ ingredientId: oil.id, grams: 10 }],
    });

    await renderComposer();
    expect(screen.getByText('From pantry · 300 g available')).toBeTruthy();
    expect(screen.getByTestId(`grams-b${chickenItemId}`).props.value).toBe('100');

    await fireEvent.press(screen.getByTestId('slot-2'));
    expect(screen.getByTestId(`grams-i${oil.id}`).props.value).toBe('10');

    // Editing a field does not reset on external DB change
    await fireEvent.changeText(screen.getByTestId(`grams-i${oil.id}`), '25');
    await act(async () => {
      notifyDbChange();
    });
    expect(screen.getByTestId(`grams-i${oil.id}`).props.value).toBe('25');
  });

  it('prefills from ?recipeId= using pantry stock or recipe ingredients when no batch exists', async () => {
    // 1) Recipe with existing pantry stock
    mockParams = { recipeId: chickenRecipeId };
    const { unmount } = await renderComposer();
    expect(screen.getByTestId(`grams-b${chickenItemId}`).props.value).toBe('150');
    await unmount();

    // 2) Recipe with no pantry batch yet -> prefills fresh recipe ingredients
    const egg = ingredientByName('Egg');
    const omeletteId = saveRecipe(handle.db, {
      name: 'Egg omelette',
      kind: 'complete',
      expectedYieldFactor: 0.9,
      ingredients: [{ ingredientId: egg.id, rawG: 600 }],
    });
    mockParams = { recipeId: omeletteId };
    await renderComposer();
    // 600 g egg = 75.6 g protein; 600 * 52.5 / 75.6 = 417 g
    expect(screen.getByTestId(`grams-i${egg.id}`).props.value).toBe('417');
  });

  function saveFreshRecipe(lines: Record<string, number>): string {
    return saveRecipe(handle.db, {
      name: 'Fresh recipe',
      kind: 'complete',
      expectedYieldFactor: 0.9,
      ingredients: Object.entries(lines).map(([name, rawG]) => ({
        ingredientId: ingredientByName(name).id,
        rawG,
      })),
    });
  }

  function gramsValue(name: string): string {
    return screen.getByTestId(`grams-i${ingredientByName(name).id}`).props.value;
  }

  it('scales every raw line to one protein-per-meal portion', async () => {
    mockParams = {
      recipeId: saveFreshRecipe({ 'Chicken breast': 800, 'Olive oil': 20 }),
    };
    await renderComposer();
    // 800 g chicken = 180 g protein; factor 52.5 / 180
    expect(gramsValue('Chicken breast')).toBe('233');
    expect(gramsValue('Olive oil')).toBe('6');
  });

  it('keeps the full batch when it holds less protein than one meal', async () => {
    mockParams = { recipeId: saveFreshRecipe({ Egg: 150 }) };
    await renderComposer();
    expect(gramsValue('Egg')).toBe('150');
  });

  it('splits a protein-free recipe across the meals of the day', async () => {
    mockParams = { recipeId: saveFreshRecipe({ 'Olive oil': 90 }) };
    await renderComposer();
    expect(gramsValue('Olive oil')).toBe('30');
  });

  it('goes to Today after saving a meal that came from a recipe', async () => {
    mockParams = { recipeId: chickenRecipeId };
    await renderComposer();
    await fireEvent.press(screen.getByTestId('save-meal'));
    expect(mockDismissTo).toHaveBeenCalledWith('/(tabs)/today');
    expect(mockBack).not.toHaveBeenCalled();
    expect(loadDay(handle.db, MONDAY)).toHaveLength(1);
  });
});
