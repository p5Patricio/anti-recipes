import { addIsoDays, type IsoDateString } from '@anti-recipes/shared';

/** Parses a decimal string (allowing comma or dot); returns null when blank or invalid. */
export function parseNumber(raw: string): number | null {
  const trimmed = raw.trim().replace(',', '.');
  if (trimmed.length === 0) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

/** Formats a number cleanly without trailing `.0` (up to 2 decimal places). */
export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 100) / 100;
  if (Object.is(rounded, -0)) return '0';
  if (Number.isInteger(rounded)) return String(rounded);
  return String(rounded);
}

/** Whole grams with thousands separators: 1200 -> "1,200". */
export function formatGrams(grams: number): string {
  const rounded = Math.round(grams);
  const digits = String(Math.abs(rounded));
  let out = rounded < 0 ? '-' : '';
  for (let i = 0; i < digits.length; i += 1) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += ',';
    out += digits[i];
  }
  return out;
}

/** Returns today's date in local time as `YYYY-MM-DD`. */
export function localTodayIso(now = new Date()): IsoDateString {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isoDateDaysFrom(base: IsoDateString, days: number): IsoDateString {
  return addIsoDays(base, days);
}

const EN_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const EN_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const ES_WEEKDAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'] as const;
const ES_MONTHS = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
] as const;

function parseIsoParts(date: IsoDateString): {
  year: number;
  month: number;
  day: number;
  dow: number;
} {
  const [y, m, d] = date.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return { year: y, month: m - 1, day: d, dow: utc.getUTCDay() };
}

/** "Mon, Oct 5" in English, "lun, 5 oct" in Spanish. */
export function formatIsoDate(date: IsoDateString, locale: string): string {
  const { month, day, dow } = parseIsoParts(date);
  if (locale.toLowerCase().startsWith('es')) {
    return `${ES_WEEKDAYS[dow]}, ${day} ${ES_MONTHS[month]}`;
  }
  return `${EN_WEEKDAYS[dow]}, ${EN_MONTHS[month]} ${day}`;
}

/** "Oct 1" in English, "1 oct" in Spanish. */
export function formatShortDate(date: IsoDateString, locale: string): string {
  const { month, day } = parseIsoParts(date);
  if (locale.toLowerCase().startsWith('es')) {
    return `${day} ${ES_MONTHS[month]}`;
  }
  return `${EN_MONTHS[month]} ${day}`;
}

/** Short weekday label for ISO weekday 1..7 (Mon..Sun). */
export function formatWeekdayShort(weekday: number, locale: string): string {
  // ISO weekday: 1=Mon..6=Sat, 7=Sun -> JS index: 1..6, 0
  const idx = weekday % 7;
  if (locale.toLowerCase().startsWith('es')) {
    return ES_WEEKDAYS[idx];
  }
  return EN_WEEKDAYS[idx];
}

/** Applies an alpha hex suffix (`0..1`) to a 6-digit `#RRGGBB` theme color token. */
export function withAlpha(hex: string, alpha: number): string {
  const clamped = Math.max(0, Math.min(1, alpha));
  const byte = Math.round(clamped * 255)
    .toString(16)
    .padStart(2, '0');
  return `${hex}${byte}`;
}
