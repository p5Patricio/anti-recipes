import React, { useMemo, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  addIsoDays,
  summarizeDay,
  type IsoDateString,
} from '@anti-recipes/shared';
import {
  addHydration,
  adjustServings,
  deleteMeal,
  loadDay,
  loadHydrationMl,
  loadPlan,
  loadSchedule,
  loadServings,
  undoLastHydration,
} from '../../../src/db';
import {
  notifyDbChange,
  useDb,
  useDbVersion,
  useToday,
} from '../../../src/db/context';
import {
  ConfirmModal,
  ScreenContainer,
  ScreenHeader,
} from '../../../src/components/ui';
import { i18n, useT } from '../../../src/i18n';
import { formatIsoDate } from '../../../src/lib/format';
import { DayHeader } from '../../../src/features/today/components/DayHeader';
import { MacroSummaryCard } from '../../../src/features/today/components/MacroSummaryCard';
import { MealSlotCard } from '../../../src/features/today/components/MealSlotCard';
import { ProteinDistributionCard } from '../../../src/features/today/components/ProteinDistributionCard';
import { HydrationCard } from '../../../src/features/today/components/HydrationCard';
import { ServingsCard } from '../../../src/features/today/components/ServingsCard';
import { CustomMlModal } from '../../../src/features/today/components/CustomMlModal';
import { radius, spacing, typography } from '../../../src/theme/theme';

const DUCK_LOGO = require('../../../assets/branding/logo_duck.png');

export default function TodayTabScreen() {
  const db = useDb();
  const dbVersion = useDbVersion();
  const today = useToday();
  const router = useRouter();
  const t = useT();
  const locale = i18n.language || 'en';

  const [selectedDate, setSelectedDate] = useState<IsoDateString>(today);
  const [customMlOpen, setCustomMlOpen] = useState(false);
  const [deletingSlot, setDeletingSlot] = useState<number | null>(null);

  const dayData = useMemo(() => {
    const plan = loadPlan(db);
    const schedule = loadSchedule(db);
    const meals = loadDay(db, selectedDate);
    const waterMl = loadHydrationMl(db, selectedDate);
    const servings = loadServings(db, selectedDate);

    if (!plan || !schedule) {
      return { summary: null, meals };
    }

    const summary = summarizeDay(plan, schedule, selectedDate, {
      meals: meals.map((m) => ({ slot: m.slot, nutrients: m.nutrients })),
      waterMl,
      fruitPortions: servings.fruit,
      vegPortions: servings.veg,
    });
    return { summary, meals };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, selectedDate, dbVersion]);

  const { summary, meals } = dayData;
  const isToday = selectedDate === today;

  const handleConfirmDeleteMeal = () => {
    if (deletingSlot === null) return;
    deleteMeal(db, selectedDate, deletingSlot);
    notifyDbChange();
    setDeletingSlot(null);
  };

  return (
    <ScreenContainer>
      <ScreenHeader
        title={t('mealLogToday')}
        left={<Image source={DUCK_LOGO} style={styles.logo} />}
      />

      <ScrollView contentContainerStyle={styles.content}>
        <DayHeader
          date={selectedDate}
          dayType={summary?.dayType ?? null}
          isToday={isToday}
          onPrevious={() => setSelectedDate((d) => addIsoDays(d, -1))}
          onNext={() => setSelectedDate((d) => addIsoDays(d, 1))}
          onToday={() => setSelectedDate(today)}
        />

        {!summary ? (
          <View style={styles.hintWrap}>
            <Text testID="setup-targets-hint" style={styles.hintText}>
              {t('mealLogSetupTargetsHint')}
            </Text>
          </View>
        ) : (
          <>
            <MacroSummaryCard summary={summary} />

            {summary.slots.map((slot) => (
              <MealSlotCard
                key={slot.slot}
                slot={slot}
                meal={meals.find((m) => m.slot === slot.slot) ?? null}
                proteinPerMeal={summary.proteinPerMeal}
                onCompose={() =>
                  router.push({
                    pathname: '/compose',
                    params: { date: selectedDate, slot: String(slot.slot) },
                  } as never)
                }
                onDelete={() => setDeletingSlot(slot.slot)}
              />
            ))}

            <ProteinDistributionCard
              slots={summary.slots}
              band={summary.proteinPerMeal}
            />

            <HydrationCard
              water={summary.water}
              onAdd={(ml) => {
                addHydration(db, selectedDate, ml);
                notifyDbChange();
              }}
              onCustom={() => setCustomMlOpen(true)}
              onUndo={
                summary.water.consumed > 0
                  ? () => {
                      undoLastHydration(db, selectedDate);
                      notifyDbChange();
                    }
                  : null
              }
            />

            <ServingsCard
              fruit={summary.fruit}
              veg={summary.veg}
              onFruit={(delta) => {
                adjustServings(db, selectedDate, { fruitDelta: delta });
                notifyDbChange();
              }}
              onVeg={(delta) => {
                adjustServings(db, selectedDate, { vegDelta: delta });
                notifyDbChange();
              }}
            />
          </>
        )}
      </ScrollView>

      <CustomMlModal
        visible={customMlOpen}
        onCancel={() => setCustomMlOpen(false)}
        onConfirm={(ml) => {
          addHydration(db, selectedDate, ml);
          notifyDbChange();
          setCustomMlOpen(false);
        }}
      />

      <ConfirmModal
        visible={deletingSlot !== null}
        title={t('mealLogDeleteMealTitle', { slot: deletingSlot ?? 1 })}
        message={t('mealLogDeleteMealMessage', {
          date: formatIsoDate(selectedDate, locale),
        })}
        cancelLabel={t('mealLogCancel')}
        confirmLabel={t('recipesDelete')}
        onCancel={() => setDeletingSlot(null)}
        onConfirm={handleConfirmDeleteMeal}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  logo: {
    width: 30,
    height: 30,
    borderRadius: radius.sm,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxl * 2,
  },
  hintWrap: {
    padding: spacing.xl,
    alignItems: 'center',
  },
  hintText: {
    ...typography.body,
    textAlign: 'center',
  },
});
