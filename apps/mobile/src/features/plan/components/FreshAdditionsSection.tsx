import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Card, TextField } from '../../../components/ui';
import { useT } from '../../../i18n';
import { formatNumber, parseNumber } from '../../../lib/format';
import { colors } from '../../../theme/colors';
import { spacing, typography } from '../../../theme/theme';

export interface FreshRowData {
  readonly ingredientId: string;
  readonly name: string;
  readonly gramsPerMeal: number;
}

export interface FreshAdditionsSectionProps {
  readonly rows: readonly FreshRowData[];
  readonly onAdd: () => void;
  readonly onGrams: (ingredientId: string, grams: number) => void;
  readonly onRemove: (ingredientId: string) => void;
}

export function FreshAdditionsSection({
  rows,
  onAdd,
  onGrams,
  onRemove,
}: FreshAdditionsSectionProps) {
  const t = useT();

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <Text style={typography.subheading}>{t('plannerFreshTitle')}</Text>
        <Text style={styles.subtitle}>{t('plannerFreshSubtitle')}</Text>
      </View>

      {rows.map((row) => (
        <FreshRow
          key={row.ingredientId}
          row={row}
          onGrams={(g) => onGrams(row.ingredientId, g)}
          onRemove={() => onRemove(row.ingredientId)}
        />
      ))}

      <Button
        testID="add-fresh"
        label={`+ ${t('plannerAddFresh')}`}
        variant="secondary"
        compact
        onPress={onAdd}
      />
    </Card>
  );
}

function FreshRow({
  row,
  onGrams,
  onRemove,
}: {
  readonly row: FreshRowData;
  readonly onGrams: (grams: number) => void;
  readonly onRemove: () => void;
}) {
  const t = useT();
  const [text, setText] = useState(() => formatNumber(row.gramsPerMeal));

  useEffect(() => {
    const parsed = parseNumber(text);
    if (parsed !== row.gramsPerMeal) {
      setText(formatNumber(row.gramsPerMeal));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row.gramsPerMeal]);

  return (
    <View testID={`fresh-row-${row.ingredientId}`} style={styles.row}>
      <View style={styles.rowHeader}>
        <Text style={typography.body}>{row.name}</Text>
        <Button
          testID={`remove-fresh-${row.ingredientId}`}
          label="✕"
          variant="ghost"
          compact
          onPress={onRemove}
        />
      </View>
      <TextField
        testID={`fresh-grams-${row.ingredientId}`}
        label={t('plannerGramsPerMeal')}
        value={text}
        onChangeText={(val) => {
          setText(val);
          const n = parseNumber(val);
          if (n !== null && n >= 0) {
            onGrams(n);
          }
        }}
        suffix="g"
        keyboardType="decimal-pad"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
  },
  header: {
    gap: 2,
  },
  subtitle: {
    ...typography.caption,
    color: colors.creamMuted,
  },
  row: {
    gap: spacing.xs,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.outline,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
