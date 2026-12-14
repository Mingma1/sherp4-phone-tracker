/**
 * Date helpers.
 *
 * The app records calendar dates (buy date, sell date) as YYYY-MM-DD strings.
 * "Today" must be the date in Nepal (Asia/Kathmandu, UTC+05:45), not the UTC
 * date, otherwise a purchase made after 6:15 pm local time is saved as
 * tomorrow's date.
 */

const NEPAL_TIME_ZONE = 'Asia/Kathmandu';

const nepalDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: NEPAL_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const displayDateFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

/** Today's date in Nepal as YYYY-MM-DD. */
export function todayISO(date: Date = new Date()): string {
  return nepalDateFormatter.format(date);
}

/** True when the value is a real calendar date in YYYY-MM-DD form. */
export function isValidISODate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split('-').map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

/**
 * Parse a YYYY-MM-DD string into a UTC timestamp. Calendar dates have no
 * time zone, so UTC midnight is used as a neutral reference point. This keeps
 * day arithmetic exact (Nepal has no daylight saving time).
 */
export function isoDateToTimestamp(value: string): number | null {
  if (!isValidISODate(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

/** Whole days from one calendar date to another, or null if a date is invalid. */
export function daysBetween(startISO: string, endISO: string): number | null {
  const start = isoDateToTimestamp(startISO);
  const end = isoDateToTimestamp(endISO);
  if (start === null || end === null) return null;
  return Math.round((end - start) / 86_400_000);
}

/** Human-readable date, for example "13 Dec 2026". Invalid values pass through. */
export function formatDate(value?: string): string {
  if (!value) return 'N/A';
  const timestamp = isoDateToTimestamp(value);
  if (timestamp === null) return value;
  return displayDateFormatter.format(new Date(timestamp));
}

/** Age in days of an item bought on `buyDate`, measured against today in Nepal. */
export function ageInDays(buyDate?: string, today: string = todayISO()): number | null {
  if (!buyDate) return null;
  return daysBetween(buyDate, today);
}
