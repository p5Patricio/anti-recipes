import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Nutrients, RecipeKind } from '@anti-recipes/shared';
import { useT } from '../../../i18n';
import { colors } from '../../../theme/colors';
import { radius, spacing, typography } from '../../../theme/theme';
import { macroLineText, recipeKindLabel } from '../labels';

export interface RecipeCardProps {
  readonly id: string;
  readonly name: string;
  readonly kind: RecipeKind;
  readonly yieldFactor: number;
  readonly imagePath: string | null;
  readonly per100Cooked: Nutrients;
  readonly onPress: () => void;
}

export function RecipeCard({
  id,
  name,
  kind,
  yieldFactor,
  imagePath,
  per100Cooked,
  onPress,
}: RecipeCardProps) {
  const t = useT();

  return (
    <Pressable
      testID={`recipe-card-${id}`}
      accessibilityRole="button"
      onPress={onPress}
      style={styles.card}
    >
      <View style={styles.row}>
        {imagePath ? (
          <Image
            testID={`recipe-thumb-${id}`}
            source={{ uri: imagePath }}
            style={styles.thumb}
            resizeMode="cover"
          />
        ) : (
          <View style={styles.thumbPlaceholder}>
            <Text style={styles.thumbInitial}>
              {name.trim().slice(0, 1).toUpperCase() || '?'}
            </Text>
          </View>
        )}
        <View style={styles.content}>
          <Text style={typography.subheading} numberOfLines={1}>
            {name}
          </Text>
          <Text style={styles.subtitle}>
            {t('recipesCardKindYield', {
              kind: recipeKindLabel(t, kind),
              yieldFactor: yieldFactor.toFixed(2),
            })}
          </Text>
          <Text style={styles.label}>{t('recipesPer100Cooked')}</Text>
          <Text style={styles.macros}>{macroLineText(t, per100Cooked)}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.outline,
    padding: spacing.md,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'center',
  },
  thumb: {
    width: 68,
    height: 68,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceRaised,
  },
  thumbPlaceholder: {
    width: 68,
    height: 68,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbInitial: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.blossom,
  },
  content: {
    flex: 1,
    gap: 2,
  },
  subtitle: {
    ...typography.caption,
    color: colors.creamMuted,
  },
  label: {
    ...typography.caption,
    color: colors.blossom,
    marginTop: spacing.xs,
  },
  macros: {
    ...typography.body,
    fontSize: 13,
  },
});
