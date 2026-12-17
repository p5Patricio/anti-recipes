import React from 'react';
import { StyleSheet, Text, type ColorValue } from 'react-native';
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

const TAB_GLYPHS: Record<TabName, string> = {
  recipes: 'R',
  today: 'T',
  pantry: 'P',
  plan: 'B',
  settings: 'S',
};

function TabBadge({ tab, color }: { readonly tab: TabName; readonly color: ColorValue }) {
  return (
    <Text style={[styles.badge, { color, borderColor: color }]}>
      {TAB_GLYPHS[tab]}
    </Text>
  );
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
          tabBarIcon: ({ color }) => <TabBadge tab="recipes" color={color} />,
        }}
      />
      <Tabs.Screen
        name="today"
        options={{
          title: t('shellTabToday'),
          tabBarIcon: ({ color }) => <TabBadge tab="today" color={color} />,
        }}
      />
      <Tabs.Screen
        name="pantry"
        options={{
          title: t('shellTabPantry'),
          tabBarIcon: ({ color }) => <TabBadge tab="pantry" color={color} />,
        }}
      />
      <Tabs.Screen
        name="plan"
        options={{
          title: t('shellTabPlan'),
          tabBarIcon: ({ color }) => <TabBadge tab="plan" color={color} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t('shellTabSettings'),
          tabBarIcon: ({ color }) => <TabBadge tab="settings" color={color} />,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  badge: {
    width: 22,
    height: 22,
    lineHeight: 20,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    borderWidth: 1.5,
    borderRadius: 6,
  },
});
