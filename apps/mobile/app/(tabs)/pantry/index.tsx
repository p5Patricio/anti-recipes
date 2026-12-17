import React from 'react';
import { TabPlaceholder } from '../../../src/components/TabPlaceholder';
import { useT } from '../../../src/i18n';

export default function PantryTabScreen() {
  const t = useT();
  return <TabPlaceholder title={t('shellTabPantry')} />;
}
