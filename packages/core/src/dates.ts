/**
 * Date helpers. All dates are calendar dates in UTC, written as ISO strings
 * ("YYYY-MM-DD"). Months are written as "YYYY-MM".
 */

export type ISODate = string;
export type ISOMonth = string;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseISODate(value: ISODate): Date {
  const m = ISO_DATE.exec(value);
  if (!m) throw new Error(`Invalid ISO date: ${value}`);
  const [, y, mo, d] = m;
  const date = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d)));
  if (
    date.getUTCFullYear() !== Number(y) ||
    date.getUTCMonth() !== Number(mo) - 1 ||
    date.getUTCDate() !== Number(d)
  ) {
    throw new Error(`Invalid calendar date: ${value}`);
  }
  return date;
}

export function toISODate(date: Date): ISODate {
  return date.toISOString().slice(0, 10);
}

export function toISOMonth(date: Date): ISOMonth {
  return date.toISOString().slice(0, 7);
}

/** Adds calendar months, clamping the day to the last day of the target month. */
export function addMonths(date: Date, months: number): Date {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + months;
  const targetYear = y + Math.floor(m / 12);
  const targetMonth = ((m % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const day = Math.min(date.getUTCDate(), lastDay);
  return new Date(Date.UTC(targetYear, targetMonth, day));
}

/** Whole months from `from` to `to` (negative if `to` is earlier). */
export function monthsBetween(from: Date, to: Date): number {
  let months =
    (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + (to.getUTCMonth() - from.getUTCMonth());
  if (months > 0 && to.getUTCDate() < from.getUTCDate()) months -= 1;
  if (months < 0 && to.getUTCDate() > from.getUTCDate()) months += 1;
  return months;
}

export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}

export function isBefore(a: Date, b: Date): boolean {
  return a.getTime() < b.getTime();
}
