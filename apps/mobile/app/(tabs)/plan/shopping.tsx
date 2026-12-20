import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { buildShoppingList } from '@anti-recipes/shared';
import {
  notifyDbChange,
  useDb,
  useDbVersion,
  useToday,
} from '../../../src/db/context';
import {
  Button,
  EmptyState,
  NoticeBanner,
  ScreenContainer,
  ScreenHeader,
} from '../../../src/components/ui';
import { i18n, useT } from '../../../src/i18n';
import { formatGrams, formatIsoDate } from '../../../src/lib/format';
import {
  buildBatchPlanFromSelection,
  loadPlanSelection,
  loadShoppingChecked,
  saveShoppingChecked,
} from '../../../src/features/plan/persistence';
import {
  shoppingCategoryLabel,
  shoppingListText,
} from '../../../src/features/plan/shoppingText';
import { colors } from '../../../src/theme/colors';
import { radius, spacing, typography } from '../../../src/theme/theme';

export default function ShoppingListScreen() {
  const db = useDb();
  const dbVersion = useDbVersion();
  const today = useToday();
  const router = useRouter();
  const t = useT();
  const locale = i18n.language || 'en';

  const [checked, setChecked] = useState<Set<string>>(() =>
    loadShoppingChecked(db),
  );
  const [copiedBanner, setCopiedBanner] = useState(false);

  const planData = useMemo(() => {
    const selection = loadPlanSelection(db, today);
    const plan = buildBatchPlanFromSelection(db, selection);
    if (!plan) return null;
    const list = buildShoppingList(plan);
    const range = t('plannerDateRange', {
      from: formatIsoDate(plan.days[0].date, locale),
      to: formatIsoDate(plan.days[plan.days.length - 1].date, locale),
    });
    const title = t('plannerShoppingTitle', { range });
    return { list, title };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, today, locale, dbVersion]);

  const toggleItem = (ingredientId: string) => {
    const next = new Set(checked);
    if (next.has(ingredientId)) next.delete(ingredientId);
    else next.add(ingredientId);
    setChecked(next);
    saveShoppingChecked(db, next);
    notifyDbChange();
  };

  const handleUncheckAll = () => {
    const empty = new Set<string>();
    setChecked(empty);
    saveShoppingChecked(db, empty);
    notifyDbChange();
  };

  const handleShare = async () => {
    if (!planData) return;
    const text = shoppingListText(t, planData.list, planData.title);
    await Share.share({ message: text });
    setCopiedBanner(true);
  };

  const list = planData?.list ?? null;
  const doneCount = list
    ? list.items.filter((i) => checked.has(i.ingredientId)).length
    : 0;

  return (
    <ScreenContainer>
      <ScreenHeader
        title={t('plannerShoppingListButton')}
        onBack={() => router.back()}
        right={
          <Button
            testID="uncheck-all"
            label={t('plannerUncheckAll')}
            variant="ghost"
            compact
            onPress={handleUncheckAll}
          />
        }
      />

      {!planData || !list || list.isEmpty ? (
        <EmptyState testID="shopping-empty" title={t('plannerShoppingEmpty')} />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          {copiedBanner ? (
            <NoticeBanner
              message={t('plannerShoppingCopied')}
              tone="success"
            />
          ) : null}

          <Text style={typography.subheading}>{planData.title}</Text>
          <Text testID="shopping-progress" style={styles.muted}>
            {t('plannerShoppingProgress', {
              done: doneCount,
              total: list.items.length,
            })}
          </Text>

          {Object.entries(list.byCategory).map(([category, items]) => (
            <View key={category} style={styles.categoryGroup}>
              <Text
                testID={`shopping-category-${category}`}
                style={typography.heading}
              >
                {shoppingCategoryLabel(t, category)}
              </Text>
              {items.map((item) => {
                const isChecked = checked.has(item.ingredientId);
                return (
                  <Pressable
                    key={item.ingredientId}
                    testID={`shop-item-${item.ingredientId}`}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: isChecked }}
                    onPress={() => toggleItem(item.ingredientId)}
                    style={styles.itemRow}
                  >
                    <View style={[styles.box, isChecked && styles.boxChecked]}>
                      {isChecked ? <Text style={styles.check}>✓</Text> : null}
                    </View>
                    <View style={styles.itemInfo}>
                      <Text
                        style={[
                          typography.body,
                          isChecked && styles.strikethrough,
                        ]}
                      >
                        {t('plannerIngredientLine', {
                          grams: formatGrams(item.totalG),
                          name: item.name,
                        })}
                      </Text>
                      {item.servingCount !== null && item.servingG !== null ? (
                        <Text style={styles.muted}>
                          {t('plannerAboutServings', {
                            count: item.servingCount,
                            grams: formatGrams(item.servingG),
                          })}
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}

          <Button
            testID="copy-shopping-list"
            label={t('plannerCopyAsText')}
            variant="primary"
            onPress={handleShare}
          />
        </ScrollView>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxl * 2,
  },
  categoryGroup: {
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.outline,
  },
  box: {
    width: 22,
    height: 22,
    borderRadius: radius.sm / 2,
    borderWidth: 1.5,
    borderColor: colors.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxChecked: {
    backgroundColor: colors.inkRed,
    borderColor: colors.inkRed,
  },
  check: {
    color: colors.cream,
    fontSize: 13,
    fontWeight: '700',
  },
  itemInfo: {
    flex: 1,
    gap: 2,
  },
  strikethrough: {
    textDecorationLine: 'line-through',
    color: colors.creamMuted,
  },
  muted: {
    ...typography.caption,
    color: colors.creamMuted,
  },
});
