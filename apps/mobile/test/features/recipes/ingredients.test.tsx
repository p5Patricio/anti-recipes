import React from 'react';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import { i18n, setLocaleOverride } from '../../../src/i18n';
import { createTestDb, type TestDbHandle } from '../../db/helpers';
import {
  listIngredients,
  saveIngredient,
  saveRecipe,
  seedDatabase,
} from '../../../src/db';
import { DatabaseProvider, notifyDbChange } from '../../../src/db/context';
import IngredientsScreen from '../../../app/ingredients/index';
import IngredientEditScreen from '../../../app/ingredients/edit';

const mockPush = jest.fn();
const mockBack = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack }),
  useLocalSearchParams: () => mockParams,
  Stack: { Screen: () => null },
}));

describe('Ingredient library and form', () => {
  let handle: TestDbHandle;

  beforeEach(async () => {
    handle = createTestDb();
    seedDatabase(handle.db);
    await setLocaleOverride('en');
    mockPush.mockReset();
    mockBack.mockReset();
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

  function byName(name: string) {
    return listIngredients(handle.db).find((i) => i.name === name);
  }

  async function fillMacros(
    vals: {
      kcal?: string;
      protein?: string;
      fat?: string;
      carbs?: string;
      fiber?: string;
    } = {},
  ) {
    await fireEvent.changeText(
      screen.getByTestId('ingredient-kcal'),
      vals.kcal ?? '144',
    );
    await fireEvent.changeText(
      screen.getByTestId('ingredient-protein'),
      vals.protein ?? '15',
    );
    await fireEvent.changeText(
      screen.getByTestId('ingredient-fat'),
      vals.fat ?? '9',
    );
    await fireEvent.changeText(
      screen.getByTestId('ingredient-carbs'),
      vals.carbs ?? '3',
    );
    await fireEvent.changeText(
      screen.getByTestId('ingredient-fiber'),
      vals.fiber ?? '2',
    );
  }

  it('lists seeded ingredients', async () => {
    await render(wrap(<IngredientsScreen />));
    expect(screen.getByText('Chicken breast')).toBeTruthy();
  });

  it('validates required fields and does not save', async () => {
    await render(wrap(<IngredientEditScreen />));
    await fireEvent.press(screen.getByTestId('save-ingredient'));

    expect(screen.getByText('Enter a name')).toBeTruthy();
    expect(screen.getAllByText('Enter a number')).toHaveLength(5);
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('rejects a duplicate name case-insensitively', async () => {
    await render(wrap(<IngredientEditScreen />));
    await fireEvent.changeText(
      screen.getByTestId('ingredient-name'),
      'chicken BREAST',
    );
    await fillMacros();
    await fireEvent.press(screen.getByTestId('save-ingredient'));

    expect(
      screen.getByText('An ingredient with this name already exists'),
    ).toBeTruthy();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('creates an ingredient and persists serving and vegetable flag', async () => {
    await render(wrap(<IngredientEditScreen />));
    await fireEvent.changeText(screen.getByTestId('ingredient-name'), 'Firm tofu');
    await fillMacros();
    await fireEvent.changeText(screen.getByTestId('ingredient-serving'), '100');
    await fireEvent(
      screen.getByTestId('ingredient-is-vegetable'),
      'valueChange',
      true,
    );
    await fireEvent.press(screen.getByTestId('save-ingredient'));

    const tofu = byName('Firm tofu');
    expect(tofu).toBeDefined();
    expect(tofu!.kcal100).toBe(144);
    expect(tofu!.fiber100).toBe(2);
    expect(tofu!.servingG).toBe(100);
    expect(tofu!.isVegetable).toBe(true);
    expect(tofu!.isFruit).toBe(false);
    expect(mockBack).toHaveBeenCalled();
  });

  it('warns about inconsistent calories but still allows saving', async () => {
    await render(wrap(<IngredientEditScreen />));
    await fireEvent.changeText(
      screen.getByTestId('ingredient-name'),
      'Mystery bar',
    );
    await fillMacros({ kcal: '500', protein: '10', fat: '5', carbs: '20' });
    expect(screen.getByTestId('energy-warning')).toBeTruthy();

    await fillMacros({ kcal: '165', protein: '10', fat: '5', carbs: '20' });
    expect(screen.queryByTestId('energy-warning')).toBeNull();

    await fillMacros({ kcal: '500', protein: '10', fat: '5', carbs: '20' });
    await fireEvent.press(screen.getByTestId('save-ingredient'));
    expect(byName('Mystery bar')?.kcal100).toBe(500);
  });

  it('does not reset ingredient fields when database emits a change during editing', async () => {
    const rice = byName('White rice')!;
    mockParams = { id: rice.id };

    await render(wrap(<IngredientEditScreen />));
    await fireEvent.changeText(
      screen.getByTestId('ingredient-name'),
      'Jasmine rice',
    );

    saveIngredient(handle.db, {
      ...rice,
      name: 'Other rice',
    });
    await act(async () => {
      notifyDbChange();
    });

    expect(screen.getByTestId('ingredient-name').props.value).toBe('Jasmine rice');
  });

  it('soft-deletes an unused ingredient and blocks deleting one in use', async () => {
    const oil = byName('Olive oil')!;
    mockParams = { id: oil.id };

    const { unmount } = await render(wrap(<IngredientEditScreen />));
    await fireEvent.press(screen.getByTestId('delete-ingredient'));
    await fireEvent.press(screen.getByTestId('confirm-delete'));
    expect(byName('Olive oil')).toBeUndefined();
    await unmount();

    const chicken = byName('Chicken breast')!;
    saveRecipe(handle.db, {
      name: 'Plain chicken',
      kind: 'proteinBase',
      ingredients: [{ ingredientId: chicken.id, rawG: 300 }],
    });
    mockParams = { id: chicken.id };

    await render(wrap(<IngredientEditScreen />));
    await fireEvent.press(screen.getByTestId('delete-ingredient'));
    await fireEvent.press(screen.getByTestId('confirm-delete'));
    expect(screen.getByText(/cannot be deleted/)).toBeTruthy();
    expect(byName('Chicken breast')).toBeDefined();
  });
});
