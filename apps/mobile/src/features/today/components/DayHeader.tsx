import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { DayType, IsoDateString } from '@anti-recipes/shared';
import { Button, StatusPill } from '../../../components/ui';
import { i18n, useT } from '../../../i18n';
import { formatIsoDate } from '../../../lib/format';
import { colors } from '../../../theme/colors';
import { spacing, typography } from '../../../theme/theme';

export function DayTypeBadge({
  dayType,
  testID = 'day-type-badge',
}: {
  readonly dayType: DayType;
  readonly testID?: string;
}) {
  const t = useT();
  const isTraining = dayType === 'training';
  return (
    <StatusPill
      testID={testID}
      label={isTraining ? t('mealLogTrainingDay') : t('mealLogRestDay')}
      color={isTraining ? colors.blossom : colors.kraft}
    />
  );
}

export interface DayHeaderProps {
  readonly date: IsoDateString;
  readonly dayType: DayType | null;
  readonly isToday: boolean;
  readonly onPrevious: () => void;
  readonly onNext: () => void;
  readonly onToday: () => void;
}

export function DayHeader({
  date,
  dayType,
  isToday,
  onPrevious,
  onNext,
  onToday,
}: DayHeaderProps) {
  const t = useT();
  const locale = i18n.language || 'en';

  return (
    <View style={styles.container}>
      <View style={styles.navRow}>
        <Button
          testID="prev-day"
          label="‹"
          variant="secondary"
          compact
          onPress={onPrevious}
        />
        <View style={styles.center}>
          <Text style={typography.heading}>{formatIsoDate(date, locale)}</Text>
          {dayType ? <DayTypeBadge dayType={dayType} /> : null}
        </View>
        <Button
          testID="next-day"
          label="›"
          variant="secondary"
          compact
          onPress={onNext}
        />
      </View>
      {!isToday ? (
        <Button
          testID="jump-today"
          label={t('mealLogToday')}
          variant="ghost"
          compact
          onPress={onToday}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
    alignItems: 'center',
  },
  navRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.xs,
  },
});
