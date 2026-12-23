import React from 'react';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import { i18n, setLocaleOverride } from '../../../src/i18n';
import { createTestDb, type TestDbHandle } from '../../db/helpers';
import {
  createBatch,
  getRecipeDetail,
  listIngredients,
  loadStock,
  pendingOutbox,
  saveRecipe,
  seedDatabase,
  upsertMeal,
} from '../../../src/db';
import { DatabaseProvider, notifyDbChange } from '../../../src/db/context';
import PantryScreen from '../../../app/(tabs)/pantry/index';
import LogBatchScreen from '../../../app/(tabs)/pantry/log';
import BatchItemDetailScreen from '../../../app/(tabs)/pantry/[id]';

const MONDAY = '2026-10-05';
const mockPush = jest.fn();
const mockBack = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack }),
  useLocalSearchParams: () => mockParams,
  Stack: { Screen: () => null },
}));

describe('Pantry, log batch and batch item detail', () => {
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
        <DatabaseProvider db={handle.db} today={MONDAY}>
          {ui}
        </DatabaseProvider>
      </I18nextProvider>
    );
  }

  function seedRecipeFixture(
    name: string,
    opts: { yieldFactor?: number; rawG?: number; ingredientName?: string } = {},
  ) {
    const ing = listIngredients(handle.db).find(
      (i) => i.name === (opts.ingredientName ?? 'Chicken breast'),
    )!;
    return saveRecipe(handle.db, {
      name,
      kind: 'proteinBase',
      expectedYieldFactor: opts.yieldFactor ?? 0.75,
      ingredients: [{ ingredientId: ing.id, rawG: opts.rawG ?? 400 }],
    });
  }

  function seedBatchFixture(recipeId: string, rawG = 400, cookedG = 300) {
    createBatch(handle.db, {
      cookedOn: '2026-10-01',
      coversFrom: '2026-10-01',
      coversTo: '2026-10-04',
      items: [{ recipeId, rawTotalG: rawG, cookedTotalG: cookedG }],
    });
    return loadStock(handle.db)[0].batchItemId;
  }

  it('keeps header actions on their own row so the title is not squeezed', async () => {
    await setLocaleOverride('es');
    await render(wrap(<PantryScreen />));

    const actions = within(screen.getByTestId('pantry-actions'));
    expect(actions.getByTestId('compose-meal')).toBeTruthy();
    expect(actions.getByTestId('log-batch')).toBeTruthy();
    expect(actions.queryByText('Despensa')).toBeNull();
    expect(screen.getByText('Despensa')).toBeTruthy();
  });

  it('empty pantry invites logging the first batch', async () => {
    await render(wrap(<PantryScreen />));
    expect(screen.getByText('Your pantry is empty')).toBeTruthy();
    expect(screen.getByTestId('log-batch')).toBeTruthy();
    expect(screen.getByText('Log batch cooked')).toBeTruthy();
  });

  it('logging a batch adds it to pantry with full stock and writes to outbox', async () => {
    const recipeId = seedRecipeFixture('Grilled chicken');

    const { unmount } = await render(wrap(<LogBatchScreen />));
    await fireEvent.press(screen.getByTestId('add-batch-item'));
    await fireEvent.press(screen.getByTestId(`pick-recipe-${recipeId}`));
    expect(screen.getByTestId('batch-raw-0').props.value).toBe('400');

    await fireEvent.changeText(screen.getByTestId('batch-cooked-0'), '300');
    expect(screen.getByText('Yield 0.75 (recipe expects 0.75)')).toBeTruthy();
    expect(screen.queryByTestId('yield-note-0')).toBeNull();

    // Editing a field must not reset when DB notifies a change
    await act(async () => {
      notifyDbChange();
    });
    expect(screen.getByTestId('batch-cooked-0').props.value).toBe('300');

    await fireEvent.press(screen.getByTestId('save-batch'));
    expect(mockBack).toHaveBeenCalled();
    await unmount();

    await render(wrap(<PantryScreen />));
    expect(screen.getByText('Grilled chicken')).toBeTruthy();
    expect(screen.getByText('300 g left of 300 g')).toBeTruthy();
    expect(screen.queryByText('Low')).toBeNull();
    expect(screen.getByText('160 kcal · P 30 · F 3 · C 0 · Fiber 0')).toBeTruthy();

    const outboxBatch = pendingOutbox(handle.db, 500).find(
      (b) => b.entity === 'batchItems',
    );
    expect(outboxBatch?.rows).toHaveLength(1);
  });

  it('rejects empty batch and missing cooked weight', async () => {
    const recipeId = seedRecipeFixture('Grilled chicken');
    await render(wrap(<LogBatchScreen />));

    await fireEvent.press(screen.getByTestId('save-batch'));
    expect(screen.getByTestId('items-error')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('add-batch-item'));
    await fireEvent.press(screen.getByTestId(`pick-recipe-${recipeId}`));
    await fireEvent.press(screen.getByTestId('save-batch'));
    expect(screen.getByText('Enter a number')).toBeTruthy();
    expect(loadStock(handle.db)).toHaveLength(0);
  });

  it('offers to update recipe yield when measured yield deviates >10%', async () => {
    const recipeId = seedRecipeFixture('Grilled chicken', { yieldFactor: 0.75 });
    await render(wrap(<LogBatchScreen />));

    await fireEvent.press(screen.getByTestId('add-batch-item'));
    await fireEvent.press(screen.getByTestId(`pick-recipe-${recipeId}`));
    await fireEvent.changeText(screen.getByTestId('batch-cooked-0'), '310');
    expect(screen.queryByTestId('yield-note-0')).toBeNull();
    expect(screen.queryByTestId('update-yield-0')).toBeNull();

    await fireEvent.changeText(screen.getByTestId('batch-cooked-0'), '360');
    expect(screen.getByText('Yield 0.90 (recipe expects 0.75)')).toBeTruthy();
    expect(screen.getByTestId('yield-note-0')).toBeTruthy();
    expect(screen.getByText('Update recipe yield to this value')).toBeTruthy();

    await fireEvent(screen.getByTestId('update-yield-0'), 'valueChange', true);
    await fireEvent.press(screen.getByTestId('save-batch'));

    const updated = getRecipeDetail(handle.db, recipeId)!.recipe;
    expect(updated.expectedYieldFactor).toBeCloseTo(0.9, 6);
  });

  it('flags low and empty stock on pantry cards', async () => {
    const recipeId = seedRecipeFixture('Grilled chicken');
    const full = seedBatchFixture(recipeId);
    const low = seedBatchFixture(recipeId);
    const empty = seedBatchFixture(recipeId);
    upsertMeal(handle.db, {
      date: MONDAY,
      slot: 1,
      dayType: 'training',
      components: [{ batchItemId: low, grams: 270 }],
    });
    upsertMeal(handle.db, {
      date: MONDAY,
      slot: 2,
      dayType: 'training',
      components: [{ batchItemId: empty, grams: 300 }],
    });

    await render(wrap(<PantryScreen />));
    expect(screen.getByTestId(`stock-card-${full}`)).toBeTruthy();
    expect(screen.getByTestId(`stock-card-${low}`)).toBeTruthy();
    expect(screen.getByTestId(`stock-card-${empty}`)).toBeTruthy();
    expect(screen.getByText('30 g left of 300 g')).toBeTruthy();
    expect(screen.getByText('0 g left of 300 g')).toBeTruthy();
    expect(screen.getByText('Low')).toBeTruthy();
    expect(screen.getByText('Empty')).toBeTruthy();
  });

  it('detail shows macros, typical 150 g portion, history, and blocks delete when consumed', async () => {
    const recipeId = seedRecipeFixture('Grilled chicken');
    const itemId = seedBatchFixture(recipeId);
    upsertMeal(handle.db, {
      date: '2026-10-03',
      slot: 2,
      dayType: 'rest',
      components: [{ batchItemId: itemId, grams: 120 }],
    });
    mockParams = { id: itemId };

    await render(wrap(<BatchItemDetailScreen />));
    expect(screen.getByTestId('detail-remaining')).toHaveTextContent(
      '180 g left of 300 g',
    );
    expect(screen.getByText('160 kcal · P 30 · F 3 · C 0 · Fiber 0')).toBeTruthy();
    expect(screen.getByText('Per typical 150 g portion')).toBeTruthy();
    expect(screen.getByText('240 kcal · P 45 · F 5 · C 0 · Fiber 0')).toBeTruthy();
    expect(screen.getByText('Sat, Oct 3 · Meal 2')).toBeTruthy();
    expect(screen.getByText('120 g')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('delete-batch-item'));
    await fireEvent.press(screen.getByTestId('confirm-delete'));
    expect(
      screen.getByText(
        'This batch item was used in a meal, so it cannot be deleted.',
      ),
    ).toBeTruthy();
    expect(loadStock(handle.db)).toHaveLength(1);
  });

  it('soft-deletes an unused batch item from detail', async () => {
    const recipeId = seedRecipeFixture('Grilled chicken');
    const itemId = seedBatchFixture(recipeId);
    mockParams = { id: itemId };

    await render(wrap(<BatchItemDetailScreen />));
    expect(screen.getByText('Not used in any meal yet.')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('delete-batch-item'));
    expect(screen.getByText('Delete "Grilled chicken"?')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('confirm-delete'));

    expect(loadStock(handle.db)).toHaveLength(0);
    expect(mockBack).toHaveBeenCalled();
  });

  it('pantry compose button opens composer on first free slot', async () => {
    const recipeId = seedRecipeFixture('Grilled chicken');
    const itemId = seedBatchFixture(recipeId);
    upsertMeal(handle.db, {
      date: MONDAY,
      slot: 1,
      dayType: 'training',
      components: [{ batchItemId: itemId, grams: 50 }],
    });

    await render(wrap(<PantryScreen />));
    await fireEvent.press(screen.getByTestId('compose-meal'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/compose',
      params: { date: MONDAY, slot: '2' },
    });
  });
});
