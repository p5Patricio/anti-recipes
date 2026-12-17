import React from 'react';
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import { i18n, setLocaleOverride } from '../src/i18n';
import TabsLayout, { TAB_ORDER } from '../app/(tabs)/_layout';

const capturedScreens: Array<{ name: string; title?: string }> = [];

jest.mock('expo-router', () => {
  const ReactMod = require('react');
  const { View: RNView, Text: RNText } = require('react-native');

  function MockTabs({ children }: { children: React.ReactNode }) {
    capturedScreens.length = 0;
    return ReactMod.createElement(RNView, { testID: 'tabs-navigator' }, children);
  }

  function MockScreen({
    name,
    options,
  }: {
    name: string;
    options?: { title?: string; tabBarLabel?: string };
  }) {
    const label = options?.title ?? options?.tabBarLabel ?? name;
    capturedScreens.push({ name, title: label });
    return ReactMod.createElement(RNText, { testID: `tab-${name}` }, label);
  }

  MockTabs.Screen = MockScreen;

  return {
    Tabs: MockTabs,
    Redirect: () => null,
    Stack: Object.assign(
      ({ children }: { children: React.ReactNode }) =>
        ReactMod.createElement(RNView, null, children),
      { Screen: () => null },
    ),
  };
});

describe('Tabs layout', () => {
  it('defines tabs in order: recipes, today, pantry, plan, settings', async () => {
    await setLocaleOverride('en');
    const { getAllByTestId } = await render(
      <I18nextProvider i18n={i18n}>
        <TabsLayout />
      </I18nextProvider>,
    );

    expect(TAB_ORDER).toEqual(['recipes', 'today', 'pantry', 'plan', 'settings']);
    expect(capturedScreens.map((s) => s.name)).toEqual([
      'recipes',
      'today',
      'pantry',
      'plan',
      'settings',
    ]);
    expect(capturedScreens.map((s) => s.title)).toEqual([
      'Recipes',
      'Today',
      'Pantry',
      'Plan',
      'Settings',
    ]);
    expect(getAllByTestId(/^tab-/)).toHaveLength(5);
  });

  it('renders Spanish tab labels when locale is es', async () => {
    await setLocaleOverride('es');
    await render(
      <I18nextProvider i18n={i18n}>
        <TabsLayout />
      </I18nextProvider>,
    );

    expect(capturedScreens.map((s) => s.title)).toEqual([
      'Recetas',
      'Hoy',
      'Despensa',
      'Plan',
      'Ajustes',
    ]);
  });
});
