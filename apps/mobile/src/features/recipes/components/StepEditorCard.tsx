import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { ToolRow } from '../../../db';
import { Button, Card, Chip, TextField } from '../../../components/ui';
import { useT } from '../../../i18n';
import { spacing, typography } from '../../../theme/theme';

export interface StepDraftState {
  readonly key: string;
  readonly technique: string;
  readonly tempC: string;
  readonly minutes: string;
  readonly toolId: string | null;
}

export interface StepEditorCardProps {
  readonly index: number;
  readonly step: StepDraftState;
  readonly tools: readonly ToolRow[];
  readonly techniqueError?: string | null;
  readonly tempError?: string | null;
  readonly minutesError?: string | null;
  readonly onChange: (patch: Partial<Omit<StepDraftState, 'key'>>) => void;
  readonly onMoveUp?: () => void;
  readonly onMoveDown?: () => void;
  readonly onRemove: () => void;
}

export function StepEditorCard({
  index,
  step,
  tools,
  techniqueError,
  tempError,
  minutesError,
  onChange,
  onMoveUp,
  onMoveDown,
  onRemove,
}: StepEditorCardProps) {
  const t = useT();

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <Text style={typography.subheading}>
          {t('recipesStepTitle', { number: index + 1 })}
        </Text>
        <View style={styles.actions}>
          <Button
            testID={`step-up-${index}`}
            label="↑"
            variant="secondary"
            compact
            disabled={!onMoveUp}
            onPress={onMoveUp}
          />
          <Button
            testID={`step-down-${index}`}
            label="↓"
            variant="secondary"
            compact
            disabled={!onMoveDown}
            onPress={onMoveDown}
          />
          <Button
            testID={`step-remove-${index}`}
            label="✕"
            variant="danger"
            compact
            onPress={onRemove}
          />
        </View>
      </View>

      <TextField
        testID={`step-technique-${index}`}
        label={t('recipesFieldTechnique')}
        value={step.technique}
        onChangeText={(technique) => onChange({ technique })}
        errorText={techniqueError}
        multiline
      />

      <View style={styles.row}>
        <View style={styles.half}>
          <TextField
            testID={`step-temp-${index}`}
            label={t('recipesFieldTemp')}
            value={step.tempC}
            onChangeText={(tempC) => onChange({ tempC })}
            suffix="°C"
            keyboardType="numeric"
            errorText={tempError}
          />
        </View>
        <View style={styles.half}>
          <TextField
            testID={`step-minutes-${index}`}
            label={t('recipesFieldTime')}
            value={step.minutes}
            onChangeText={(minutes) => onChange({ minutes })}
            suffix="min"
            keyboardType="numeric"
            errorText={minutesError}
          />
        </View>
      </View>

      <Text style={typography.caption}>{t('recipesFieldToolOptional')}</Text>
      <View style={styles.toolChips}>
        <Chip
          testID={`step-tool-${index}-none`}
          label={t('recipesToolNone')}
          selected={step.toolId === null}
          onPress={() => onChange({ toolId: null })}
        />
        {tools.map((tool) => (
          <Chip
            key={tool.id}
            testID={`step-tool-${index}-${tool.id}`}
            label={tool.name}
            selected={step.toolId === tool.id}
            onPress={() => onChange({ toolId: tool.id })}
          />
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  half: {
    flex: 1,
  },
  toolChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
});
