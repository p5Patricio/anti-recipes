import '../src/polyfills/crypto';
import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CloudProvider } from '../src/cloud/context';
import { createSettingsLocaleStorage, syncSeedNames } from '../src/db';
import { DatabaseProvider, notifyDbChange, useDb } from '../src/db/context';
import {
  configureLocaleStorage,
  i18n,
  initLocaleFromStorage,
} from '../src/i18n';
import { colors } from '../src/theme/colors';

function LocaleBootstrap() {
  const db = useDb();
  useEffect(() => {
    const storage = createSettingsLocaleStorage(db);
    configureLocaleStorage(storage);
    void initLocaleFromStorage(storage).then((effective) => {
      const renamed = syncSeedNames(db, effective);
      if (renamed > 0) {
        notifyDbChange();
      }
    });
  }, [db]);
  return null;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <I18nextProvider i18n={i18n}>
        <DatabaseProvider>
          <CloudProvider>
            <LocaleBootstrap />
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
          </CloudProvider>
        </DatabaseProvider>
      </I18nextProvider>
    </SafeAreaProvider>
  );
}
