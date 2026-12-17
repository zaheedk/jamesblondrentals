// Owner rule (14 Dec 2026): verify the online payment in our system first, then create the
// corresponding RCM booking and record the funds received. Booking writes are never retried
// automatically after an unclear answer: a timeout may still have created the booking.
import { normalizedName, record, records, type RecordValue } from "./broker-jb-policy.ts";
import { rcmStep2Request, type RcmQuery } from "./rcm-availability.ts";

export type RcmBooking =
  | { result: "booked"; reservationref: string; reservationno: string; at: string }
  | { result: "refused"; reason: string }          // definite: nothing exists in RCM
  | { result: "unclear"; reason: string };         // the write may exist in RCM; staff must check

async function sign(secret: string, body: string) {
  const enc = new TextEncoder(), key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(body)))].map(b => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

export async function rcmCall(payload: RecordValue, timeoutMs = 15000, send: typeof fetch = fetch): Promise<RecordValue> {
  const key = Deno.env.get("RCM_API_KEY")?.trim(), secret = Deno.env.get("RCM_API_SECRET")?.trim();
  if (!key || !secret) throw new Error("RCM credentials are not configured");
  const body = JSON.stringify(payload);
  const res = await send(`https://apis.rentalcarmanager.com/booking/v3.2/${encodeURIComponent(key)}?apikey=${encodeURIComponent(key)}`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json", signature: await sign(secret, body) }, body, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`RCM HTTP ${res.status}`);
  return record(await res.json());
}

export interface RcmCustomer { name: string; email: string; phone: string }

export type RcmAfterPaymentAction = "existing" | "create" | "manual" | "not_applicable";
/** Only new, server-marked website reservations may create an RCM booking after payment. */
export function rcmAfterPaymentAction(q: RecordValue): RcmAfterPaymentAction {
  if (record(q.rcm_booking).reservationref) return "existing";
  if (q.rcm_after_payment !== true) return "not_applicable";
  if (q.rcm_booking_failure) return "manual";
  return "create";
}

/** Notes saved on the after-payment RCM booking for staff reconciliation. */
export function websiteRcmRemark(q: RecordValue, reference: string) {
  const insurance = record(q.selected_insurance);
  const extras = records(q.selected_extras).map(x => `${x.qty ?? 1} x ${x.name}`).join(", ") || "none";
  return [`Website booking ${reference}. Payment verified by James Blond before this RCM booking was created.`, `Insurance: ${insurance.name || "Not supplied"}`, `Extras: ${extras}`, `JB rate sent to RCM: NZ$${Number(q.daily_rate || 0).toFixed(2)}/day x ${Number(q.days || 0)} days = rental NZ$${Number(q.rental || 0).toFixed(2)}; insurance NZ$${Number(insurance.total || 0).toFixed(2)}; extras NZ$${Number(q.extras_total || 0).toFixed(2)}; after-hours NZ$${Number(q.after_hours_total || 0).toFixed(2)}`, `Website total NZ$${Number(q.estimated_total || 0).toFixed(2)}`, q.flight_number ? `Flight: ${q.flight_number}` : ""].filter(Boolean).join(" | ").slice(0, 1000);
}

/** Our system's per-day hire rate for RCM: RCM applies the `dailyrate` field (verified live 14 Dec 2026, bookings 18319/18320). */
export function jbDailyRate(rental: unknown, days: unknown): number | null {
  const r = Number(rental), d = Number(days);
  return r > 0 && d > 0 ? Math.round((r / d) * 100) / 100 : null;
}

/** Insurance, kilometre option and extras the customer chose, as RCM ids from RCM's own step3 reply. */
/** `verifiedCar` is the category row from an RCM step3 reply the caller fetched moments ago for the same hire; it replaces the search here. */
export interface RcmChoice { insuranceid?: number; extrakmsid?: number; optionalfees?: { id: number; qty: number }[]; verifiedCar?: RecordValue }
export async function createRcmBooking(q: RcmQuery & { dailyrate?: number | null }, setup: RecordValue, customer: RcmCustomer, remark: string, send: typeof fetch = fetch, choice: RcmChoice = {}): Promise<RcmBooking> {
  const hire = rcmStep2Request(q, setup);
  if (!hire) return { result: "refused", reason: "Branch or driver age has no RCM mapping" };
  let car = choice.verifiedCar && normalizedName(choice.verifiedCar.vehiclecategory) === normalizedName(q.category) ? choice.verifiedCar : undefined;
  if (!car) {
    let step2: RecordValue;
    try { step2 = await rcmCall(hire, 8000, send); } catch (e) { return { result: "refused", reason: `RCM unreachable before booking (${e instanceof Error ? e.message : "error"})` }; }
    if (String(step2.status).toUpperCase() !== "OK") return { result: "refused", reason: `RCM search error: ${String(step2.error || step2.status).slice(0, 200)}` };
    car = records(record(step2.results).availablecars).find(x => normalizedName(x.vehiclecategory) === normalizedName(q.category));
  }
  if (!car) return { result: "refused", reason: `RCM did not list category ${q.category}` };
  // 2 = after-hours "place a request": RCM still takes the booking for staff approval.
  if (![1, 2].includes(Number(car.available))) return { result: "refused", reason: String(car.availablemessage || "RCM shows the category fully booked") };
  const [first, ...rest] = customer.name.trim().split(/\s+/);
  const payload = { ...hire, method: "booking", vehiclecategoryid: Number(car.vehiclecategoryid ?? car.id), vehiclecategorytypeid: Number(car.vehiclecategorytypeid) || 0, bookingtype: 2, emailoption: 0, transmission: 0, insuranceid: choice.insuranceid || 0, extrakmsid: choice.extrakmsid || 0, optionalfees: choice.optionalfees || [], ...(q.dailyrate ? { dailyrate: q.dailyrate } : {}), customer: { firstname: first, lastname: rest.join(" ") || first, email: customer.email, phone: customer.phone, mobile: customer.phone }, remark: remark.slice(0, 1000) };
  let reply: RecordValue;
  try { reply = await rcmCall(payload, 20000, send); } catch (e) { return { result: "unclear", reason: `No answer from RCM to the booking (${e instanceof Error ? e.message : "error"})` }; }
  const results = record(reply.results);
  if (String(reply.status).toUpperCase() === "OK" && results.reservationref) {
    const reservationref = String(results.reservationref);
    let reservationno = String(results.reservationno || "");
    // The five-digit RCM number is what customers and brokers are given, so read it back if the reply left it out.
    if (!reservationno) try { const info = await rcmCall({ method: "bookinginfo", reservationref }, 10000, send); reservationno = String(records(record(info.results).bookinginfo)[0]?.reservationno || ""); } catch { /* staff alert below covers it */ }
    return reservationno ? { result: "booked", reservationref, reservationno, at: new Date().toISOString() } : { result: "unclear", reason: `RCM created booking reference ${reservationref} but did not return its booking number` };
  }
  if (String(reply.status).toUpperCase() === "ERR") return { result: "refused", reason: `RCM rejected the booking: ${String(reply.error || "").slice(0, 200)}` };
  return { result: "unclear", reason: "RCM reply did not include a reservation reference" };
}

const ddmmyyyy = () => new Intl.DateTimeFormat("en-GB", { timeZone: "Pacific/Auckland", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date());

export type RcmCancellation =
  | { result: "cancelled"; at: string }
  | { result: "refused"; reason: string }   // definite: the booking still stands in RCM
  | { result: "unclear"; reason: string };  // the cancellation may exist; staff must check

/**
 * Cancels an RCM booking we created. RCM documents this as an agent-API operation, so it is
 * only wired into checkout once the owner's credentials are confirmed to support it.
 * Never retried automatically after an unclear answer: a timeout may still have cancelled it.
 */
export async function cancelRcmBooking(reservationref: string, reasonid: number, send: typeof fetch = fetch): Promise<RcmCancellation> {
  const ref = reservationref.trim();
  if (!ref || ref.length > 100) return { result: "refused", reason: "An RCM booking reference is required" };
  if (!Number.isInteger(reasonid) || reasonid <= 0) return { result: "refused", reason: "A cancellation reason ID is required" };
  let reply: RecordValue;
  try { reply = await rcmCall({ method: "cancelbooking", reservationref: ref, reasonid }, 20000, send); }
  catch (e) { return { result: "unclear", reason: `No answer from RCM to the cancellation (${e instanceof Error ? e.message : "error"})` }; }
  const status = String(reply.status).toUpperCase();
  if (status === "OK") return { result: "cancelled", at: new Date().toISOString() };
  if (status === "ERR") return { result: "refused", reason: `RCM rejected the cancellation: ${String(reply.error || "").slice(0, 200)}` };
  return { result: "unclear", reason: "RCM reply did not confirm the cancellation" };
}

/** Read-only list of the cancellation reasons RCM accepts, used to pick a reason ID. */
export async function rcmCancelReasons(send: typeof fetch = fetch): Promise<{ id: number; reason: string }[]> {
  const reply = await rcmCall({ method: "cancelreasons" }, 15000, send);
  if (String(reply.status).toUpperCase() !== "OK") return [];
  const reasons = Array.isArray(reply.results) ? reply.results : records(record(reply.results).cancelreasons);
  return reasons
    .map(r => ({ id: Number(r.id), reason: String(r.reason ?? r.name ?? "") }))
    .filter(r => Number.isInteger(r.id) && r.id > 0);
}

/** Records a payment we collected on the RCM booking. Throws when RCM does not confirm it. */
export async function recordRcmPayment(reservationref: string, p: { amount: number; method: string; transaction: string; note: string }, send: typeof fetch = fetch) {
  const reply = await rcmCall({ method: "confirmpayment", reservationref, amount: Math.round(p.amount * 100) / 100, success: true, paytype: p.method, paydate: ddmmyyyy(), supplierid: 0, transactid: p.transaction, dpstxnref: p.transaction, paysource: p.note.slice(0, 200), transtype: "Purchase" }, 20000, send);
  if (String(reply.status).toUpperCase() !== "OK") throw new Error(`RCM did not record the payment: ${String(reply.error || reply.status).slice(0, 200)}`);
}

import { bookingStaffRecipients } from "./booking-staff-recipients.ts";
/** Best-effort staff alert for RCM booking/payment problems that need a manual check. */
export async function alertRcmStaff(label: string, subject: string, lines: string[], send: typeof fetch = fetch) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return;
  try {
    await send("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": `rcm-alert-${label}`.slice(0, 250) }, body: JSON.stringify({ from: "James Blond Rentals <[REDACTED]>", to: bookingStaffRecipients(), subject, text: lines.join("\n") }) });
  } catch { /* staff can still see the booking on the desk */ }
}
