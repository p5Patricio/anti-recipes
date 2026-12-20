import React, { useMemo } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { listTools } from '../../src/db';
import { useDb, useDbVersion } from '../../src/db/context';
import {
  Button,
  EmptyState,
  ScreenContainer,
  ScreenHeader,
} from '../../src/components/ui';
import { useT } from '../../src/i18n';
import { colors } from '../../src/theme/colors';
import { radius, spacing, typography } from '../../src/theme/theme';

export default function ToolsLibraryScreen() {
  const db = useDb();
  const dbVersion = useDbVersion();
  const router = useRouter();
  const t = useT();

  const allTools = useMemo(
    () => listTools(db),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, dbVersion],
  );

  return (
    <ScreenContainer>
      <ScreenHeader
        title={t('recipesToolsTitle')}
        onBack={() => router.back()}
        right={
          <Button
            testID="add-tool-btn"
            label="+"
            variant="primary"
            compact
            onPress={() => router.push('/tools/edit' as never)}
          />
        }
      />

      {allTools.length === 0 ? (
        <EmptyState title={t('recipesToolsEmpty')} />
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          {allTools.map((tool) => (
            <Pressable
              key={tool.id}
              testID={`tool-${tool.id}`}
              accessibilityRole="button"
              onPress={() =>
                router.push({
                  pathname: '/tools/edit',
                  params: { id: tool.id },
                } as never)
              }
              style={styles.row}
            >
              {tool.imagePath ? (
                <Image
                  source={{ uri: tool.imagePath }}
                  style={styles.thumb}
                  resizeMode="cover"
                />
              ) : (
                <View style={styles.thumbPlaceholder}>
                  <Text style={styles.thumbInitial}>
                    {tool.name.slice(0, 1).toUpperCase()}
                  </Text>
                </View>
              )}
              <Text style={typography.subheading}>{tool.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  list: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.outline,
  },
  thumb: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceRaised,
  },
  thumbPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbInitial: {
    color: colors.blossom,
    fontWeight: '700',
    fontSize: 16,
  },
});
