import React from 'react';
import { TabPlaceholder } from '../../../src/components/TabPlaceholder';
import { useT } from '../../../src/i18n';

export default function TodayTabScreen() {
  const t = useT();
  return <TabPlaceholder title={t('shellTabToday')} />;
}
