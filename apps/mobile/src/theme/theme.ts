import { colors } from './colors';

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

export const typography = {
  title: { fontSize: 22, fontWeight: '700' as const, color: colors.cream },
  heading: { fontSize: 18, fontWeight: '700' as const, color: colors.cream },
  subheading: { fontSize: 15, fontWeight: '600' as const, color: colors.cream },
  body: { fontSize: 14, fontWeight: '400' as const, color: colors.cream },
  caption: { fontSize: 12, fontWeight: '500' as const, color: colors.creamMuted },
} as const;

export const theme = {
  colors,
  spacing,
  radius,
  typography,
} as const;

export type AppTheme = typeof theme;
