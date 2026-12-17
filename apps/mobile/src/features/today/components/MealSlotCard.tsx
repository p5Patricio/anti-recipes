import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { MealSlotSummary, Range } from '@anti-recipes/shared';
import type { MealView } from '../../../db';
import { Button, Card, StatusPill } from '../../../components/ui';
import { useT } from '../../../i18n';
import { formatNumber } from '../../../lib/format';
import { colors } from '../../../theme/colors';
import { spacing, typography } from '../../../theme/theme';

export interface MealSlotCardProps {
  readonly slot: MealSlotSummary;
  readonly meal: MealView | null;
  readonly proteinPerMeal: Range;
  readonly onCompose: () => void;
  readonly onDelete: () => void;
}

export function MealSlotCard({
  slot,
  meal,
  proteinPerMeal,
  onCompose,
  onDelete,
}: MealSlotCardProps) {
  const t = useT();
  const nutrients = slot.nutrients;

  const proteinText = () => {
    const range = `${formatNumber(proteinPerMeal.min)}-${formatNumber(proteinPerMeal.max)} g`;
    const grams = Math.round(slot.proteinG);
    switch (slot.proteinStatus) {
      case 'within':
        return t('mealLogSlotProteinOnTarget', { grams });
      case 'below':
        return t('mealLogSlotProteinBelow', { grams, range });
      case 'above':
        return t('mealLogSlotProteinAbove', { grams, range });
      default:
        return '';
    }
  };

  return (
    <Card testID={`slot-card-${slot.slot}`} style={styles.card}>
      <View style={styles.header}>
        <Text style={typography.heading}>
          {t('mealLogMealN', { slot: slot.slot })}
        </Text>
        {meal ? (
          <View style={styles.actions}>
            <Button
              testID={`edit-meal-${slot.slot}`}
              label={t('recipesEditTooltip')}
              variant="secondary"
              compact
              onPress={onCompose}
            />
            <Button
              testID={`delete-meal-${slot.slot}`}
              label={t('recipesDeleteTooltip')}
              variant="danger"
              compact
              onPress={onDelete}
            />
          </View>
        ) : null}
      </View>

      {!nutrients || !meal ? (
        <View style={styles.emptyAction}>
          <Button
            testID={`compose-slot-${slot.slot}`}
            label={t('mealLogComposeMeal')}
            variant="primary"
            compact
            onPress={onCompose}
          />
        </View>
      ) : (
        <View style={styles.details}>
          <Text testID={`slot-totals-${slot.slot}`} style={typography.subheading}>
            {t('mealLogSlotTotals', {
              kcal: Math.round(nutrients.kcal),
              protein: Math.round(nutrients.protein),
              fat: Math.round(nutrients.fat),
              carbs: Math.round(nutrients.carbs),
            })}
          </Text>
          <StatusPill
            testID={`slot-protein-${slot.slot}`}
            label={proteinText()}
            color={
              slot.proteinStatus === 'within'
                ? colors.statusWithin
                : colors.statusAbove
            }
          />
          <Text
            testID={`slot-components-${slot.slot}`}
            style={styles.components}
            numberOfLines={2}
          >
            {meal.components
              .map((c) => `${c.label} ${Math.round(c.grams)} g`)
              .join(' · ')}
          </Text>
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  emptyAction: {
    alignItems: 'flex-start',
  },
  details: {
    gap: spacing.xs,
  },
  components: {
    ...typography.caption,
    color: colors.creamMuted,
  },
});
