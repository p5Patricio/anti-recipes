import { describe, expect, it, jest } from '@jest/globals';

const mockLaunchImageLibraryAsync = jest.fn();
const mockDirCreate = jest.fn();
const mockFileCopy = jest.fn();

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: (...args: unknown[]) =>
    mockLaunchImageLibraryAsync(...args),
}));

jest.mock('expo-file-system', () => {
  const joinUri = (parts: unknown[]) =>
    parts
      .map((p) => (typeof p === 'string' ? p : (p as { uri: string }).uri))
      .map((s, i) =>
        i === 0 ? s.replace(/\/+$/, '') : s.replace(/^\/+/, ''),
      )
      .join('/');

  class MockDirectory {
    uri: string;
    exists = false;
    constructor(...parts: unknown[]) {
      this.uri = joinUri(parts);
    }
    create(opts?: unknown) {
      mockDirCreate(this.uri, opts);
      this.exists = true;
    }
  }
  class MockFile {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = joinUri(parts);
    }
    get extension(): string {
      const m = this.uri.match(/\.[a-zA-Z0-9]+$/);
      return m ? m[0] : '';
    }
    copy(dest: MockFile) {
      mockFileCopy(this.uri, dest.uri);
    }
  }
  return {
    Paths: { document: new MockDirectory('file:///app-docs') },
    Directory: MockDirectory,
    File: MockFile,
  };
});

import { pickAndStoreImage } from '../../../src/lib/images';

describe('pickAndStoreImage', () => {
  it('returns null when user cancels picker', async () => {
    mockLaunchImageLibraryAsync.mockResolvedValueOnce({
      canceled: true,
      assets: [],
    } as never);
    const result = await pickAndStoreImage();
    expect(result).toBeNull();
  });

  it('copies picked image into document images directory and returns stored uri', async () => {
    mockLaunchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'file:///cache/photo.png' }],
    } as never);

    const uri = await pickAndStoreImage();
    expect(uri).not.toBeNull();
    expect(uri).toMatch(/^file:\/+app-docs\/images\/[0-9a-f-]+\.png$/);
    expect(mockDirCreate).toHaveBeenCalled();
    expect(mockFileCopy).toHaveBeenCalledWith('file:///cache/photo.png', uri);
  });
});
