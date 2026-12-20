import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import {
  exampleNutritionPlan,
  exampleWeekSchedule,
} from '@anti-recipes/shared';
import { loadBodyWeightKg, loadPlan, loadSchedule } from '../src/db';
import { useDb } from '../src/db/context';
import { ScreenContainer, ScreenHeader } from '../src/components/ui';
import { useT } from '../src/i18n';
import { TargetsForm } from '../src/features/today/components/TargetsForm';

export default function TargetsScreen() {
  const db = useDb();
  const router = useRouter();
  const t = useT();

  // One-shot load so saving or external DB updates never overwrite active form edits.
  const [initial] = useState(() => ({
    plan: loadPlan(db) ?? exampleNutritionPlan(),
    schedule: loadSchedule(db) ?? exampleWeekSchedule(),
    weightKg: loadBodyWeightKg(db),
  }));

  return (
    <ScreenContainer>
      <ScreenHeader title={t('targetsTitle')} onBack={() => router.back()} />
      <TargetsForm
        initialPlan={initial.plan}
        initialSchedule={initial.schedule}
        initialWeightKg={initial.weightKg}
      />
    </ScreenContainer>
  );
}
