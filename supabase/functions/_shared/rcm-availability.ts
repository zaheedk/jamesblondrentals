// RCM is the only availability authority for search and booking (owner rule, 17 Dec 2026).
// RCM available => offer/book even over our own holds. RCM fully booked => refuse. RCM unreachable => our records only.
import { normalizedName, record, records, type RecordValue } from "./broker-jb-policy.ts";
import { bookingStaffRecipients } from "./booking-staff-recipients.ts";

export type RcmCheck = { result: "available" | "unavailable" | "unchecked"; reason: string; checked_at: string };
export interface RcmQuery { branch: string; pickup: string; dropoff: string; age: number; category: string; dropoff_branch?: string }

const BRANCH_LOCATIONS: Record<string, string> = { AKL: "West Auckland - Kelston", AAP: "Auckland Airport", CAP: "Christchurch Airport", CHC: "Christchurch Central", HML: "Hamilton", WLG: "Wellington CBD", WLGAP: "Wellington Airport" };
const apiDate = (v: string) => `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}`;

/** Builds the RCM step2 request from saved RCM setup ids; null when the booking can't be mapped. */
export function rcmStep2Request(q: RcmQuery, setup: RecordValue): RecordValue | null {
  const loc = records(setup.locations).find(x => normalizedName(x.location) === normalizedName(BRANCH_LOCATIONS[q.branch]));
  const ages = records(setup.driverages).filter(x => Number(x.driverage) <= q.age).sort((a, b) => Number(b.driverage) - Number(a.driverage));
  const back = q.dropoff_branch && q.dropoff_branch !== q.branch ? records(setup.locations).find(x => normalizedName(x.location) === normalizedName(BRANCH_LOCATIONS[q.dropoff_branch!])) : loc;
  if (!loc || !back || !ages[0]) return null;
  return { method: "step2", vehiclecategorytypeid: 0, pickuplocationid: Number(loc.id), dropofflocationid: Number(back.id), pickupdate: apiDate(q.pickup), pickuptime: q.pickup.slice(11, 16), dropoffdate: apiDate(q.dropoff), dropofftime: q.dropoff.slice(11, 16), ageid: Number(ages[0].id) };
}

/** Interprets an RCM step2 reply for one category. Only a clear "not available" refuses. */
export function interpretRcmStep2(reply: unknown, category: string): Omit<RcmCheck, "checked_at"> {
  const r = record(reply);
  if (String(r.status).toUpperCase() !== "OK") return { result: "unchecked", reason: `RCM replied with an error: ${String(r.error || r.status || "unknown").slice(0, 200)}` };
  const car = records(record(r.results).availablecars).find(x => normalizedName(x.vehiclecategory) === normalizedName(category));
  if (!car) return { result: "unchecked", reason: `RCM did not list category ${category}` };
  // available 2 = "Might be available - after hours needs approval": stock exists, so it is not a refusal.
  if (Number(car.available) === 2) return { result: "available", reason: String(car.availablemessage || "RCM shows the category available on request") };
  return Number(car.available) === 1 ? { result: "available", reason: "RCM shows the category available" } : { result: "unavailable", reason: String(car.availablemessage || "RCM shows the category fully booked") };
}

async function sign(secret: string, body: string) {
  const enc = new TextEncoder(), key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(body)))].map(b => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

export async function checkRcmAvailability(q: RcmQuery, setup: RecordValue, send: typeof fetch = fetch): Promise<RcmCheck> {
  const checked_at = new Date().toISOString();
  const key = Deno.env.get("RCM_API_KEY")?.trim(), secret = Deno.env.get("RCM_API_SECRET")?.trim();
  if (!key || !secret) return { result: "unchecked", reason: "RCM credentials are not configured", checked_at };
  const request = rcmStep2Request(q, setup);
  if (!request) return { result: "unchecked", reason: "Branch or driver age has no RCM mapping", checked_at };
  const body = JSON.stringify(request);
  try {
    const res = await send(`https://apis.rentalcarmanager.com/booking/v3.2/${encodeURIComponent(key)}?apikey=${encodeURIComponent(key)}`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json", signature: await sign(secret, body) }, body, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return { result: "unchecked", reason: `RCM unreachable (HTTP ${res.status})`, checked_at };
    return { ...interpretRcmStep2(await res.json(), q.category), checked_at };
  } catch (e) {
    return { result: "unchecked", reason: `RCM unreachable (${e instanceof Error ? e.name : "error"})`, checked_at };
  }
}

/** Fetch one fresh step2 reply for all categories; availability must never use the photo cache. */
export async function rcmSearchSnapshot(q: Omit<RcmQuery, "category">, setup: RecordValue, send: typeof fetch = fetch): Promise<unknown> {
  const key = Deno.env.get("RCM_API_KEY")?.trim(), secret = Deno.env.get("RCM_API_SECRET")?.trim();
  const request = rcmStep2Request({ ...q, category: "" }, setup);
  if (!key || !secret || !request) return null;
  try {
    const body = JSON.stringify(request);
    const res = await send(`https://apis.rentalcarmanager.com/booking/v3.2/${encodeURIComponent(key)}?apikey=${encodeURIComponent(key)}`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json", signature: await sign(secret, body) }, body, signal: AbortSignal.timeout(8000) });
    return res.ok ? await res.json() : null;
  } catch { return null; }
}

/**
 * RCM alone decides availability (owner rule, 17 Dec 2026): a priced category with a usable unit (`stock`) is offered
 * whenever a fresh RCM reply confirms it, even when our own records hold every unit.
 */
export function applyRcmSearch<T extends { category: string; count: number; stock?: number; available?: boolean; next_available_date?: string; unavailable_message?: string }>(rows: T[], reply: unknown, includeUnavailable: boolean) {
  const cars = records(record(record(reply).results).availablecars);
  const checked_at = new Date().toISOString();
  return rows.map(row => {
    const check = { ...interpretRcmStep2(reply, row.category), checked_at };
    const car = cars.find(car => normalizedName(car.vehiclecategory) === normalizedName(row.category));
    const raw = String(car?.imageurl || "").trim(), url = raw.startsWith("//") ? `https:${raw}` : raw;
    return { ...row, image_url: /^https:\/\//i.test(url) ? url : undefined, rcm_check: check,
      ...(check.result === "available" && !row.unavailable_message && (row.stock ?? row.count) > 0 ? { available: true, count: Math.max(row.count, 1) } : {}),
      ...(check.result !== "available" ? { available: false, count: 0, next_available_date: undefined, unavailable_message: check.result === "unchecked" ? "Availability could not be confirmed. Please try again or call us." : "Unavailable for these dates" } : {}) };
  }).filter(row => includeUnavailable || row.rcm_check.result === "available");
}

/**
 * Replaces locally-suggested next dates with the earliest one RCM confirms for the same hire length.
 * One RCM reply per shifted start serves every category; a date RCM has not confirmed is never shown.
 */
export async function confirmNextDates<T extends { category: string; available?: boolean; next_available_date?: string; next_available_offsets?: number[]; rcm_check: RcmCheck }>(
  rows: T[], snapshot: (offset: number) => Promise<unknown>, dateFor: (offset: number) => string, opts: { batch?: number; budgetMs?: number } = {}) {
  const pending = new Map<string, number[]>(), found = new Map<string, string>();
  // "unchecked" means RCM did not answer the main search, so later dates cannot be confirmed either.
  for (const row of rows) if (row.available === false && row.rcm_check.result !== "unchecked" && row.next_available_offsets?.length) pending.set(row.category, [...row.next_available_offsets].sort((a, b) => a - b));
  const deadline = Date.now() + (opts.budgetMs ?? 10000);
  while (pending.size && Date.now() < deadline) {
    const offsets = [...new Set([...pending.values()].flat())].sort((a, b) => a - b).slice(0, opts.batch ?? 5);
    const replies = await Promise.all(offsets.map(offset => snapshot(offset).catch(() => null)));
    offsets.forEach((offset, i) => {
      for (const [category, list] of pending) if (list.includes(offset) && interpretRcmStep2(replies[i], category).result === "available") { found.set(category, dateFor(offset)); pending.delete(category); }
    });
    for (const [category, list] of pending) { const rest = list.filter(o => !offsets.includes(o)); if (rest.length) pending.set(category, rest); else pending.delete(category); }
  }
  return rows.map(({ next_available_offsets: _offsets, ...row }) => ({ ...row, next_available_date: found.get(row.category) }));
}

/** Fast search reply: never carries an unconfirmed date; flags rows whose later dates RCM can still be asked about. */
export function withoutNextDates<T extends { available?: boolean; next_available_date?: string; next_available_offsets?: number[]; rcm_check: RcmCheck }>(rows: T[]) {
  return rows.map(({ next_available_offsets: offsets, ...row }) => ({ ...row, next_available_date: undefined, next_date_pending: row.available === false && row.rcm_check.result !== "unchecked" && !!offsets?.length }));
}

const imageCache = new Map<string, { at: number; images: Record<string, string> }>();
/** Category photos RCM returns in step2 (imageurl), keyed by normalised category name; empty when RCM is unavailable. */
export async function rcmCategoryImages(q: Omit<RcmQuery, "category">, setup: RecordValue, send: typeof fetch = fetch): Promise<Record<string, string>> {
  const key = Deno.env.get("RCM_API_KEY")?.trim(), secret = Deno.env.get("RCM_API_SECRET")?.trim();
  const request = rcmStep2Request({ ...q, category: "" }, setup);
  if (!key || !secret || !request) return {};
  const cacheKey = JSON.stringify(request), hit = imageCache.get(cacheKey);
  if (hit && Date.now() - hit.at < 3600_000) return hit.images;
  try {
    const body = JSON.stringify(request);
    const res = await send(`https://apis.rentalcarmanager.com/booking/v3.2/${encodeURIComponent(key)}?apikey=${encodeURIComponent(key)}`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json", signature: await sign(secret, body) }, body, signal: AbortSignal.timeout(5000) });
    if (!res.ok) return {};
    const images: Record<string, string> = {};
    for (const car of records(record(record(await res.json()).results).availablecars)) {
      const raw = String(car.imageurl || "").trim(), url = raw.startsWith("//") ? `https:${raw}` : raw;
      if (/^https:\/\//i.test(url)) images[normalizedName(car.vehiclecategory)] = url;
    }
    imageCache.set(cacheKey, { at: Date.now(), images });
    return images;
  } catch { return {}; }
}

/** Staff alert for bookings confirmed without an RCM answer; best effort, never blocks the booking. */
export async function alertUncheckedBooking(label: string, details: string[], check: RcmCheck, send: typeof fetch = fetch) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key || check.result !== "unchecked") return;
  try {
    await send("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": `rcm-unchecked-${label}`.slice(0, 250) }, body: JSON.stringify({
      from: "James Blond Rentals <info@jamesblond.co.nz>", to: bookingStaffRecipients(), subject: `Check RCM availability — ${label}`,
      text: ["This booking was confirmed in our system without an RCM availability answer. Please check RCM and block the vehicle.", `Reason: ${check.reason}`, "", ...details].join("\n") }) });
  } catch { /* staff can still see the booking on the desk */ }
}
