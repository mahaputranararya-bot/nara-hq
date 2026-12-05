// Game calendar. Time is stored as a day number: day 0 = 1 January 2025 (the start date).
// Pure integer maths (no JavaScript Date), so it never depends on the player's time zone.

export interface GameDate {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

export const START_DATE: GameDate = { year: 2025, month: 1, day: 1 };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]; // prettier-ignore

export function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  return [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

// Days since 1970-01-01 for a civil date (Howard Hinnant's algorithm).
function daysFromCivil(y: number, m: number, d: number): number {
  y -= m <= 2 ? 1 : 0;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function civilFromDays(z: number): GameDate {
  z += 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp + (mp < 10 ? 3 : -9);
  return { year: y + (m <= 2 ? 1 : 0), month: m, day: d };
}

const EPOCH = daysFromCivil(START_DATE.year, START_DATE.month, START_DATE.day);

/** Day number -> calendar date. */
export function dayToDate(dayNumber: number): GameDate {
  return civilFromDays(EPOCH + dayNumber);
}

/** Calendar date -> day number. */
export function dateToDay(date: GameDate): number {
  return daysFromCivil(date.year, date.month, date.day) - EPOCH;
}

/** "1 Jan 2025" */
export function formatDate(date: GameDate): string {
  return `${date.day} ${MONTHS[date.month - 1]} ${date.year}`;
}

/** "May 2025" (for dates only known to the month); "6 May 2025" otherwise. */
export function formatDateP(date: GameDate, monthOnly?: boolean): string {
  return monthOnly ? `${MONTHS_LONG[date.month - 1]} ${date.year}` : formatDate(date);
}

/** "1 January 2025" */
export function formatDateLong(date: GameDate): string {
  return `${date.day} ${MONTHS_LONG[date.month - 1]} ${date.year}`;
}
