/** Relative deviation above which a measured yield is worth flagging. */
export const YIELD_DEVIATION_THRESHOLD = 0.1;

/** Cooked / raw weight ratio, or null while either weight is not positive. */
export function measuredYieldFactor(
  rawG: number,
  cookedG: number,
): number | null {
  return rawG > 0 && cookedG > 0 ? cookedG / rawG : null;
}

/** Relative difference `|measured - expected| / expected` (0.1 means 10%). */
export function yieldDeviation(measured: number, expected: number): number {
  return Math.abs(measured - expected) / expected;
}

/**
 * True when the measured yield differs from the recipe's expected yield by
 * strictly more than [threshold] (with a tolerance for floating point noise).
 */
export function yieldDeviates(
  measured: number,
  expected: number,
  threshold = YIELD_DEVIATION_THRESHOLD,
): boolean {
  return (
    expected > 0 && yieldDeviation(measured, expected) > threshold + 1e-9
  );
}
