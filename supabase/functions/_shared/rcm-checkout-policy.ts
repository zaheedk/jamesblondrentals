// Website checkout through RCM (owner decision, 17 Dec 2026). The generic RCM relay stays closed:
// these are the only writes the browser may ask for, each validated here, and anything about an
// existing reservation needs the checkout token issued to the browser that created it.
import { ownSiteUrl } from "./own-site-origin.ts";

export type Fields = Record<string, unknown>;

export const REFERENCE = /^[A-Za-z0-9_-]{6,120}$/;
const KEY = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;
const BLOCKED = new Set(["apikey", "apisecret", "signature", "method"]);
// Only the fields our own booking pages send reach RCM; anything else is dropped, so a caller cannot add RCM options we never offer.
const BOOKING_FIELDS = new Set(["reservationref", "vehiclecategoryid", "vehiclecategorytypeid", "pickuplocationid", "pickupdate", "pickuptime", "dropofflocationid", "dropoffdate", "dropofftime", "ageid", "bookingtype", "insuranceid", "extrakmsid", "campaigncode", "referralid", "foundusid", "remark", "numbertravelling", "flightin", "flightout", "arrivalpoint", "departurepoint", "areaofuseid", "emailoption", "newsletter", "transmission"]);
const CUSTOMER_FIELDS = new Set(["firstname", "lastname", "email", "phone", "mobile", "dateofbirth", "licenseno", "licenseissued", "licenseexpires", "address", "city", "state", "postcode", "countryid"]);
const scalar = (v: unknown) => v === null || typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v)) || (typeof v === "string" && v.length <= 500);
const plain = (v: unknown): v is Fields => !!v && typeof v === "object" && !Array.isArray(v);

/** Booking fields RCM receives: scalars, one flat customer record and id/qty extras. Null when anything else is sent. */
export function bookingPayload(input: unknown): Fields | null {
  if (!plain(input)) return null;
  const out: Fields = {};
  for (const [key, value] of Object.entries(input)) {
    // Prices are never taken from the browser: RCM prices the booking and only the server adds our hire rate.
    if (/rate|discount/i.test(key)) continue;
    if (!KEY.test(key) || BLOCKED.has(key.toLowerCase())) { if (key === "method") continue; return null; }
    if (key === "customer") {
      if (!plain(value) || Object.keys(value).length > 40 || !Object.entries(value).every(([k, v]) => KEY.test(k) && scalar(v))) return null;
      out.customer = Object.fromEntries(Object.entries(value).filter(([k]) => CUSTOMER_FIELDS.has(k)));
    } else if (key === "optionalfees") {
      if (!Array.isArray(value) || value.length > 50) return null;
      const fees = value.map(fee => plain(fee) && Object.keys(fee).every(k => k === "id" || k === "qty") && /^\d{1,9}$/.test(String(fee.id)) && Number.isInteger(Number(fee.qty)) && Number(fee.qty) >= 1 && Number(fee.qty) <= 99 ? { id: Number(fee.id), qty: Number(fee.qty) } : null);
      if (fees.includes(null)) return null;
      out.optionalfees = fees;
    } else if (scalar(value)) { if (BOOKING_FIELDS.has(key)) out[key] = value; }
    else return null;
  }
  if (out.bookingtype !== undefined && ![1, 2].includes(Number(out.bookingtype))) return null;
  const email = plain(out.customer) ? String(out.customer.email ?? "") : "";
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254) return null;
  return out;
}

/** Windcave may only send the customer back to our own payment page. */
export function allowedReturnUrl(value: unknown): string | null {
  try {
    const url = new URL(String(value));
    return ownSiteUrl(url) && url.pathname === "/payment" && !url.search && !url.hash ? url.toString() : null;
  } catch { return null; }
}

/** Payment amount in dollars, as RCM expects it; null when out of range. */
export function paymentAmount(value: unknown): number | null {
  const n = typeof value === "string" && /^\d{1,6}(\.\d{1,2})?$/.test(value.trim()) ? Number(value) : typeof value === "number" ? value : NaN;
  return Number.isFinite(n) && n > 0 && n <= 20000 ? Math.round(n * 100) / 100 : null;
}

export const DEPOSIT = 50;
/** Smallest online payment RCM's saved booking allows: the deposit, or what is still owing when that is less.
 *  The pickup bond is never paid online. Null when RCM's totals cannot be read, so the payment is refused. */
export function minimumPayment(results: unknown): number | null {
  if (!plain(results)) return null;
  const info = Array.isArray(results.bookinginfo) && plain(results.bookinginfo[0]) ? results.bookinginfo[0] : null;
  if (!info) return null;
  const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const totals = [num(info.totalrateafterdiscount), num(info.totalcost)].filter(n => n > 0);
  if (!totals.length) return null;
  const bondFee = Array.isArray(results.extrafees) ? results.extrafees.find(f => plain(f) && f.isbondfee === true) : null;
  const total = Math.max(Math.min(...totals) - (plain(bondFee) ? num(bondFee.fees) : 0), 0);
  const owing = total - num(info.payment);
  const due = owing > 0 ? owing : total;
  return due > 0 ? Math.round(Math.min(DEPOSIT, due) * 100) / 100 : null;
}

async function hmac(secret: string, text: string) {
  const enc = new TextEncoder(), key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(text)))].map(b => b.toString(16).padStart(2, "0")).join("");
}
export const TOKEN_HOURS = 6;
/** Proof that this browser created the reservation; lets it view and pay only that one, for a few hours. */
export async function signToken(secret: string, reference: string, now = Date.now()) {
  const expires = now + TOKEN_HOURS * 3600000;
  return `${expires}.${await hmac(secret, `rcm-checkout|${reference}|${expires}`)}`;
}
export async function verifyToken(secret: string, reference: string, token: unknown, now = Date.now()) {
  const match = /^(\d{13})\.([a-f0-9]{64})$/.exec(String(token ?? ""));
  if (!match || !REFERENCE.test(reference) || Number(match[1]) < now) return false;
  const expected = await hmac(secret, `rcm-checkout|${reference}|${match[1]}`);
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ match[2].charCodeAt(i);
  return diff === 0;
}

/** One stable row id per Windcave transaction, so its RCM payment entry can be claimed exactly once. */
export async function claimId(reference: string, transaction: string) {
  const hex = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`rcm-windcave|${reference}|${transaction}`)))].map(b => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
