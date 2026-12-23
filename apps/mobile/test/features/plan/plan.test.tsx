import React from 'react';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import { Share, StyleSheet } from 'react-native';
import type { RecipeKind } from '@anti-recipes/shared';
import { i18n, setLocaleOverride } from '../../../src/i18n';
import { colors } from '../../../src/theme/colors';
import { createTestDb, type TestDbHandle } from '../../db/helpers';
import {
  createBatch,
  getSetting,
  listIngredients,
  loadStock,
  saveRecipe,
  seedDatabase,
  setSetting,
  softDelete,
  userProfiles,
} from '../../../src/db';
import { DatabaseProvider } from '../../../src/db/context';
import PlanScreen from '../../../app/(tabs)/plan/index';
import ShoppingListScreen from '../../../app/(tabs)/plan/shopping';
import LogBatchScreen from '../../../app/(tabs)/pantry/log';

const MONDAY = '2026-10-05';
const mockPush = jest.fn();
const mockBack = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack }),
  useLocalSearchParams: () => mockParams,
  Stack: { Screen: () => null },
}));

describe('Batch planner and shopping list', () => {
  let handle: TestDbHandle;
  let chickenId: string;

  beforeEach(async () => {
    handle = createTestDb();
    seedDatabase(handle.db);
    await setLocaleOverride('en');
    mockPush.mockReset();
    mockBack.mockReset();
    mockParams = {};

    chickenId = seedRecipeOf('Grilled chicken', 'proteinBase', 0.75, {
      'Chicken breast': 400,
    });
  });

  afterEach(() => {
    handle.close();
  });

  function wrap(ui: React.ReactElement) {
    return (
      <I18nextProvider i18n={i18n}>
        <DatabaseProvider db={handle.db} today={MONDAY}>
          {ui}
        </DatabaseProvider>
      </I18nextProvider>
    );
  }

  function ingredientIdByName(name: string): string {
    const found = listIngredients(handle.db).find((i) => i.name === name);
    if (!found) throw new Error(`Missing ingredient ${name}`);
    return found.id;
  }

  function seedRecipeOf(
    name: string,
    kind: RecipeKind,
    yieldFactor: number,
    lines: Record<string, number>,
  ): string {
    return saveRecipe(handle.db, {
      name,
      kind,
      expectedYieldFactor: yieldFactor,
      ingredients: Object.entries(lines).map(([ingName, rawG]) => ({
        ingredientId: ingredientIdByName(ingName),
        rawG,
      })),
    });
  }

  async function pickRecipe(role: string, id: string) {
    await fireEvent.press(screen.getByTestId(`pick-role-${role}`));
    await fireEvent.press(screen.getByTestId(`pick-recipe-${id}`));
  }

  it('renders Spanish copy when locale is es', async () => {
    await setLocaleOverride('es');
    await render(wrap(<PlanScreen />));

    expect(screen.getByText('Días a cubrir')).toBeTruthy();
    expect(screen.getByText('Base de proteína')).toBeTruthy();
    expect(screen.getByText('Sobras de la despensa')).toBeTruthy();
    expect(screen.getByText('Resultados')).toBeTruthy();
    expect(screen.getAllByText(/Entrenamiento/).length).toBeGreaterThan(0);
    expect(screen.queryByText('Days to cover')).toBeNull();
  });

  it('shows covered days and day types before picking any recipe', async () => {
    await render(wrap(<PlanScreen />));

    expect(screen.getByText('Days to cover')).toBeTruthy();
    expect(screen.getByText('Mon, Oct 5 · Training')).toBeTruthy();
    expect(screen.getByText('Tue, Oct 6 · Training')).toBeTruthy();
    expect(screen.getByText('Wed, Oct 7 · Rest')).toBeTruthy();
    expect(
      screen.getByTestId('plan-days-3').props.accessibilityState?.selected,
    ).toBe(true);
    expect(
      screen.getAllByText('Need 2450 kcal · P 160 g · C 295 g'),
    ).toHaveLength(2);
    expect(
      screen.getByText('Need 2275 kcal · P 160 g · C 251 g'),
    ).toBeTruthy();
    expect(screen.getByTestId('choose-recipes-hint')).toBeTruthy();
    expect(screen.queryByTestId('plan-totals')).toBeNull();
    expect(
      screen.getByTestId('start-cooking').props.accessibilityState?.disabled,
    ).toBe(true);
  });

  it('sizes protein and carb bases, vegetable side, fresh additions and leftovers', async () => {
    const rice = seedRecipeOf('Rice', 'carbBase', 2.5, { 'White rice': 200 });
    const broccoli = seedRecipeOf('Roasted broccoli', 'vegetable', 0.8, {
      Broccoli: 200,
    });
    createBatch(handle.db, {
      cookedOn: '2026-10-01',
      coversFrom: '2026-10-01',
      coversTo: '2026-10-04',
      items: [{ recipeId: chickenId, rawTotalG: 400, cookedTotalG: 300 }],
    });
    const leftoverId = loadStock(handle.db)[0].batchItemId;
    const bananaId = ingredientIdByName('Banana');

    await render(wrap(<PlanScreen />));
    await pickRecipe('proteinBase', chickenId);

    expect(
      screen.getByText('Raw 2,135 g · cooked 1,601 g (yield 0.75)'),
    ).toBeTruthy();
    expect(screen.getByText('2,135 g Chicken breast')).toBeTruthy();
    expect(screen.getByText('9 portions of 178 g cooked')).toBeTruthy();
    expect(screen.getByText('Protein 480 / 480 g')).toBeTruthy();
    expect(screen.getByText('Carbs 0 / 841 g')).toBeTruthy();
    expect(screen.getByText('Protein +0 g (+0%)')).toBeTruthy();
    expect(screen.getByText('Carbs -841 g (-100%)')).toBeTruthy();
    expect(
      StyleSheet.flatten(screen.getByTestId('residual-protein').props.style)
        .borderColor,
    ).toBe(colors.statusWithin);
    expect(
      StyleSheet.flatten(screen.getByTestId('residual-carbs').props.style)
        .borderColor,
    ).toBe(colors.statusBelow);

    // Add carb base -> both within target
    await pickRecipe('carbBase', rice);
    expect(
      screen.getByText('Raw 1,805 g · cooked 1,354 g (yield 0.75)'),
    ).toBeTruthy();
    expect(
      screen.getByText('Raw 1,055 g · cooked 2,638 g (yield 2.50)'),
    ).toBeTruthy();
    expect(screen.getByText('Protein 481 / 480 g')).toBeTruthy();
    expect(screen.getByText('Carbs 844 / 841 g')).toBeTruthy();
    expect(
      StyleSheet.flatten(screen.getByTestId('residual-carbs').props.style)
        .borderColor,
    ).toBe(colors.statusWithin);

    // Clear carb base to test vegetable side + fresh + leftover cleanly
    await fireEvent.press(screen.getByTestId('clear-role-carbBase'));
    await pickRecipe('vegetable', broccoli);
    expect(screen.getByTestId('side-grams-vegetable').props.value).toBe('150');
    await fireEvent.changeText(
      screen.getByTestId('side-grams-vegetable'),
      '100',
    );
    expect(
      screen.getByText('Raw 1,125 g · cooked 900 g (yield 0.80)'),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId('clear-role-vegetable'));

    // Fresh addition + leftover shrink the chicken batch
    await fireEvent.press(screen.getByTestId('add-fresh'));
    await fireEvent.press(screen.getByTestId(`pick-ingredient-${bananaId}`));
    expect(screen.getByText(/Raw 2,090 g/)).toBeTruthy();

    await fireEvent.press(screen.getByTestId(`leftover-${leftoverId}`));
    expect(screen.getByText(/Raw 1,690 g/)).toBeTruthy();
  });

  it('aggregates shopping list, ticks items off, shares text, and persists across remount', async () => {
    const protein = seedRecipeOf('Chicken with oil', 'proteinBase', 0.75, {
      'Chicken breast': 400,
      'Olive oil': 10,
    });
    const carb = seedRecipeOf('Rice with oil', 'carbBase', 2.5, {
      'White rice': 200,
      'Olive oil': 5,
    });
    const oilId = ingredientIdByName('Olive oil');
    const chickenIngId = ingredientIdByName('Chicken breast');

    const shareSpy = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: Share.sharedAction } as never);

    const { unmount: unmountPlan } = await render(wrap(<PlanScreen />));
    await pickRecipe('proteinBase', protein);
    await pickRecipe('carbBase', carb);

    // Verify active_plan_selection persisted with UUIDs
    const planRaw = getSetting(handle.db, 'active_plan_selection');
    expect(planRaw).toContain(`"proteinBase":"${protein}"`);
    expect(planRaw).toContain(`"carbBase":"${carb}"`);
    await unmountPlan();

    // Open shopping list
    const { unmount: unmountShop } = await render(wrap(<ShoppingListScreen />));
    expect(
      screen.getByText('Shopping list · Mon, Oct 5 - Wed, Oct 7'),
    ).toBeTruthy();
    expect(screen.getByText('1,055 g White rice')).toBeTruthy();
    expect(screen.getByText('80 g Olive oil')).toBeTruthy();
    expect(screen.getByText('1,805 g Chicken breast')).toBeTruthy();
    expect(screen.getByText('0 of 3 checked')).toBeTruthy();

    await fireEvent.press(screen.getByTestId(`shop-item-${oilId}`));
    expect(screen.getByText('1 of 3 checked')).toBeTruthy();
    expect(getSetting(handle.db, 'shopping_checked_ids')).toContain(oilId);

    await fireEvent.press(screen.getByTestId(`shop-item-${chickenIngId}`));
    expect(screen.getByText('2 of 3 checked')).toBeTruthy();

    // Simulate app restart (remount ShoppingListScreen with same DB)
    await unmountShop();
    await render(wrap(<ShoppingListScreen />));
    expect(screen.getByText('2 of 3 checked')).toBeTruthy();
    expect(
      screen.getByTestId(`shop-item-${oilId}`).props.accessibilityState?.checked,
    ).toBe(true);

    // Share shopping list text
    await fireEvent.press(screen.getByTestId('copy-shopping-list'));
    expect(shareSpy).toHaveBeenCalledTimes(1);
    const sharedMessage = (shareSpy.mock.calls[0][0] as { message: string })
      .message;
    expect(sharedMessage).toContain(
      'Shopping list · Mon, Oct 5 - Wed, Oct 7\n',
    );
    expect(sharedMessage).toContain('- [ ] 1,805 g Chicken breast');
    expect(sharedMessage).toContain('- [ ] 80 g Olive oil');
    expect(sharedMessage).toContain('Carb\n- [ ] 1,055 g White rice');

    await fireEvent.press(screen.getByTestId('uncheck-all'));
    expect(screen.getByText('0 of 3 checked')).toBeTruthy();
    shareSpy.mockRestore();
  });

  it('start cooking passes prefill params and LogBatchScreen prefills raw grams and dates', async () => {
    const { unmount } = await render(wrap(<PlanScreen />));
    await pickRecipe('proteinBase', chickenId);
    await fireEvent.press(screen.getByTestId('start-cooking'));

    expect(mockPush).toHaveBeenCalledTimes(1);
    const navCall = mockPush.mock.calls[0][0] as {
      pathname: string;
      params: Record<string, string>;
    };
    expect(navCall.pathname).toBe('/pantry/log');
    expect(navCall.params.coversFrom).toBe('2026-10-05');
    expect(navCall.params.coversTo).toBe('2026-10-07');
    await unmount();

    mockParams = navCall.params;
    await render(wrap(<LogBatchScreen />));
    expect(screen.getByText('Grilled chicken')).toBeTruthy();
    expect(screen.getByTestId('batch-raw-0').props.value).toBe('2135');
    expect(screen.getByTestId('batch-cooked-0').props.value).toBe('');
  });

  it('loads a stored past start date as today', async () => {
    setSetting(
      handle.db,
      'active_plan_selection',
      JSON.stringify({ from: '2026-10-01', dayCount: 3 }),
    );
    await render(wrap(<PlanScreen />));

    expect(screen.getByText('Mon, Oct 5 · Training')).toBeTruthy();
    expect(screen.queryByText(/Oct 1 /)).toBeNull();
  });

  it('keeps a stored future start date', async () => {
    setSetting(
      handle.db,
      'active_plan_selection',
      JSON.stringify({ from: '2026-10-12', dayCount: 3 }),
    );
    await render(wrap(<PlanScreen />));

    expect(screen.getByText('Mon, Oct 12 · Training')).toBeTruthy();
  });

  it('asks to set up targets when no nutrition plan exists', async () => {
    const profile = handle.db.select().from(userProfiles).get()!;
    softDelete(handle.db, 'userProfiles', profile.id);
    await render(wrap(<PlanScreen />));

    expect(screen.getByTestId('plan-setup-hint')).toBeTruthy();
    expect(screen.queryByTestId('shopping-list')).toBeNull();
  });
});
