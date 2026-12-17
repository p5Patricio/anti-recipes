import type { TargetStatus } from '@anti-recipes/shared';

/**
 * Color tokens derived from the ink-brush duck-chef logo palette.
 * Dark-first: near-black surfaces, cream text, ink red primary accent,
 * and cherry-blossom pink secondary highlight.
 */
export const colors = {
  // Surfaces
  ink: '#0B0B0C',
  surface: '#161517',
  surfaceRaised: '#211F21',
  outline: '#3A3638',

  // Text
  cream: '#F2E6CF',
  creamMuted: '#B9AE9A',

  // Brand accents
  inkRed: '#BF2D28',
  inkRedLight: '#E8645B',
  blossom: '#F2A0B0',
  kraft: '#C9A27A',

  // Status colors: within target, below target, above target
  statusWithin: '#F2A0B0',
  statusBelow: '#C9A27A',
  statusAbove: '#E8645B',

  // Semantic colors
  success: '#F2A0B0',
  warning: '#E8645B',
  error: '#FF7F73',
} as const;

export type AppColors = typeof colors;

/** Maps a nutrition target status to its semantic theme color. */
export function statusColor(status: TargetStatus): string {
  switch (status) {
    case 'within':
      return colors.blossom;
    case 'below':
      return colors.kraft;
    case 'above':
      return colors.inkRedLight;
  }
}
