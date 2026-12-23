import { describe, expect, it } from '@jest/globals';
import {
  findToolByName,
  sameToolName,
} from '../../../src/features/recipes/toolMatching';

describe('tool name matching', () => {
  it.each([
    ["Chef's knife", 'Chef knife'],
    ['Chef\u2019s knife', 'chef knife'],
    ['Meal-prep containers', 'Meal prep containers'],
    ['Cuchillo de cocina', 'cuchillo  de COCINA'],
    [' Sart\u00e9n ', 'sarten'],
  ])('treats %s and %s as the same tool', (a, b) => {
    expect(sameToolName(a, b)).toBe(true);
  });

  it('keeps different tools apart', () => {
    expect(sameToolName('Pot with lid', 'Saucepan with lid')).toBe(false);
  });

  it('finds the existing catalog entry', () => {
    const tools = [{ id: 'a', name: 'Chef knife' }];
    expect(findToolByName(tools, "Chef's knife")?.id).toBe('a');
    expect(findToolByName(tools, 'Blender')).toBeUndefined();
  });
});
