import React, { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { listTools } from '../../src/db';
import { useDb } from '../../src/db/context';
import { ScreenContainer, ScreenHeader } from '../../src/components/ui';
import { useT } from '../../src/i18n';
import { ToolForm } from '../../src/features/recipes/components/ToolForm';

export default function ToolEditScreen() {
  const db = useDb();
  const router = useRouter();
  const t = useT();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' && params.id.length > 0 ? params.id : null;

  const [initial] = useState(() =>
    id ? listTools(db).find((tool) => tool.id === id) ?? null : null,
  );

  return (
    <ScreenContainer>
      <ScreenHeader
        title={initial ? t('recipesEditToolTitle') : t('recipesNewToolTitle')}
        onBack={() => router.back()}
      />
      <ToolForm
        initial={initial}
        onSaved={() => router.back()}
        onDeleted={() => router.back()}
      />
    </ScreenContainer>
  );
}
