import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { scaleNutrients } from '@anti-recipes/shared';
import {
  deleteBatchItemIfUnused,
  isBatchItemConsumed,
  loadConsumption,
  loadStock,
} from '../../../src/db';
import { notifyDbChange, useDb, useDbVersion } from '../../../src/db/context';
import {
  Button,
  Card,
  ConfirmModal,
  EmptyState,
  ErrorBanner,
  ScreenContainer,
  ScreenHeader,
} from '../../../src/components/ui';
import { i18n, useT } from '../../../src/i18n';
import { formatIsoDate } from '../../../src/lib/format';
import { macroLineText } from '../../../src/features/recipes/labels';
import { colors } from '../../../src/theme/colors';
import { spacing, typography } from '../../../src/theme/theme';

const TYPICAL_PORTION_G = 150;

export default function BatchItemDetailScreen() {
  const db = useDb();
  const dbVersion = useDbVersion();
  const router = useRouter();
  const t = useT();
  const locale = i18n.language || 'en';
  const params = useLocalSearchParams<{ id?: string }>();
  const batchItemId = typeof params.id === 'string' ? params.id : '';

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const item = useMemo(
    () => loadStock(db).find((s) => s.batchItemId === batchItemId) ?? null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, batchItemId, dbVersion],
  );

  const history = useMemo(
    () => (batchItemId ? loadConsumption(db, batchItemId) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, batchItemId, dbVersion],
  );

  const handleConfirmDelete = () => {
    setConfirmDeleteOpen(false);
    if (!item) return;
    if (isBatchItemConsumed(db, item.batchItemId)) {
      setErrorBanner(t('pantryDeleteBlocked'));
      return;
    }
    const deleted = deleteBatchItemIfUnused(db, item.batchItemId);
    if (!deleted) {
      setErrorBanner(t('pantryDeleteBlocked'));
      return;
    }
    notifyDbChange();
    router.back();
  };

  return (
    <ScreenContainer>
      <ScreenHeader
        title={item?.recipeName ?? t('pantryBatchItemTitle')}
        onBack={() => router.back()}
        right={
          item ? (
            <Button
              testID="delete-batch-item"
              label={t('pantryDelete')}
              variant="danger"
              compact
              onPress={() => setConfirmDeleteOpen(true)}
            />
          ) : null
        }
      />

      {!item ? (
        <EmptyState title={t('pantryItemGone')} />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          {errorBanner ? <ErrorBanner message={errorBanner} /> : null}

          <Text style={styles.cookedDate}>
            {t('pantryCooked', { date: formatIsoDate(item.cookedOn, locale) })}
          </Text>

          <Card style={styles.card}>
            <Text testID="detail-remaining" style={typography.heading}>
              {t('pantryGramsLeft', {
                left: Math.round(Math.max(0, item.remainingG)),
                total: Math.round(item.cookedTotalG),
              })}
            </Text>

            <View style={styles.macroSection}>
              <Text style={styles.sectionLabel}>{t('pantryPer100Cooked')}</Text>
              <Text style={typography.body}>
                {macroLineText(t, scaleNutrients(item.nutrientsPerCookedGram, 100))}
              </Text>
            </View>

            <View style={styles.macroSection}>
              <Text style={styles.sectionLabel}>
                {t('pantryPerTypicalPortion', { grams: TYPICAL_PORTION_G })}
              </Text>
              <Text testID="detail-portion" style={typography.body}>
                {macroLineText(
                  t,
                  scaleNutrients(item.nutrientsPerCookedGram, TYPICAL_PORTION_G),
                )}
              </Text>
            </View>
          </Card>

          <View style={styles.historySection}>
            <Text style={typography.heading}>
              {t('pantryConsumptionHistory')}
            </Text>
            {history.length === 0 ? (
              <Text style={styles.muted}>{t('pantryNotUsed')}</Text>
            ) : (
              history.map((entry) => (
                <View
                  key={`${entry.mealLogId}-${entry.slot}`}
                  style={styles.historyRow}
                >
                  <Text style={typography.body}>
                    {t('pantryHistoryEntry', {
                      date: formatIsoDate(entry.date, locale),
                      slot: entry.slot,
                    })}
                  </Text>
                  <Text style={styles.gramsText}>
                    {`${Math.round(entry.grams)} g`}
                  </Text>
                </View>
              ))
            )}
          </View>
        </ScrollView>
      )}

      <ConfirmModal
        visible={confirmDeleteOpen}
        title={t('pantryDeleteTitle', { name: item?.recipeName ?? '' })}
        message={t('pantryDeleteMessage')}
        cancelLabel={t('recipesCancel')}
        confirmLabel={t('pantryDelete')}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxl * 2,
  },
  cookedDate: {
    ...typography.subheading,
    color: colors.creamMuted,
  },
  card: {
    gap: spacing.md,
  },
  macroSection: {
    gap: 2,
  },
  sectionLabel: {
    ...typography.caption,
    color: colors.blossom,
  },
  historySection: {
    gap: spacing.sm,
  },
  muted: {
    ...typography.caption,
    color: colors.creamMuted,
  },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.outline,
  },
  gramsText: {
    ...typography.body,
    color: colors.creamMuted,
  },
});
