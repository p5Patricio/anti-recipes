import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  MAX_PLAN_DAYS,
  addIsoDays,
  type DayType,
  type IsoDateString,
} from '@anti-recipes/shared';
import { Button, Card, Chip } from '../../../components/ui';
import { i18n, useT } from '../../../i18n';
import { formatIsoDate } from '../../../lib/format';
import { colors } from '../../../theme/colors';
import { spacing, typography } from '../../../theme/theme';

export interface DayRangeSelectorProps {
  readonly dates: readonly IsoDateString[];
  readonly dayTypes: readonly (DayType | null)[];
  readonly onChangeFrom: (date: IsoDateString) => void;
  readonly onDayCount: (count: number) => void;
}

const DAY_COUNTS = Array.from({ length: MAX_PLAN_DAYS }, (_, i) => i + 1);

export function DayRangeSelector({
  dates,
  dayTypes,
  onChangeFrom,
  onDayCount,
}: DayRangeSelectorProps) {
  const t = useT();
  const locale = i18n.language || 'en';
  const from = dates[0];

  return (
    <Card style={styles.card}>
      <View testID="plan-from" style={styles.fromRow}>
        <Text style={typography.subheading}>{t('plannerFirstDay')}</Text>
        <View style={styles.fromControls}>
          <Button
            testID="plan-from-prev"
            label="‹"
            variant="secondary"
            compact
            onPress={() => onChangeFrom(addIsoDays(from, -1))}
          />
          <Text style={typography.body}>{formatIsoDate(from, locale)}</Text>
          <Button
            testID="plan-from-next"
            label="›"
            variant="secondary"
            compact
            onPress={() => onChangeFrom(addIsoDays(from, 1))}
          />
        </View>
      </View>

      <Text style={typography.caption}>{t('plannerNumberOfDays')}</Text>
      <View style={styles.chipsRow}>
        {DAY_COUNTS.map((count) => (
          <Chip
            key={count}
            testID={`plan-days-${count}`}
            label={String(count)}
            selected={dates.length === count}
            onPress={() => onDayCount(count)}
          />
        ))}
      </View>

      <View style={styles.daysList}>
        {dates.map((date, idx) => {
          const dt = dayTypes[idx];
          const formatted = formatIsoDate(date, locale);
          const label =
            dt === null
              ? formatted
              : t('plannerRangeDayWithType', {
                  date: formatted,
                  type:
                    dt === 'training'
                      ? t('plannerDayTypeTraining')
                      : t('plannerDayTypeRest'),
                });
          return (
            <Text key={date} style={styles.dayLine}>
              {label}
            </Text>
          );
        })}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
  },
  fromRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  fromControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  daysList: {
    gap: 2,
    marginTop: spacing.xs,
  },
  dayLine: {
    ...typography.caption,
    color: colors.creamMuted,
  },
});
