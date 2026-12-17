import '../src/polyfills/crypto';
import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DatabaseProvider } from '../src/db/context';
import { i18n } from '../src/i18n';
import { colors } from '../src/theme/colors';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <I18nextProvider i18n={i18n}>
        <DatabaseProvider>
          <StatusBar style="light" />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.ink },
            }}
          >
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="ingredients/index" />
            <Stack.Screen name="ingredients/edit" />
            <Stack.Screen name="tools/index" />
            <Stack.Screen name="tools/edit" />
            <Stack.Screen name="compose" />
            <Stack.Screen name="targets" />
          </Stack>
        </DatabaseProvider>
      </I18nextProvider>
    </SafeAreaProvider>
  );
}
