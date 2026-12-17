import React from 'react';
import type { ColorValue } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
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

export type TabIconName = React.ComponentProps<
  typeof MaterialCommunityIcons
>['name'];

export const TAB_ICONS: Readonly<Record<TabName, TabIconName>> = {
  recipes: 'book-open-variant',
  today: 'calendar-today',
  pantry: 'fridge-outline',
  plan: 'clipboard-list-outline',
  settings: 'cog-outline',
};

function TabIcon({
  tab,
  color,
  size,
}: {
  readonly tab: TabName;
  readonly color: ColorValue;
  readonly size: number;
}) {
  const tint = typeof color === 'string' ? color : colors.cream;
  return <MaterialCommunityIcons name={TAB_ICONS[tab]} size={size} color={tint} />;
}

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
      <Tabs.Screen
        name="recipes"
        options={{
          title: t('shellTabRecipes'),
          tabBarIcon: ({ color, size }) => (
            <TabIcon tab="recipes" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="today"
        options={{
          title: t('shellTabToday'),
          tabBarIcon: ({ color, size }) => (
            <TabIcon tab="today" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="pantry"
        options={{
          title: t('shellTabPantry'),
          tabBarIcon: ({ color, size }) => (
            <TabIcon tab="pantry" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="plan"
        options={{
          title: t('shellTabPlan'),
          tabBarIcon: ({ color, size }) => (
            <TabIcon tab="plan" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t('shellTabSettings'),
          tabBarIcon: ({ color, size }) => (
            <TabIcon tab="settings" color={color} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
