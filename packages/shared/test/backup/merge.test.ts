import { describe, expect, it } from 'vitest';
import { mergeRows } from '../../src/backup/merge';

interface TestRow {
  id: string;
  updatedAt: number;
  deletedAt: number | null;
  name: string;
}

describe('mergeRows', () => {
  it('inserts rows absent locally', () => {
    const incoming: TestRow[] = [
      { id: 'id-1', updatedAt: 1000, deletedAt: null, name: 'Chicken' },
    ];
    const { upserts } = mergeRows([], incoming);
    expect(upserts).toEqual(incoming);
  });

  it('keeps a newer local edit over an older incoming row', () => {
    const local: TestRow[] = [
      { id: 'id-1', updatedAt: 2000, deletedAt: null, name: 'Local newer' },
    ];
    const incoming: TestRow[] = [
      { id: 'id-1', updatedAt: 1000, deletedAt: null, name: 'Incoming older' },
    ];
    const { upserts } = mergeRows(local, incoming);
    expect(upserts).toEqual([]);
  });

  it('does not overwrite when updatedAt is equal', () => {
    const local: TestRow[] = [
      { id: 'id-1', updatedAt: 2000, deletedAt: null, name: 'Local' },
    ];
    const incoming: TestRow[] = [
      { id: 'id-1', updatedAt: 2000, deletedAt: null, name: 'Incoming' },
    ];
    const { upserts } = mergeRows(local, incoming);
    expect(upserts).toEqual([]);
  });

  it('applies a newer incoming live edit over an older local row', () => {
    const local: TestRow[] = [
      { id: 'id-1', updatedAt: 1000, deletedAt: null, name: 'Old' },
    ];
    const incoming: TestRow[] = [
      { id: 'id-1', updatedAt: 2000, deletedAt: null, name: 'New' },
    ];
    const { upserts } = mergeRows(local, incoming);
    expect(upserts).toEqual(incoming);
  });

  it('applies a newer incoming tombstone over an older local live row', () => {
    const local: TestRow[] = [
      { id: 'id-1', updatedAt: 1000, deletedAt: null, name: 'Live' },
    ];
    const incoming: TestRow[] = [
      { id: 'id-1', updatedAt: 2000, deletedAt: 2000, name: 'Live' },
    ];
    const { upserts } = mergeRows(local, incoming);
    expect(upserts).toEqual(incoming);
  });

  it('never replaces a newer local tombstone with an older incoming live row', () => {
    const local: TestRow[] = [
      { id: 'id-1', updatedAt: 3000, deletedAt: 3000, name: 'Deleted locally' },
    ];
    const incoming: TestRow[] = [
      { id: 'id-1', updatedAt: 2000, deletedAt: null, name: 'Stale live row' },
    ];
    const { upserts } = mergeRows(local, incoming);
    expect(upserts).toEqual([]);
  });
});
