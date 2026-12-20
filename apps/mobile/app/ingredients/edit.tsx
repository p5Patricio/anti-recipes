import React, { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { listIngredients } from '../../src/db';
import { useDb } from '../../src/db/context';
import { ScreenContainer, ScreenHeader } from '../../src/components/ui';
import { useT } from '../../src/i18n';
import { IngredientForm } from '../../src/features/recipes/components/IngredientForm';

export default function IngredientEditScreen() {
  const db = useDb();
  const router = useRouter();
  const t = useT();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' && params.id.length > 0 ? params.id : null;

  // Load initial snapshot ONCE on mount so external DB updates never reset fields.
  const [initial] = useState(() =>
    id ? listIngredients(db).find((i) => i.id === id) ?? null : null,
  );

  return (
    <ScreenContainer>
      <ScreenHeader
        title={
          initial
            ? t('recipesEditIngredientTitle')
            : t('recipesNewIngredientTitle')
        }
        onBack={() => router.back()}
      />
      <IngredientForm
        initial={initial}
        onSaved={() => router.back()}
        onDeleted={() => router.back()}
      />
    </ScreenContainer>
  );
}
