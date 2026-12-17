import React from 'react';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import { i18n, setLocaleOverride } from '../../../src/i18n';
import { createTestDb, type TestDbHandle } from '../../db/helpers';
import { listTools, seedDatabase } from '../../../src/db';
import { DatabaseProvider } from '../../../src/db/context';
import ToolsScreen from '../../../app/tools/index';
import ToolEditScreen from '../../../app/tools/edit';

const mockPush = jest.fn();
const mockBack = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack }),
  useLocalSearchParams: () => mockParams,
  Stack: { Screen: () => null },
}));

jest.mock('../../../src/lib/images', () => ({
  pickAndStoreImage: jest.fn(async () => 'file:///docs/images/tool.jpg'),
}));

describe('Tools library and editor', () => {
  let handle: TestDbHandle;

  beforeEach(async () => {
    handle = createTestDb();
    seedDatabase(handle.db);
    await setLocaleOverride('en');
    mockPush.mockReset();
    mockBack.mockReset();
    mockParams = {};
  });

  afterEach(() => {
    handle.close();
  });

  function wrap(ui: React.ReactElement) {
    return (
      <I18nextProvider i18n={i18n}>
        <DatabaseProvider db={handle.db}>{ui}</DatabaseProvider>
      </I18nextProvider>
    );
  }

  it('lists seeded tools and creates/deletes a tool', async () => {
    const { unmount } = await render(wrap(<ToolsScreen />));
    expect(screen.getByText('Oven')).toBeTruthy();
    await unmount();

    const { unmount: unmountCreate } = await render(wrap(<ToolEditScreen />));
    await fireEvent.changeText(screen.getByTestId('tool-name'), 'Dutch oven');
    await fireEvent.press(screen.getByTestId('save-tool'));
    expect(mockBack).toHaveBeenCalled();
    const created = listTools(handle.db).find((t) => t.name === 'Dutch oven');
    expect(created).toBeDefined();
    await unmountCreate();

    mockParams = { id: created!.id };
    await render(wrap(<ToolEditScreen />));
    await fireEvent.press(screen.getByTestId('delete-tool'));
    await fireEvent.press(screen.getByTestId('confirm-delete'));
    expect(listTools(handle.db).find((t) => t.id === created!.id)).toBeUndefined();
  });
});
