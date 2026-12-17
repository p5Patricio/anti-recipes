import React, { useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { Button, TextField } from '../../../components/ui';
import { useT } from '../../../i18n';
import { withAlpha } from '../../../lib/format';
import { colors } from '../../../theme/colors';
import { radius, spacing, typography } from '../../../theme/theme';

const MAX_SINGLE_ADD_ML = 5000;

export interface CustomMlModalProps {
  readonly visible: boolean;
  readonly onCancel: () => void;
  readonly onConfirm: (ml: number) => void;
}

export function CustomMlModal({
  visible,
  onCancel,
  onConfirm,
}: CustomMlModalProps) {
  const t = useT();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!visible) return null;

  const handleConfirm = () => {
    const trimmed = text.trim();
    if (!/^-?\d+$/.test(trimmed)) {
      setError(t('coreWidgetsEnterNumber'));
      return;
    }
    const n = Number.parseInt(trimmed, 10);
    if (n <= 0) {
      setError(t('coreWidgetsMustBeAboveZero'));
      return;
    }
    if (n > MAX_SINGLE_ADD_ML) {
      setError(t('mealLogAtMostMl', { max: MAX_SINGLE_ADD_ML }));
      return;
    }
    setText('');
    setError(null);
    onConfirm(n);
  };

  const handleCancel = () => {
    setText('');
    setError(null);
    onCancel();
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={handleCancel}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={typography.heading}>{t('mealLogAddWaterTitle')}</Text>
          <TextField
            testID="custom-ml-field"
            label={t('mealLogAmount')}
            value={text}
            onChangeText={(v) => {
              setText(v);
              setError(null);
            }}
            suffix="ml"
            keyboardType="numeric"
            errorText={error}
          />
          <View style={styles.actions}>
            <Button
              label={t('mealLogCancel')}
              variant="ghost"
              onPress={handleCancel}
            />
            <Button
              testID="custom-ml-confirm"
              label={t('mealLogAdd')}
              variant="primary"
              onPress={handleConfirm}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: withAlpha(colors.ink, 0.78),
    justifyContent: 'center',
    padding: spacing.xl,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.outline,
    padding: spacing.xl,
    gap: spacing.md,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
});
