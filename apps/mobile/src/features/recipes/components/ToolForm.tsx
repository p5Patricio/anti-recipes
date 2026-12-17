import React, { useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { deleteTool, listTools, saveTool, type ToolRow } from '../../../db';
import { notifyDbChange, useDb } from '../../../db/context';
import { Button, ConfirmModal, TextField } from '../../../components/ui';
import { useT } from '../../../i18n';
import { pickAndStoreImage } from '../../../lib/images';
import { colors } from '../../../theme/colors';
import { radius, spacing, typography } from '../../../theme/theme';

export interface ToolFormProps {
  readonly initial: ToolRow | null;
  readonly onSaved: (id: string) => void;
  readonly onDeleted?: () => void;
}

export function ToolForm({ initial, onSaved, onDeleted }: ToolFormProps) {
  const db = useDb();
  const t = useT();

  const [name, setName] = useState(() => initial?.name ?? '');
  const [imagePath, setImagePath] = useState<string | null>(
    () => initial?.imagePath ?? null,
  );
  const [submitted, setSubmitted] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const validateName = (val: string): string | null => {
    const trimmed = val.trim();
    if (trimmed.length === 0) return t('recipesEnterName');
    const taken = listTools(db).some(
      (tool) =>
        tool.id !== initial?.id &&
        tool.name.toLowerCase() === trimmed.toLowerCase(),
    );
    return taken ? t('recipesToolNameTaken') : null;
  };

  const handlePickPhoto = async () => {
    const stored = await pickAndStoreImage();
    if (stored) setImagePath(stored);
  };

  const handleSave = () => {
    setSubmitted(true);
    if (validateName(name) !== null) return;
    const id = saveTool(db, {
      id: initial?.id,
      name: name.trim(),
      imagePath,
    });
    notifyDbChange();
    onSaved(id);
  };

  const handleConfirmDelete = () => {
    setConfirmDeleteOpen(false);
    if (!initial) return;
    deleteTool(db, initial.id);
    notifyDbChange();
    onDeleted?.();
  };

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.section}>
        <Text style={typography.subheading}>{t('recipesPhotoSection')}</Text>
        {imagePath ? (
          <Image
            testID="tool-photo-preview"
            source={{ uri: imagePath }}
            style={styles.photoPreview}
            resizeMode="cover"
          />
        ) : null}
        <View style={styles.photoActions}>
          <Button
            testID="pick-tool-photo"
            label={imagePath ? t('recipesChangePhoto') : t('recipesAddPhoto')}
            variant="secondary"
            compact
            onPress={handlePickPhoto}
          />
          {imagePath ? (
            <Button
              testID="remove-tool-photo"
              label={t('recipesRemovePhoto')}
              variant="ghost"
              compact
              onPress={() => setImagePath(null)}
            />
          ) : null}
        </View>
      </View>

      <TextField
        testID="tool-name"
        label={t('recipesToolNameLabel')}
        value={name}
        onChangeText={setName}
        errorText={submitted ? validateName(name) : null}
      />

      <View style={styles.footerActions}>
        <Button
          testID="save-tool"
          label={t('recipesSaveTool')}
          variant="primary"
          onPress={handleSave}
        />
        {initial ? (
          <Button
            testID="delete-tool"
            label={t('recipesDelete')}
            variant="danger"
            onPress={() => setConfirmDeleteOpen(true)}
          />
        ) : null}
      </View>

      <ConfirmModal
        visible={confirmDeleteOpen}
        title={t('recipesDeleteToolTitle', { name: initial?.name ?? '' })}
        message={t('recipesDeleteToolMessage')}
        cancelLabel={t('recipesCancel')}
        confirmLabel={t('recipesDelete')}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: colors.ink,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  section: {
    gap: spacing.sm,
  },
  photoPreview: {
    width: '100%',
    height: 160,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceRaised,
  },
  photoActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  footerActions: {
    gap: spacing.sm,
    marginTop: spacing.md,
  },
});
