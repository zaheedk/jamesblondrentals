const NZ_TIME_ZONE = "Pacific/Auckland";

const formatter = new Intl.DateTimeFormat("en-US", {
  timeZone: NZ_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function parts(value: Date | string) {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error("Invalid date");
  const entries = formatter.formatToParts(date).map((part) => [part.type, part.value]);
  return Object.fromEntries(entries) as Record<string, string>;
}

export function nzDateKey(value: Date | string): string {
  const p = parts(value);
  return `${p.year}-${p.month}-${p.day}`;
}

export function nzTodayKey(now = new Date()): string {
  return nzDateKey(now);
}

export function shiftDateKey(key: string, days: number): string {
  const time = Date.parse(`${key}T00:00:00Z`);
  if (!Number.isFinite(time)) throw new Error("Invalid calendar date");
  return new Date(time + days * 86400000).toISOString().slice(0, 10);
}

export function dayDifference(from: string, to: string): number {
  return Math.round((Date.parse(`${from}T00:00:00Z`) - Date.parse(`${to}T00:00:00Z`)) / 86400000);
}

export function isoToNzDateTimeLocal(value: string): string {
  const p = parts(value);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** Convert an NZ wall-clock value to UTC, including daylight-saving changes. */
export function nzDateTimeToIso(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) throw new Error("Enter a valid New Zealand date and time");
  const [, year, month, day, hour, minute] = match;
  const desired = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute));
  let guess = desired;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const p = parts(new Date(guess));
    const observed = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute));
    const next = desired - (observed - guess);
    if (next === guess) break;
    guess = next;
  }
  if (isoToNzDateTimeLocal(new Date(guess).toISOString()) !== value) {
    throw new Error("That New Zealand local time does not exist");
  }
  return new Date(guess).toISOString();
}
