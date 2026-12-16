// Calendar-date helpers. Onboarding deadlines are whole days, so every date is stored as
// midnight UTC of its calendar day, and "today" means today in Japan.

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Parses "YYYY-MM-DD" into midnight UTC of that day. Throws on anything else, including impossible dates. */
export function parseDateOnly(value: string): Date {
  const m = ISO_DATE.exec(value);
  if (!m) throw new Error(`Invalid date "${value}", expected YYYY-MM-DD`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) {
    throw new Error(`Invalid date "${value}"`);
  }
  return date;
}

/** Formats a date as "YYYY-MM-DD" (its UTC calendar day). */
export function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Returns a new date `days` calendar days after `date` (negative goes back). */
export function addDays(date: Date, days: number): Date {
  const result = new Date(date.getTime());
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

/** Today's calendar date in Japan (Asia/Tokyo), as midnight UTC. */
export function todayInJapan(now: Date = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now); // en-CA formats as YYYY-MM-DD
  return parseDateOnly(parts);
}
