import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type {
  BatchPlan,
  DayNeed,
  Nutrients,
  PlannedRecipe,
  TargetStatus,
} from '@anti-recipes/shared';
import { Card, StatusPill } from '../../../components/ui';
import { i18n, useT } from '../../../i18n';
import { formatGrams, formatIsoDate } from '../../../lib/format';
import { macroLineText } from '../../recipes/labels';
import { DayTypeBadge } from '../../today/components/DayHeader';
import { colors } from '../../../theme/colors';
import { spacing, typography } from '../../../theme/theme';
import { planRoleLabel } from './RolePickerCard';

export function DayNeedCard({
  need,
  covered,
  hasCoverage,
  testID,
}: {
  readonly need: DayNeed;
  readonly covered: Nutrients;
  readonly hasCoverage: boolean;
  readonly testID?: string;
}) {
  const t = useT();
  const locale = i18n.language || 'en';
  const dayNum = Number(need.date.split('-')[2]);

  return (
    <Card testID={testID} style={styles.card}>
      <View style={styles.dayHeader}>
        <Text style={typography.subheading}>
          {formatIsoDate(need.date, locale)}
        </Text>
        <DayTypeBadge dayType={need.dayType} testID={`day-badge-${dayNum}`} />
      </View>
      <Text testID={`day-need-${dayNum}`} style={typography.body}>
        {t('plannerNeed', {
          kcal: Math.round(need.kcal),
          protein: Math.round(need.proteinG),
          carbs: Math.round(need.carbsG),
        })}
      </Text>
      {hasCoverage ? (
        <Text testID={`day-covered-${dayNum}`} style={styles.muted}>
          {t('plannerCovered', {
            kcal: Math.round(covered.kcal),
            protein: Math.round(covered.protein),
            carbs: Math.round(covered.carbs),
          })}
        </Text>
      ) : null}
    </Card>
  );
}

export function PlannedRecipeCard({
  planned,
}: {
  readonly planned: PlannedRecipe;
}) {
  const t = useT();
  const role = planned.role;

  return (
    <Card testID={`plan-recipe-${role}`} style={styles.card}>
      <View style={styles.headerBlock}>
        <Text style={typography.heading}>{planned.recipe.name}</Text>
        <Text style={styles.muted}>{planRoleLabel(t, role)}</Text>
      </View>

      {!planned.isNeeded ? (
        <Text testID={`not-needed-${role}`} style={typography.body}>
          {t('plannerNothingToCook')}
        </Text>
      ) : (
        <>
          <Text testID={`raw-cooked-${role}`} style={typography.subheading}>
            {t('plannerRawCooked', {
              raw: formatGrams(planned.rawG),
              cooked: formatGrams(planned.cookedG),
              factor: planned.recipe.yieldFactor.toFixed(2),
            })}
          </Text>

          <View style={styles.linesBlock}>
            {planned.lines.map((line) => (
              <Text
                key={line.ingredientId}
                testID={`line-${role}-${line.ingredientId}`}
                style={typography.body}
              >
                {t('plannerIngredientLine', {
                  grams: formatGrams(line.rawG),
                  name: line.name,
                })}
              </Text>
            ))}
          </View>

          <Text testID={`portions-${role}`} style={typography.body}>
            {t('plannerPortions', {
              count: planned.portions,
              grams: Math.round(planned.gramsPerPortion),
            })}
          </Text>

          <View style={styles.portionMacros}>
            <Text style={styles.sectionLabel}>{t('plannerPerPortion')}</Text>
            <Text testID={`per-portion-${role}`} style={typography.body}>
              {macroLineText(t, planned.perPortion)}
            </Text>
          </View>
        </>
      )}
    </Card>
  );
}

function signed(v: number): string {
  return `${v >= 0 ? '+' : '-'}${Math.round(Math.abs(v))}`;
}

export function PlanTotalsCard({ plan }: { readonly plan: BatchPlan }) {
  const t = useT();

  const renderChip = (
    testID: string,
    labelName: string,
    residual: number,
    target: number,
    status: TargetStatus,
  ) => {
    const percent = target > 0 ? (residual / target) * 100 : 0;
    const label = t('plannerResidualChip', {
      label: labelName,
      grams: signed(residual),
      percent: signed(percent),
    });
    return (
      <StatusPill
        testID={testID}
        label={label}
        color={status === 'within' ? colors.statusWithin : colors.statusAbove}
      />
    );
  };

  return (
    <Card testID="plan-totals" style={styles.card}>
      <Text style={typography.heading}>{t('plannerBlockTotals')}</Text>
      <View style={styles.totalsList}>
        <Text testID="total-protein" style={typography.body}>
          {t('plannerTotalProtein', {
            covered: Math.round(plan.covered.protein),
            target: Math.round(plan.target.protein),
          })}
        </Text>
        <Text testID="total-carbs" style={typography.body}>
          {t('plannerTotalCarbs', {
            covered: Math.round(plan.covered.carbs),
            target: Math.round(plan.target.carbs),
          })}
        </Text>
        <Text testID="total-kcal" style={typography.body}>
          {t('plannerTotalCalories', {
            covered: Math.round(plan.covered.kcal),
            target: Math.round(plan.target.kcal),
          })}
        </Text>
      </View>

      <View style={styles.portionMacros}>
        <Text style={styles.sectionLabel}>
          {t('plannerPerMeal', { count: plan.mealCount })}
        </Text>
        <Text testID="per-meal" style={typography.body}>
          {macroLineText(t, plan.perMeal)}
        </Text>
      </View>

      <View style={styles.chipsRow}>
        {renderChip(
          'residual-protein',
          t('plannerNutrientProtein'),
          plan.proteinResidualG,
          plan.target.protein,
          plan.proteinStatus,
        )}
        {renderChip(
          'residual-carbs',
          t('plannerNutrientCarbs'),
          plan.carbsResidualG,
          plan.target.carbs,
          plan.carbsStatus,
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
  },
  dayHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerBlock: {
    gap: 2,
  },
  linesBlock: {
    gap: 2,
  },
  portionMacros: {
    gap: 2,
  },
  sectionLabel: {
    ...typography.caption,
    color: colors.blossom,
  },
  totalsList: {
    gap: 2,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  muted: {
    ...typography.caption,
    color: colors.creamMuted,
  },
});
