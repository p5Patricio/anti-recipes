import type { BatchPlan } from './batchPlan';

/** One ingredient to buy, summed over every planned recipe and fresh addition. */
export interface ShoppingItem {
  readonly ingredientId: string;
  readonly name: string;
  readonly category: string;
  readonly totalG: number;
  /** Typical weight of one unit (an egg), when known. */
  readonly servingG: number | null;
  /** Whole units to buy; null while [servingG] is unknown. */
  readonly servingCount: number | null;
}

/**
 * All ingredients of a plan, grouped by category.
 *
 * Raw ingredients have no pantry stock, so nothing is subtracted: leftovers
 * are cooked food and were already deducted from what gets cooked.
 */
export interface ShoppingList {
  /** Sorted by category, then name. */
  readonly items: readonly ShoppingItem[];
  readonly isEmpty: boolean;
  /**
   * Items per category, categories in sorted order. The key is the raw
   * ingredient category (empty when none); presentation localizes it.
   */
  readonly byCategory: Readonly<Record<string, readonly ShoppingItem[]>>;
}

function compareStrings(a: string, b: string): number {
  const la = a.toLowerCase();
  const lb = b.toLowerCase();
  if (la < lb) return -1;
  if (la > lb) return 1;
  return 0;
}

function computeServingCount(
  totalG: number,
  servingG: number | null,
): number | null {
  if (servingG === null || !(servingG > 0)) return null;
  return Math.ceil(totalG / servingG - 1e-9);
}

/** Aggregates the scaled recipe lines and fresh additions of [plan]. */
export function buildShoppingList(plan: BatchPlan): ShoppingList {
  const totals = new Map<
    string,
    {
      ingredientId: string;
      name: string;
      category: string;
      totalG: number;
      servingG: number | null;
    }
  >();

  const add = (
    id: string,
    name: string,
    category: string,
    grams: number,
    servingG: number | null | undefined,
  ): void => {
    if (!(grams > 0)) return;
    const existing = totals.get(id);
    totals.set(id, {
      ingredientId: id,
      name,
      category,
      totalG: (existing?.totalG ?? 0) + grams,
      servingG: servingG ?? existing?.servingG ?? null,
    });
  };

  for (const r of plan.recipes) {
    for (const l of r.lines) {
      add(l.ingredientId, l.name, l.category, l.rawG, l.servingG);
    }
  }
  for (const f of plan.fresh) {
    const a = f.addition;
    add(a.ingredientId, a.name, a.category, f.totalG, a.servingG);
  }

  const items: ShoppingItem[] = [...totals.values()]
    .map((entry) => ({
      ...entry,
      servingCount: computeServingCount(entry.totalG, entry.servingG),
    }))
    .sort((a, b) => {
      const byCat = compareStrings(a.category, b.category);
      return byCat !== 0 ? byCat : compareStrings(a.name, b.name);
    });

  const byCategory: Record<string, ShoppingItem[]> = {};
  for (const item of items) {
    if (!byCategory[item.category]) {
      byCategory[item.category] = [];
    }
    byCategory[item.category].push(item);
  }

  return {
    items,
    isEmpty: items.length === 0,
    byCategory,
  };
}
