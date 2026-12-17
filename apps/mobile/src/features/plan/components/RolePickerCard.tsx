import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { PlanRole } from '@anti-recipes/shared';
import type { TFunction } from 'i18next';
import { Button, Card, TextField } from '../../../components/ui';
import { useT } from '../../../i18n';
import { formatNumber, parseNumber } from '../../../lib/format';
import { colors } from '../../../theme/colors';
import { spacing, typography } from '../../../theme/theme';

export function planRoleLabel(t: TFunction, role: PlanRole): string {
  switch (role) {
    case 'proteinBase':
      return t('plannerRoleProteinBase');
    case 'carbBase':
      return t('plannerRoleCarbBase');
    case 'vegetable':
      return t('plannerRoleVegetable');
    case 'sauce':
      return t('plannerRoleSauce');
  }
}

export function planRoleHint(t: TFunction, role: PlanRole): string {
  switch (role) {
    case 'proteinBase':
      return t('plannerRoleProteinBaseHint');
    case 'carbBase':
      return t('plannerRoleCarbBaseHint');
    case 'vegetable':
    case 'sauce':
      return t('plannerRoleSideHint');
  }
}

export interface RolePickerCardProps {
  readonly role: PlanRole;
  readonly recipeName: string | null;
  readonly onPick: () => void;
  readonly onClear: () => void;
  readonly gramsPerMeal: number | null;
  readonly onGramsPerMeal: (grams: number) => void;
}

export function RolePickerCard({
  role,
  recipeName,
  onPick,
  onClear,
  gramsPerMeal,
  onGramsPerMeal,
}: RolePickerCardProps) {
  const t = useT();
  const [gramsText, setGramsText] = useState(() =>
    gramsPerMeal !== null ? formatNumber(gramsPerMeal) : '',
  );

  useEffect(() => {
    if (gramsPerMeal === null) return;
    const current = parseNumber(gramsText);
    if (current !== gramsPerMeal) {
      setGramsText(formatNumber(gramsPerMeal));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gramsPerMeal]);

  return (
    <Card testID={`role-card-${role}`} style={styles.card}>
      <View style={styles.row}>
        <View style={styles.info}>
          <Text style={typography.subheading}>{planRoleLabel(t, role)}</Text>
          <Text style={styles.hint}>
            {recipeName ?? planRoleHint(t, role)}
          </Text>
        </View>
        <View style={styles.actions}>
          <Button
            testID={`pick-role-${role}`}
            label={recipeName ? t('plannerChange') : t('plannerChoose')}
            variant="secondary"
            compact
            onPress={onPick}
          />
          {recipeName ? (
            <Button
              testID={`clear-role-${role}`}
              label="✕"
              variant="ghost"
              compact
              onPress={onClear}
            />
          ) : null}
        </View>
      </View>

      {recipeName && gramsPerMeal !== null ? (
        <TextField
          testID={`side-grams-${role}`}
          label={t('plannerCookedGramsPerMeal')}
          value={gramsText}
          onChangeText={(val) => {
            setGramsText(val);
            const n = parseNumber(val);
            if (n !== null && n >= 0) {
              onGramsPerMeal(n);
            }
          }}
          suffix="g"
          keyboardType="decimal-pad"
        />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  info: {
    flex: 1,
    gap: 2,
  },
  hint: {
    ...typography.caption,
    color: colors.creamMuted,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
});
