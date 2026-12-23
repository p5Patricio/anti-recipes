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
  loadServings,
  loadStock,
  saveRecipe,
  seedDatabase,
  softDelete,
  upsertMeal,
  userProfiles,
} from '../../../src/db';
import { DatabaseProvider } from '../../../src/db/context';
import TodayScreen from '../../../app/(tabs)/today/index';
import { MacroSummaryCard } from '../../../src/features/today/components/MacroSummaryCard';

const MONDAY = '2026-10-05';
const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
  useLocalSearchParams: () => ({}),
  Stack: { Screen: () => null },
}));

describe('Today dashboard screen', () => {
  let handle: TestDbHandle;
  let chickenBatchId: string;

  beforeEach(async () => {
    handle = createTestDb();
    seedDatabase(handle.db);
    await setLocaleOverride('en');
    mockPush.mockReset();

    const chicken = listIngredients(handle.db).find(
      (i) => i.name === 'Chicken breast',
    )!;
    const recipeId = saveRecipe(handle.db, {
      name: 'Grilled chicken',
      kind: 'proteinBase',
      expectedYieldFactor: 0.75,
      ingredients: [{ ingredientId: chicken.id, rawG: 400 }],
    });
    createBatch(handle.db, {
      cookedOn: '2026-10-01',
      coversFrom: '2026-10-01',
      coversTo: '2026-10-05',
      items: [{ recipeId, rawTotalG: 1600, cookedTotalG: 1200 }],
    });
    chickenBatchId = loadStock(handle.db)[0].batchItemId;
  });

  afterEach(() => {
    handle.close();
  });

  function renderToday() {
    return render(
      <I18nextProvider i18n={i18n}>
        <DatabaseProvider db={handle.db} today={MONDAY}>
          <TodayScreen />
        </DatabaseProvider>
      </I18nextProvider>,
    );
  }

  it('shows the training day defaults on Monday', async () => {
    await renderToday();

    expect(screen.getByText('Mon, Oct 5')).toBeTruthy();
    expect(screen.getByTestId('day-type-badge')).toHaveTextContent(
      'Training day',
    );
    expect(screen.queryByTestId('jump-today')).toBeNull();
    expect(screen.getByText('0 / 2450 kcal')).toBeTruthy();
    expect(
      screen.getByText('Range 2400-2500 kcal · 2450 kcal left'),
    ).toBeTruthy();
    expect(screen.getByText('0 / 160 g')).toBeTruthy();
    expect(screen.getByText('Goal 3500-4250 ml')).toBeTruthy();
    expect(screen.getByText('0 / 3875 ml')).toBeTruthy();
    expect(screen.queryByTestId('carbs-info')).toBeNull();
    for (const slot of [1, 2, 3]) {
      expect(screen.getByTestId(`compose-slot-${slot}`)).toBeTruthy();
    }
    expect(screen.getByText('Goal 1-3 portions')).toBeTruthy();
    expect(screen.getByText('Goal 2-3 portions')).toBeTruthy();
    expect(screen.getByTestId('protein-distribution')).toBeTruthy();
  });

  it('renders Spanish copy when locale is es', async () => {
    await setLocaleOverride('es');
    await renderToday();

    expect(screen.getByText('Hoy')).toBeTruthy();
    expect(screen.getByText('Día de entrenamiento')).toBeTruthy();
    expect(screen.getByText('Hidratación')).toBeTruthy();
    expect(screen.getByText('Calorías y macros')).toBeTruthy();
    expect(
      screen.getByText('Rango 2400-2500 kcal · Quedan 2450 kcal'),
    ).toBeTruthy();
    expect(screen.queryByText('Today')).toBeNull();
  });

  it('reformats the date as soon as the language changes', async () => {
    await setLocaleOverride('es');
    await renderToday();
    expect(screen.getByText('lun, 5 oct')).toBeTruthy();

    await act(async () => {
      await setLocaleOverride('en');
    });

    expect(screen.getByText('Mon, Oct 5')).toBeTruthy();
    expect(screen.queryByText('lun, 5 oct')).toBeNull();
  });

  it('derives left and over amounts from the rounded values shown', async () => {
    const metric = (consumed: number, target: number) => ({
      consumed,
      target,
      remaining: target - consumed,
      fraction: consumed / target,
      status: 'below' as const,
      range: { min: target, max: target },
    });
    await render(
      <I18nextProvider i18n={i18n}>
        <MacroSummaryCard
          summary={
            {
              kcal: metric(1000.5, 2450),
              protein: metric(54.5, 70),
              fat: metric(80.5, 70),
              carbs: metric(100.5, 250),
              fiber: metric(10, 30),
              carbsOutsideConfiguredRange: false,
            } as never
          }
        />
      </I18nextProvider>,
    );

    expect(screen.getByText('55 / 70 g')).toBeTruthy();
    expect(screen.getByText('15 g left')).toBeTruthy();
    expect(screen.getByText('11 g over')).toBeTruthy();
    expect(
      screen.getByText('Range 2450-2450 kcal · 1449 kcal left'),
    ).toBeTruthy();
    expect(
      screen.getByText('Configured 250-250 g · 149 g left'),
    ).toBeTruthy();
  });

  it('day navigation changes the date and day type', async () => {
    await renderToday();

    await fireEvent.press(screen.getByTestId('prev-day'));
    expect(screen.getByText('Sun, Oct 4')).toBeTruthy();
    expect(screen.getByTestId('day-type-badge')).toHaveTextContent('Rest day');
    expect(screen.getByText('Goal 3000-3500 ml')).toBeTruthy();
    expect(screen.getByText('0 / 3250 ml')).toBeTruthy();
    expect(screen.getByTestId('jump-today')).toBeTruthy();
    expect(screen.queryByTestId('carbs-info')).toBeNull();

    await fireEvent.press(screen.getByTestId('jump-today'));
    expect(screen.getByText('Mon, Oct 5')).toBeTruthy();
    expect(screen.getByTestId('day-type-badge')).toHaveTextContent(
      'Training day',
    );
    expect(screen.queryByTestId('jump-today')).toBeNull();

    await fireEvent.press(screen.getByTestId('next-day'));
    expect(screen.getByText('Tue, Oct 6')).toBeTruthy();
    expect(screen.getByTestId('day-type-badge')).toHaveTextContent(
      'Training day',
    );
  });

  it('shows filled meal slot totals, status colors and opens composer on tap', async () => {
    upsertMeal(handle.db, {
      date: MONDAY,
      slot: 1,
      dayType: 'training',
      components: [{ batchItemId: chickenBatchId, grams: 175 }],
    });
    upsertMeal(handle.db, {
      date: MONDAY,
      slot: 2,
      dayType: 'training',
      components: [{ batchItemId: chickenBatchId, grams: 100 }],
    });
    upsertMeal(handle.db, {
      date: MONDAY,
      slot: 3,
      dayType: 'training',
      components: [{ batchItemId: chickenBatchId, grams: 200 }],
    });

    await renderToday();

    expect(screen.getByText('280 kcal · P 53 · F 6 · C 0')).toBeTruthy();
    expect(screen.getByText('Protein 53 g · on target')).toBeTruthy();
    expect(screen.getByText('Protein 30 g · below 50-55 g')).toBeTruthy();
    expect(screen.getByText('Protein 60 g · above 50-55 g')).toBeTruthy();
    expect(screen.getByText('Grilled chicken 175 g')).toBeTruthy();

    expect(
      StyleSheet.flatten(screen.getByTestId('slot-protein-1').props.style)
        .borderColor,
    ).toBe(colors.statusWithin);
    expect(
      StyleSheet.flatten(screen.getByTestId('slot-protein-2').props.style)
        .borderColor,
    ).toBe(colors.statusBelow);
    expect(
      StyleSheet.flatten(screen.getByTestId('slot-protein-3').props.style)
        .borderColor,
    ).toBe(colors.statusAbove);

    expect(screen.getByText('760 / 2450 kcal')).toBeTruthy();
    expect(
      screen.getByText('Range 2400-2500 kcal · 1690 kcal left'),
    ).toBeTruthy();
    expect(
      StyleSheet.flatten(screen.getByTestId('bar-kcal-fill').props.style)
        .backgroundColor,
    ).toBe(colors.kraft);
    expect(screen.getByText('Calories · Below')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('edit-meal-2'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/compose',
      params: { date: MONDAY, slot: '2' },
    });
  });

  it('deleting a meal asks for confirmation and returns pantry stock', async () => {
    upsertMeal(handle.db, {
      date: MONDAY,
      slot: 1,
      dayType: 'training',
      components: [{ batchItemId: chickenBatchId, grams: 100 }],
    });

    await renderToday();
    await fireEvent.press(screen.getByTestId('delete-meal-1'));
    expect(screen.getByText('Delete meal 1?')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('cancel-modal'));
    expect(loadDay(handle.db, MONDAY)).toHaveLength(1);

    await fireEvent.press(screen.getByTestId('delete-meal-1'));
    await fireEvent.press(screen.getByTestId('confirm-delete'));
    expect(loadDay(handle.db, MONDAY)).toHaveLength(0);
    expect(screen.getByTestId('compose-slot-1')).toBeTruthy();
    expect(loadStock(handle.db)[0].remainingG).toBe(1200);
  });

  it('hydration quick add, custom amount and undo update progress and color', async () => {
    await renderToday();

    expect(
      screen.getByTestId('hydration-undo').props.accessibilityState?.disabled,
    ).toBe(true);

    await fireEvent.press(screen.getByTestId('hydration-add-500'));
    expect(screen.getByText('500 / 3875 ml')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('hydration-add-250'));
    await fireEvent.press(screen.getByTestId('hydration-add-750'));
    expect(screen.getByText('1500 / 3875 ml')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('hydration-custom'));
    await fireEvent.changeText(screen.getByTestId('custom-ml-field'), '0');
    await fireEvent.press(screen.getByTestId('custom-ml-confirm'));
    expect(screen.getByText('Must be above 0')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('custom-ml-field'), '2000');
    await fireEvent.press(screen.getByTestId('custom-ml-confirm'));
    expect(screen.getByText('3500 / 3875 ml')).toBeTruthy();
    expect(screen.getByTestId('status-water')).toHaveTextContent('On target');
    expect(
      StyleSheet.flatten(screen.getByTestId('bar-water-fill').props.style)
        .backgroundColor,
    ).toBe(colors.statusWithin);

    await fireEvent.press(screen.getByTestId('hydration-undo'));
    expect(screen.getByText('1500 / 3875 ml')).toBeTruthy();
    expect(
      StyleSheet.flatten(screen.getByTestId('bar-water-fill').props.style)
        .backgroundColor,
    ).toBe(colors.kraft);

    await fireEvent.press(screen.getByTestId('hydration-undo'));
    expect(screen.getByText('750 / 3875 ml')).toBeTruthy();
  });

  it('fruit and vegetable steppers track portions against ranges', async () => {
    await renderToday();

    expect(screen.getByTestId('fruit-count')).toHaveTextContent('0');
    expect(screen.getByTestId('fruit-status')).toHaveTextContent('Below');
    expect(
      screen.getByTestId('fruit-minus').props.accessibilityState?.disabled,
    ).toBe(true);

    await fireEvent.press(screen.getByTestId('fruit-plus'));
    expect(screen.getByTestId('fruit-count')).toHaveTextContent('1');
    expect(screen.getByTestId('fruit-status')).toHaveTextContent('On target');

    await fireEvent.press(screen.getByTestId('veg-plus'));
    expect(screen.getByTestId('veg-status')).toHaveTextContent('Below');
    await fireEvent.press(screen.getByTestId('veg-plus'));
    expect(screen.getByTestId('veg-count')).toHaveTextContent('2');
    expect(screen.getByTestId('veg-status')).toHaveTextContent('On target');

    for (let i = 0; i < 3; i += 1) {
      await fireEvent.press(screen.getByTestId('fruit-plus'));
    }
    expect(screen.getByTestId('fruit-count')).toHaveTextContent('4');
    expect(screen.getByTestId('fruit-status')).toHaveTextContent('Above');

    await fireEvent.press(screen.getByTestId('fruit-minus'));
    expect(screen.getByTestId('fruit-count')).toHaveTextContent('3');
    expect(screen.getByTestId('fruit-status')).toHaveTextContent('On target');

    expect(loadServings(handle.db, MONDAY)).toEqual({ fruit: 3, veg: 2 });
  });

  it('asks to set up targets when no plan exists', async () => {
    const profile = handle.db.select().from(userProfiles).get()!;
    softDelete(handle.db, 'userProfiles', profile.id);
    await renderToday();

    expect(screen.getByTestId('setup-targets-hint')).toBeTruthy();
    expect(screen.queryByTestId('macro-summary')).toBeNull();
    expect(screen.getByTestId('prev-day')).toBeTruthy();
  });
});
