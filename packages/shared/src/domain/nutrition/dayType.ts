export const DAY_TYPES = ['training', 'rest'] as const;
export type DayType = (typeof DAY_TYPES)[number];

/** ISO weekday: 1 = Monday .. 7 = Sunday. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const WEEKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 7] as const;

/** Calendar date formatted as YYYY-MM-DD. */
export type IsoDateString = string;

const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Returns the ISO weekday (1 = Monday .. 7 = Sunday).
 *
 * For YYYY-MM-DD strings, the weekday is computed purely from the calendar
 * date with no local timezone offset. For [Date] inputs, the local calendar
 * weekday is used (matching Dart's `date.toLocal().weekday`).
 */
export function isoWeekday(date: IsoDateString | Date): Weekday {
  if (typeof date === 'string') {
    const match = ISO_DATE_REGEX.exec(date);
    if (!match) {
      throw new RangeError(`Expected YYYY-MM-DD date string, got "${date}"`);
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const utc = new Date(Date.UTC(year, month - 1, day));
    if (
      utc.getUTCFullYear() !== year ||
      utc.getUTCMonth() !== month - 1 ||
      utc.getUTCDate() !== day
    ) {
      throw new RangeError(`Invalid calendar date "${date}"`);
    }
    const dow = utc.getUTCDay();
    return (dow === 0 ? 7 : dow) as Weekday;
  }

  if (Number.isNaN(date.getTime())) {
    throw new RangeError('Invalid Date');
  }
  const dow = date.getDay();
  return (dow === 0 ? 7 : dow) as Weekday;
}

/** Adds [days] calendar days to a YYYY-MM-DD string. */
export function addIsoDays(date: IsoDateString, days: number): IsoDateString {
  const match = ISO_DATE_REGEX.exec(date);
  if (!match) {
    throw new RangeError(`Expected YYYY-MM-DD date string, got "${date}"`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  const y = String(utc.getUTCFullYear()).padStart(4, '0');
  const m = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utc.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
