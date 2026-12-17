import React from 'react';
import { Tabs } from 'expo-router';
import { useT } from '../../src/i18n';
import { colors } from '../../src/theme/colors';

export const TAB_ORDER = [
  'recipes',
  'today',
  'pantry',
  'plan',
  'settings',
] as const;

export type TabName = (typeof TAB_ORDER)[number];

export default function TabsLayout() {
  const t = useT();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.ink },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.outline,
        },
        tabBarActiveTintColor: colors.cream,
        tabBarInactiveTintColor: colors.creamMuted,
      }}
    >
      <Tabs.Screen name="recipes" options={{ title: t('shellTabRecipes') }} />
      <Tabs.Screen name="today" options={{ title: t('shellTabToday') }} />
      <Tabs.Screen name="pantry" options={{ title: t('shellTabPantry') }} />
      <Tabs.Screen name="plan" options={{ title: t('shellTabPlan') }} />
      <Tabs.Screen name="settings" options={{ title: t('shellTabSettings') }} />
    </Tabs>
  );
}
