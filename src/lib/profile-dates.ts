// Dates customers type into their profile are stored as YYYY-MM-DD. A date
// field lets a year such as 0237 through, and the booking system then refuses
// the whole booking, so only sensible dates are saved or sent on.

const ISO = /^(\d{4})-(\d{2})-(\d{2})/;

function parts(iso?: string | null) {
  const m = ISO.exec(iso ?? "");
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return { year, month: m[2], day: m[3] };
}

/** Licence expiry years run from 1950 to 3000 (3000 is how a lifetime licence is recorded). */
export function isValidLicenceExpiry(iso?: string | null): boolean {
  const p = parts(iso);
  return !!p && p.year >= 1950 && p.year <= 3000;
}

export function isValidBirthDate(iso?: string | null, today = new Date()): boolean {
  const p = parts(iso);
  return !!p && p.year >= 1920 && `${p.year}-${p.month}-${p.day}` <= today.toISOString().slice(0, 10);
}

/** YYYY-MM-DD -> DD/MM/YYYY for the booking system, or "" when the saved date is not usable. */
export function licenceExpiryForBooking(iso?: string | null): string {
  const p = isValidLicenceExpiry(iso) ? parts(iso) : null;
  return p ? `${p.day}/${p.month}/${p.year}` : "";
}

export const LICENCE_EXPIRY_MESSAGE = "Please enter the licence expiry date with a full four-digit year, for example 10/01/2037.";
export const BIRTH_DATE_MESSAGE = "Please enter a valid date of birth with a full four-digit year.";
