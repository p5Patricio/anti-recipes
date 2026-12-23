import React from 'react';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import { deriveCarbs } from '@anti-recipes/shared';
import { i18n, setLocaleOverride } from '../../../src/i18n';
import {
  addTool,
  listIngredients,
  listRecipes,
  listTools,
  seedDatabase,
} from '../../../src/db';
import { DatabaseProvider } from '../../../src/db/context';
import { CloudProvider } from '../../../src/cloud/context';
import { createCloudApi, type FetchLike } from '../../../src/cloud/api';
import { createTestDb, type TestDbHandle } from '../../db/helpers';
import { RecipeEditorForm } from '../../../src/features/recipes/components/RecipeEditorForm';
import { IngredientForm } from '../../../src/features/recipes/components/IngredientForm';

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

describe('Gemini AI actions in RecipeEditorForm and IngredientForm', () => {
  let handle: TestDbHandle;

  beforeEach(async () => {
    handle = createTestDb();
    seedDatabase(handle.db, 1000);
    await setLocaleOverride('en');
  });

  afterEach(() => {
    handle.close();
  });

  function wrap(ui: React.ReactElement, fetchImpl: FetchLike) {
    const api = createCloudApi(
      { baseUrl: 'http://10.0.2.2:8787', token: 'tok' },
      { fetch: fetchImpl },
    );
    return (
      <I18nextProvider i18n={i18n}>
        <DatabaseProvider db={handle.db}>
          <CloudProvider api={api}>{ui}</CloudProvider>
        </DatabaseProvider>
      </I18nextProvider>
    );
  }

  // Review Focus 3: Backend unreachable disables both AI buttons with a clear notice
  it('disables AI buttons and shows notice when backend is unreachable', async () => {
    const unreachableFetch: FetchLike = async () => {
      throw new Error('ECONNREFUSED');
    };

    const { unmount } = await render(
      wrap(
        <RecipeEditorForm initial={null} onSaved={jest.fn()} />,
        unreachableFetch,
      ),
    );
    await waitFor(() => {
      expect(screen.getByTestId('ai-unavailable-notice')).toBeTruthy();
    });
    expect(
      screen.getByTestId('ai-generate-recipe').props.accessibilityState
        ?.disabled,
    ).toBe(true);
    await unmount();

    await render(
      wrap(
        <IngredientForm initial={null} onSaved={jest.fn()} />,
        unreachableFetch,
      ),
    );
    await waitFor(() => {
      expect(screen.getByTestId('ai-unavailable-notice')).toBeTruthy();
    });
    expect(
      screen.getByTestId('ai-fill-macros').props.accessibilityState?.disabled,
    ).toBe(true);
  });

  it('fills macros in IngredientForm unsaved and shows errors on 502 / 503', async () => {
    let mode: 'ok' | '502' | '503' = 'ok';
    const fakeFetch: FetchLike = async (url) => {
      if (url.endsWith('/health')) {
        return jsonResponse(200, { ok: true, version: '0.1.0' });
      }
      if (mode === '502') {
        return jsonResponse(502, { error: 'badModelOutput' });
      }
      if (mode === '503') {
        return jsonResponse(503, { error: 'aiNotConfigured' });
      }
      return jsonResponse(200, {
        kcal: 350,
        protein: 24,
        fat: 2,
        fiber: 10,
      });
    };

    const onSaved = jest.fn();
    await render(
      wrap(<IngredientForm initial={null} onSaved={onSaved} />, fakeFetch),
    );

    await fireEvent.changeText(
      screen.getByTestId('ingredient-name'),
      'Red lentils',
    );
    await waitFor(() => {
      expect(
        screen.getByTestId('ai-fill-macros').props.accessibilityState?.disabled,
      ).toBe(false);
    });

    await fireEvent.press(screen.getByTestId('ai-fill-macros'));
    await waitFor(() => {
      expect(screen.getByTestId('ingredient-kcal').props.value).toBe('350');
    });
    expect(screen.getByTestId('ingredient-protein').props.value).toBe('24');
    expect(screen.getByTestId('ingredient-fat').props.value).toBe('2');
    expect(screen.getByTestId('ingredient-fiber').props.value).toBe('10');
    const expectedCarbs = String(deriveCarbs(350, 24, 2));
    expect(screen.getByTestId('ingredient-carbs').props.value).toBe(
      expectedCarbs,
    );
    // Must remain unsaved until the user confirms
    expect(onSaved).not.toHaveBeenCalled();
    expect(
      listIngredients(handle.db).some((i) => i.name === 'Red lentils'),
    ).toBe(false);

    // 502 error shows aiBadOutput
    mode = '502';
    await fireEvent.press(screen.getByTestId('ai-fill-macros'));
    await waitFor(() => {
      expect(screen.getByTestId('ingredient-error-banner')).toBeTruthy();
      expect(
        screen.getByText(/invalid nutrition or recipe data/i),
      ).toBeTruthy();
    });

    // 503 error shows aiNotConfigured
    mode = '503';
    await fireEvent.press(screen.getByTestId('ai-fill-macros'));
    await waitFor(() => {
      expect(screen.getByText(/GEMINI_API_KEY/i)).toBeTruthy();
    });
  });

  it('generates recipe draft in RecipeEditorForm unsaved and handles 502 / 503', async () => {
    const chicken = listIngredients(handle.db).find(
      (i) => i.name === 'Chicken breast',
    )!;
    const rice = listIngredients(handle.db).find(
      (i) => i.name === 'White rice',
    )!;

    let mode: 'ok' | '502' | '503' = 'ok';
    const fakeFetch: FetchLike = async (url) => {
      if (url.endsWith('/health')) {
        return jsonResponse(200, { ok: true, version: '0.1.0' });
      }
      if (mode === '502') {
        return jsonResponse(502, { error: 'badModelOutput' });
      }
      if (mode === '503') {
        return jsonResponse(503, { error: 'aiNotConfigured' });
      }
      return jsonResponse(200, {
        name: 'Roast Chicken & Rice',
        kind: 'complete',
        servings: 4,
        ingredients: [
          { ingredientId: chicken.id, rawGrams: 600 },
          { ingredientId: rice.id, rawGrams: 300 },
        ],
        expectedYieldFactor: 1.4,
        steps: [
          { technique: 'Season chicken and roast', tempC: 200, minutes: 30 },
          { technique: 'Cook white rice', tempC: null, minutes: null },
        ],
        toolNames: ['Oven', 'Rice cooker'],
      });
    };

    const onSaved = jest.fn();
    await render(
      wrap(<RecipeEditorForm initial={null} onSaved={onSaved} />, fakeFetch),
    );

    await waitFor(() => {
      expect(
        screen.getByTestId('ai-generate-recipe').props.accessibilityState
          ?.disabled,
      ).toBe(false);
    });

    // Open picker, select Chicken & Rice, confirm generate
    await fireEvent.press(screen.getByTestId('ai-generate-recipe'));
    await waitFor(() => {
      expect(screen.getByTestId(`ai-pick-${chicken.id}`)).toBeTruthy();
    });
    await fireEvent.press(screen.getByTestId(`ai-pick-${chicken.id}`));
    await fireEvent.press(screen.getByTestId(`ai-pick-${rice.id}`));
    await fireEvent.press(screen.getByTestId('ai-confirm-generate'));

    await waitFor(() => {
      expect(screen.getByTestId('recipe-name').props.value).toBe(
        'Roast Chicken & Rice',
      );
    });
    expect(
      screen.getByTestId(`line-grams-${chicken.id}`).props.value,
    ).toBe('600');
    expect(screen.getByTestId(`line-grams-${rice.id}`).props.value).toBe('300');
    expect(screen.getByTestId('recipe-yield').props.value).toBe('1.4');
    expect(screen.getByTestId('step-technique-0').props.value).toBe(
      'Season chicken and roast',
    );
    expect(screen.getByTestId('step-temp-0').props.value).toBe('200');
    expect(screen.getByTestId('step-minutes-0').props.value).toBe('30');
    expect(screen.getByTestId('step-temp-1').props.value).toBe('');
    expect(screen.getByTestId('step-minutes-1').props.value).toBe('');
    // Unsaved until user taps save
    expect(onSaved).not.toHaveBeenCalled();
    expect(listRecipes(handle.db)).toHaveLength(0);

    // 502 error
    mode = '502';
    await fireEvent.press(screen.getByTestId('ai-generate-recipe'));
    await fireEvent.press(screen.getByTestId(`ai-pick-${chicken.id}`));
    await fireEvent.press(screen.getByTestId('ai-confirm-generate'));
    await waitFor(() => {
      expect(screen.getByTestId('recipe-error-banner')).toBeTruthy();
      expect(
        screen.getByText(/invalid nutrition or recipe data/i),
      ).toBeTruthy();
    });

    // 503 error
    mode = '503';
    await fireEvent.press(screen.getByTestId('ai-generate-recipe'));
    await fireEvent.press(screen.getByTestId(`ai-pick-${chicken.id}`));
    await fireEvent.press(screen.getByTestId('ai-confirm-generate'));
    await waitFor(() => {
      expect(screen.getByText(/GEMINI_API_KEY/i)).toBeTruthy();
    });
  });

  it('reuses an existing tool for a near-duplicate AI tool name', async () => {
    const chicken = listIngredients(handle.db).find(
      (i) => i.name === 'Chicken breast',
    )!;
    const knifeId =
      listTools(handle.db).find((tool) => tool.name === 'Chef knife')?.id ??
      addTool(handle.db, 'Chef knife');
    const bodies: { toolNames?: string[] }[] = [];
    const fakeFetch: FetchLike = async (url, init) => {
      if (url.endsWith('/health')) {
        return jsonResponse(200, { ok: true, version: '0.1.0' });
      }
      bodies.push(JSON.parse(String(init?.body)));
      return jsonResponse(200, {
        name: 'Sliced chicken',
        kind: 'proteinBase',
        servings: 2,
        ingredients: [{ ingredientId: chicken.id, rawGrams: 300 }],
        expectedYieldFactor: 0.75,
        steps: [{ technique: 'Slice', tempC: null, minutes: null }],
        toolNames: ["Chef's knife", 'Immersion circulator'],
      });
    };

    await render(
      wrap(
        <RecipeEditorForm initial={null} onSaved={jest.fn()} />,
        fakeFetch,
      ),
    );
    await waitFor(() => {
      expect(
        screen.getByTestId('ai-generate-recipe').props.accessibilityState
          ?.disabled,
      ).toBe(false);
    });
    await fireEvent.press(screen.getByTestId('ai-generate-recipe'));
    await fireEvent.press(screen.getByTestId(`ai-pick-${chicken.id}`));
    await fireEvent.press(screen.getByTestId('ai-confirm-generate'));

    await waitFor(() => {
      expect(screen.getByText('Immersion circulator')).toBeTruthy();
    });
    expect(
      screen.getByTestId(`tool-chip-${knifeId}`).props.accessibilityState
        ?.selected,
    ).toBe(true);
    expect(screen.queryByText("Chef's knife")).toBeNull();
    expect(bodies[0].toolNames).toContain('Chef knife');
  });

  it.each([
    ['other', 'protein'],
    ['carb', 'carb'],
  ])(
    'applies the AI category only while it is %s',
    async (startCategory, expected) => {
      const fakeFetch: FetchLike = async (url) =>
        url.endsWith('/health')
          ? jsonResponse(200, { ok: true, version: '0.1.0' })
          : jsonResponse(200, {
              kcal: 350,
              protein: 24,
              fat: 2,
              fiber: 10,
              category: 'protein',
            });
      await render(
        wrap(<IngredientForm initial={null} onSaved={jest.fn()} />, fakeFetch),
      );
      await fireEvent.press(
        screen.getByTestId(`category-option-${startCategory}`),
      );
      await fireEvent.changeText(
        screen.getByTestId('ingredient-name'),
        'Red lentils',
      );
      await waitFor(() => {
        expect(
          screen.getByTestId('ai-fill-macros').props.accessibilityState
            ?.disabled,
        ).toBe(false);
      });
      await fireEvent.press(screen.getByTestId('ai-fill-macros'));
      await waitFor(() => {
        expect(screen.getByTestId('ingredient-kcal').props.value).toBe('350');
      });
      expect(
        screen.getByTestId(`category-option-${expected}`).props
          .accessibilityState?.selected,
      ).toBe(true);
    },
  );
});
