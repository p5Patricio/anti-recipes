import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { RecipeNutritionResult } from '@anti-recipes/shared';
import { Card } from '../../../components/ui';
import { useT } from '../../../i18n';
import { colors } from '../../../theme/colors';
import { spacing, typography } from '../../../theme/theme';
import { macroLineText } from '../labels';

export function RecipeSummaryCard({
  nutrition,
}: {
  readonly nutrition: RecipeNutritionResult;
}) {
  const t = useT();
  return (
    <Card testID="recipe-summary" style={styles.card}>
      <Text style={typography.subheading}>{t('recipesSummaryTitle')}</Text>
      <View style={styles.weights}>
        <Text style={typography.body}>
          {t('recipesSummaryRawWeight', {
            grams: Math.round(nutrition.rawTotalG),
          })}
        </Text>
        <Text style={typography.body}>
          {t('recipesSummaryCookedWeight', {
            grams: Math.round(nutrition.cookedTotalG),
          })}
        </Text>
      </View>
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>{t('recipesSummaryTotal')}</Text>
        <Text style={typography.body}>{macroLineText(t, nutrition.total)}</Text>
      </View>
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>{t('recipesPer100Cooked')}</Text>
        <Text style={typography.body}>
          {macroLineText(t, nutrition.per100Cooked)}
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
  },
  weights: {
    gap: 2,
  },
  section: {
    gap: 2,
  },
  sectionLabel: {
    ...typography.caption,
    color: colors.blossom,
  },
});
