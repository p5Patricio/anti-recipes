import React from 'react';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import { i18n, setLocaleOverride } from '../../../src/i18n';
import { createTestDb, type TestDbHandle } from '../../db/helpers';
import {
  loadBodyWeightKg,
  loadPlan,
  loadSchedule,
  savePlan,
  seedDatabase,
} from '../../../src/db';
import { DatabaseProvider, notifyDbChange } from '../../../src/db/context';
import TargetsScreen from '../../../app/targets';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({}),
  Stack: { Screen: () => null },
}));

describe('Nutrition targets screen', () => {
  let handle: TestDbHandle;

  beforeEach(async () => {
    handle = createTestDb();
    seedDatabase(handle.db);
    await setLocaleOverride('en');
  });

  afterEach(() => {
    handle.close();
  });

  function renderTargets() {
    return render(
      <I18nextProvider i18n={i18n}>
        <DatabaseProvider db={handle.db}>
          <TargetsScreen />
        </DatabaseProvider>
      </I18nextProvider>,
    );
  }

  it('loads defaults without carb warnings and shows protein per meal hint', async () => {
    await renderTargets();

    expect(screen.getByTestId('field-protein').props.value).toBe('160');
    expect(screen.getByTestId('field-fat').props.value).toBe('70');
    expect(screen.queryByTestId('rest-carbs-warning')).toBeNull();
    expect(screen.queryByTestId('training-carbs-warning')).toBeNull();
    expect(screen.getByText('Protein per meal target: 53.3 g')).toBeTruthy();
  });

  it('warns when derived carbs fall outside configured range', async () => {
    await renderTargets();

    await fireEvent.changeText(screen.getByTestId('rest-carbs-min'), '270');
    expect(screen.getByTestId('rest-carbs-warning')).toBeTruthy();
    expect(
      screen.getByText(
        'Carbs are derived from calories left after protein and fat.',
      ),
    ).toBeTruthy();
  });

  it('shows g/kg hints and weekly average when weight is set', async () => {
    await renderTargets();

    await fireEvent.changeText(screen.getByTestId('field-weight'), '80');
    expect(screen.getByText('Protein: 2.00 g/kg')).toBeTruthy();
    expect(screen.getByText(/Weekly average: 2/)).toBeTruthy();
  });

  it('rejects min > max and does not save', async () => {
    await renderTargets();

    await fireEvent.changeText(screen.getByTestId('training-kcal-min'), '3000');
    await fireEvent.press(screen.getByTestId('save-targets'));

    expect(screen.getAllByText('Must be at least min').length).toBeGreaterThan(0);
    expect(loadPlan(handle.db)!.proteinGPerDay).toBe(160);
    expect(screen.queryByText('Nutrition targets saved')).toBeNull();
  });

  it('saves edited protein, weight and weekly schedule through targetsRepo', async () => {
    await renderTargets();

    await fireEvent.changeText(screen.getByTestId('field-protein'), '170');
    await fireEvent.changeText(screen.getByTestId('field-weight'), '82.5');
    await fireEvent.press(screen.getByTestId('schedule-3'));
    await fireEvent.press(screen.getByTestId('save-targets'));

    expect(screen.getByText('Nutrition targets saved')).toBeTruthy();
    expect(loadPlan(handle.db)!.proteinGPerDay).toBe(170);
    expect(loadBodyWeightKg(handle.db)).toBe(82.5);
    expect(loadSchedule(handle.db)![3]).toBe('training');
  });

  it('reset restores example defaults after confirmation and DB change does not reset local edits', async () => {
    await renderTargets();

    await fireEvent.changeText(screen.getByTestId('field-protein'), '195');
    // External DB change must not overwrite field being edited
    const current = loadPlan(handle.db)!;
    savePlan(handle.db, { ...current, proteinGPerDay: 180 });
    await act(async () => {
      notifyDbChange();
    });
    expect(screen.getByTestId('field-protein').props.value).toBe('195');

    await fireEvent.press(screen.getByTestId('reset-targets'));
    expect(screen.getByText('Reset to example defaults?')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('confirm-reset'));
    expect(screen.getByTestId('field-protein').props.value).toBe('160');
  });

  it('renders Spanish copy when locale is es', async () => {
    await setLocaleOverride('es');
    await renderTargets();

    expect(screen.getByText('Objetivos nutricionales')).toBeTruthy();
    expect(screen.getByText('Perfil')).toBeTruthy();
    expect(screen.getByText('Plan semanal')).toBeTruthy();
    expect(screen.getByText('lun')).toBeTruthy();
  });
});
