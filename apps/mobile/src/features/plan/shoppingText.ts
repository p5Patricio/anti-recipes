import type { ShoppingItem, ShoppingList } from '@anti-recipes/shared';
import type { TFunction } from 'i18next';
import { formatGrams } from '../../lib/format';

export function shoppingCategoryLabel(t: TFunction, category: string): string {
  switch (category.toLowerCase()) {
    case '':
    case 'other':
      return t('plannerCategoryOther');
    case 'protein':
      return t('plannerCategoryProtein');
    case 'carb':
      return t('plannerCategoryCarb');
    case 'vegetable':
      return t('plannerCategoryVegetable');
    case 'fruit':
      return t('plannerCategoryFruit');
    case 'fat':
      return t('plannerCategoryFat');
    default:
      return category[0].toUpperCase() + category.slice(1);
  }
}

export function shoppingChecklistLine(t: TFunction, item: ShoppingItem): string {
  const grams = formatGrams(item.totalG);
  if (item.servingCount === null || item.servingG === null) {
    return t('plannerChecklistLine', { grams, name: item.name });
  }
  return t('plannerChecklistLineWithUnits', {
    grams,
    name: item.name,
    count: item.servingCount,
    serving: formatGrams(item.servingG),
  });
}

export function shoppingListText(
  t: TFunction,
  list: ShoppingList,
  title?: string,
): string {
  const out: string[] = [];
  if (title) out.push(title);
  for (const [category, items] of Object.entries(list.byCategory)) {
    if (out.length > 0) out.push('');
    out.push(shoppingCategoryLabel(t, category));
    for (const item of items) {
      out.push(shoppingChecklistLine(t, item));
    }
  }
  return out.join('\n');
}
