/**
 * Comparison key for tool names: ignores case, accents, possessives,
 * apostrophes, hyphens and extra spacing.
 */
export function normalizeToolName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['\u2019]s\b/g, '')
    .replace(/['\u2019]/g, '')
    .replace(/[-\u2010-\u2015]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sameToolName(a: string, b: string): boolean {
  return normalizeToolName(a) === normalizeToolName(b);
}

export function findToolByName<T extends { readonly name: string }>(
  tools: readonly T[],
  name: string,
): T | undefined {
  return tools.find((tool) => sameToolName(tool.name, name));
}
