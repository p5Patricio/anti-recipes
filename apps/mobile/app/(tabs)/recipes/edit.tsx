import React, { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { getRecipeDetail } from '../../../src/db';
import { useDb } from '../../../src/db/context';
import {
  EmptyState,
  ScreenContainer,
  ScreenHeader,
} from '../../../src/components/ui';
import { useT } from '../../../src/i18n';
import { RecipeEditorForm } from '../../../src/features/recipes/components/RecipeEditorForm';

export default function RecipeEditScreen() {
  const db = useDb();
  const router = useRouter();
  const t = useT();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' && params.id.length > 0 ? params.id : null;

  // Load initial snapshot ONCE on mount so external DB updates never reset fields.
  const [initial] = useState(() => (id ? getRecipeDetail(db, id) : null));
  const missing = id !== null && initial === null;

  return (
    <ScreenContainer>
      <ScreenHeader
        title={id ? t('recipesEditRecipeTitle') : t('recipesNewRecipeTitle')}
        onBack={() => router.back()}
      />
      {missing ? (
        <EmptyState title={t('recipesRecipeMissing')} />
      ) : (
        <RecipeEditorForm
          initial={initial}
          onSaved={() => router.back()}
          onDeleted={() => router.replace('/recipes' as never)}
        />
      )}
    </ScreenContainer>
  );
}
