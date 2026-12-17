import React from 'react';
import { describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import { i18n, setLocaleOverride } from '../src/i18n';
import { colors } from '../src/theme/colors';
import TabsLayout, { TAB_ICONS, TAB_ORDER } from '../app/(tabs)/_layout';

const mockCapturedScreens: Array<{
  name: string;
  title?: string;
  activeTint?: string;
  inactiveTint?: string;
}> = [];
let mockLastScreenOptions: {
  tabBarActiveTintColor?: string;
  tabBarInactiveTintColor?: string;
} = {};

jest.mock('@expo/vector-icons', () => {
  const ReactMod = require('react');
  const { Text: RNText } = require('react-native');
  return {
    MaterialCommunityIcons: ({
      name,
      color,
    }: {
      name: string;
      size: number;
      color: string;
    }) =>
      ReactMod.createElement(
        RNText,
        { testID: `icon-${name}`, accessibilityHint: color },
        name,
      ),
  };
});

jest.mock('expo-router', () => {
  const ReactMod = require('react');
  const { View: RNView, Text: RNText } = require('react-native');

  function MockTabs({
    children,
    screenOptions,
  }: {
    children: React.ReactNode;
    screenOptions?: {
      tabBarActiveTintColor?: string;
      tabBarInactiveTintColor?: string;
    };
  }) {
    mockCapturedScreens.length = 0;
    mockLastScreenOptions = screenOptions ?? {};
    return ReactMod.createElement(RNView, { testID: 'tabs-navigator' }, children);
  }

  function MockScreen({
    name,
    options,
  }: {
    name: string;
    options?: {
      title?: string;
      tabBarLabel?: string;
      tabBarIcon?: (args: {
        focused: boolean;
        color: string;
        size: number;
      }) => React.ReactElement;
    };
  }) {
    const label = options?.title ?? options?.tabBarLabel ?? name;
    const activeTint = mockLastScreenOptions.tabBarActiveTintColor ?? '';
    const inactiveTint = mockLastScreenOptions.tabBarInactiveTintColor ?? '';
    const iconElement = options?.tabBarIcon?.({
      focused: true,
      color: activeTint,
      size: 24,
    });
    mockCapturedScreens.push({
      name,
      title: label,
      activeTint,
      inactiveTint,
    });
    return ReactMod.createElement(
      RNView,
      { testID: `tab-${name}` },
      ReactMod.createElement(RNText, null, label),
      iconElement ?? null,
    );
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
  it('defines tabs in order with MaterialCommunityIcons and theme colors', async () => {
    await setLocaleOverride('en');
    const { getAllByTestId, getByTestId } = await render(
      <I18nextProvider i18n={i18n}>
        <TabsLayout />
      </I18nextProvider>,
    );

    expect(TAB_ORDER).toEqual(['recipes', 'today', 'pantry', 'plan', 'settings']);
    expect(TAB_ICONS).toEqual({
      recipes: 'book-open-variant',
      today: 'calendar-today',
      pantry: 'fridge-outline',
      plan: 'clipboard-list-outline',
      settings: 'cog-outline',
    });
    expect(mockCapturedScreens.map((s) => s.name)).toEqual([
      'recipes',
      'today',
      'pantry',
      'plan',
      'settings',
    ]);
    expect(mockCapturedScreens.map((s) => s.title)).toEqual([
      'Recipes',
      'Today',
      'Pantry',
      'Plan',
      'Settings',
    ]);
    expect(
      mockCapturedScreens.every(
        (s) => s.activeTint === colors.cream && s.inactiveTint === colors.creamMuted,
      ),
    ).toBe(true);
    expect(getByTestId('icon-book-open-variant').props.accessibilityHint).toBe(
      colors.cream,
    );
    expect(getByTestId('icon-calendar-today').props.accessibilityHint).toBe(
      colors.cream,
    );
    expect(getByTestId('icon-fridge-outline').props.accessibilityHint).toBe(
      colors.cream,
    );
    expect(
      getByTestId('icon-clipboard-list-outline').props.accessibilityHint,
    ).toBe(colors.cream);
    expect(getByTestId('icon-cog-outline').props.accessibilityHint).toBe(
      colors.cream,
    );
    expect(getAllByTestId(/^tab-/)).toHaveLength(5);
  });

  it('renders Spanish tab labels when locale is es', async () => {
    await setLocaleOverride('es');
    await render(
      <I18nextProvider i18n={i18n}>
        <TabsLayout />
      </I18nextProvider>,
    );

    expect(mockCapturedScreens.map((s) => s.title)).toEqual([
      'Recetas',
      'Hoy',
      'Despensa',
      'Plan',
      'Ajustes',
    ]);
  });
});
