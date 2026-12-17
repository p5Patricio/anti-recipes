export type TargetStatus = 'below' | 'within' | 'above';

/** Inclusive numeric range. */
export interface Range {
  readonly min: number;
  readonly max: number;
}

/**
 * Relative band around single-value targets (protein, fat, carbs) that still
 * counts as "within" the target.
 */
export const SINGLE_TARGET_TOLERANCE = 0.05;

/**
 * Creates a validated inclusive [Range].
 * Throws [RangeError] when a bound is NaN or [min] is greater than [max].
 */
export function createRange(min: number, max: number): Range {
  if (Number.isNaN(min) || Number.isNaN(max)) {
    throw new RangeError('Range bounds must not be NaN');
  }
  if (min > max) {
    throw new RangeError(`Range min (${min}) must be <= max (${max})`);
  }
  return { min, max };
}

export function rangeContains(range: Range, value: number): boolean {
  return value >= range.min && value <= range.max;
}

export function rangeMidpoint(range: Range): number {
  return (range.min + range.max) / 2;
}

export function rangeClamp(range: Range, value: number): number {
  if (value < range.min) return range.min;
  if (value > range.max) return range.max;
  return value;
}

export function rangeStatus(range: Range, value: number): TargetStatus {
  if (value < range.min) return 'below';
  if (value > range.max) return 'above';
  return 'within';
}

/**
 * Status for a single-value target: counts as 'within' inside +/- [tolerance]
 * of [target] (default +/-5%).
 */
export function singleTargetStatus(
  consumed: number,
  target: number,
  tolerance = SINGLE_TARGET_TOLERANCE,
): TargetStatus {
  return rangeStatus(
    createRange(target * (1 - tolerance), target * (1 + tolerance)),
    consumed,
  );
}
