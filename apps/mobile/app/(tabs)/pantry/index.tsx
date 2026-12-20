import React, { useMemo } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { MEAL_SLOTS } from '@anti-recipes/shared';
import { loadDay, loadStock } from '../../../src/db';
import { useDb, useDbVersion, useToday } from '../../../src/db/context';
import {
  Button,
  EmptyState,
  ScreenContainer,
  ScreenHeader,
} from '../../../src/components/ui';
import { useT } from '../../../src/i18n';
import { StockCard } from '../../../src/features/pantry/components/StockCard';
import { spacing } from '../../../src/theme/theme';

export default function PantryTabScreen() {
  const db = useDb();
  const dbVersion = useDbVersion();
  const today = useToday();
  const router = useRouter();
  const t = useT();

  const stock = useMemo(
    () => loadStock(db),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, dbVersion],
  );

  const handleComposeMeal = () => {
    const todayMeals = loadDay(db, today);
    const taken = new Set(todayMeals.map((m) => m.slot));
    const slot = MEAL_SLOTS.find((s) => !taken.has(s)) ?? 1;
    router.push({
      pathname: '/compose',
      params: { date: today, slot: String(slot) },
    } as never);
  };

  return (
    <ScreenContainer>
      <ScreenHeader
        title={t('pantryTitle')}
        right={
          <>
            <Button
              testID="compose-meal"
              label={t('mealLogComposeMeal')}
              variant="secondary"
              compact
              onPress={handleComposeMeal}
            />
            <Button
              testID="log-batch"
              label={t('pantryLogBatch')}
              variant="primary"
              compact
              onPress={() => router.push('/pantry/log' as never)}
            />
          </>
        }
      />

      {stock.length === 0 ? (
        <EmptyState
          title={t('pantryEmptyTitle')}
          body={t('pantryEmptyBody')}
        />
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          {stock.map((item) => (
            <StockCard
              key={item.batchItemId}
              item={item}
              onPress={() =>
                router.push({
                  pathname: '/pantry/[id]',
                  params: { id: item.batchItemId },
                } as never)
              }
            />
          ))}
        </ScrollView>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  list: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxl * 2,
  },
});
