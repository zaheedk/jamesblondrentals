import { customerBookingNumber } from '../_shared/customer-booking-number.ts';
import { createClient } from "npm:@supabase/supabase-js@2";
import { quoteSchema } from "./booking-policy.ts";
import { matchingVehicles, normaliseHireDates, nzDate, resolveLocation } from "./availability.ts";
import { BOOKING_CATEGORY_ORDER } from "../_shared/booking-category-order.ts";
import { pickupRentalBalance } from "../_shared/voice-payment-policy.ts";
import { checkPhoneBooking as checkRcmPhoneBooking, sendEmail } from "./phone-booking.ts";

type RcmCall = (method: string, payload: Record<string, unknown>) => Promise<any>;
export type InterimCall = (body: Record<string, unknown>) => Promise<any>;
type Mailer = (to: string, subject: string, text: string, key: string) => Promise<string>;
type Search = { branch: string; pickup: string; dropoff: string; age: number; group: string };
type Quote = {
  category: string; vehicle_type: string; days: number; daily_rate: number; rental: number;
  bond: number; count: number; class2: boolean; mileage: { allowance: string; per_km: number };
  insurance: { id: string; name: string; daily: number; total: number; excess: number; default: boolean }[];
  pricing_note: string;
};

const SITE = "https://www.jamesblond.co.nz";
const BRANCHES = [
  { id: 1, location: "West Auckland", code: "AKL" },
  { id: 7, location: "Auckland Airport", code: "AAP" },
  { id: 9, location: "Christchurch Airport", code: "CAP" },
  { id: 16, location: "Christchurch Central", code: "CHC" },
  { id: 11, location: "Wellington CBD", code: "WLG" },
  { id: 13, location: "Wellington Airport", code: "WLGAP" },
  { id: 17, location: "Hamilton", code: "HML" },
];
const TYPE_IDS: Record<string, number> = { Car: 1, "People Mover": 4, "Standard Van": 11, "Jumbo Van": 24, Truck: 12, UTE: 10, TRAILER: 13 };

function dbClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("Phone booking storage is not configured");
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function interimRequest(body: Record<string, unknown>): Promise<any> {
  const base = Deno.env.get("SUPABASE_URL");
  if (!base) throw new Error("Online booking is not configured.");
  const response = await fetch(`${base}/functions/v1/interim-bookings`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(body.action === "reserve" ? 30000 : 20000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data || data.error) throw new Error(String(data?.error || `Online booking request failed [${response.status}]`));
  return data;
}

export function interimBranch(input: unknown) {
  const location = resolveLocation(BRANCHES, String(input || ""));
  return location ? BRANCHES.find((b) => Number(b.id) === Number(location.id))! : null;
}

export function interimCategoryId(category: string): number {
  const index = BOOKING_CATEGORY_ORDER.indexOf(category);
  if (index < 0) throw new Error("That vehicle category is not offered for online phone booking.");
  return index + 1;
}

export function interimCategory(id: unknown): string | null {
  const value = Number(id);
  return Number.isInteger(value) && value > 0 && value <= BOOKING_CATEGORY_ORDER.length ? BOOKING_CATEGORY_ORDER[value - 1] : null;
}

/** Stable UUID required by the JB reservation/payment endpoints, derived from the call's durable request id. */
export async function interimRequestId(requestId: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`james-blond-phone:${requestId}`))).slice(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function searchFor(p: Record<string, unknown>, age: number): Search | { error: string } {
  const pickup = interimBranch(p.branch);
  const dropoff = interimBranch(p.dropoff_branch || p.branch);
  if (!pickup || !dropoff) return { error: `Online phone bookings are available at ${BRANCHES.map((b) => b.location).join(", ")}. Offer a callback for another branch.` };
  if (pickup.code !== dropoff.code) return { error: "Online booking needs collection and return at the same branch. Ask whether that suits the caller; otherwise offer a callback for a one-way quote.", recoverable: true } as { error: string };
  return {
    branch: pickup.code,
    pickup: `${String(p.pickup_date || "")}T${String(p.pickup_time || "10:00")}`,
    dropoff: `${String(p.dropoff_date || "")}T${String(p.dropoff_time || "10:00")}`,
    age,
    group: "All",
  };
}

function branchName(code: string) {
  return BRANCHES.find((b) => b.code === code)?.location || code;
}

function quoteVehicle(q: Quote) {
  return {
    ...q,
    vehiclecategory: q.category,
    categoryfriendlydescription: q.category,
    vehiclecategorytypeid: TYPE_IDS[q.vehicle_type],
    available: q.count > 0 ? 1 : 0,
    avgrate: q.daily_rate,
  };
}

function summarise(q: Quote) {
  const unlimitedKm = ["Car", "People Mover"].includes(q.vehicle_type);
  return {
    name: q.category,
    vehicle_category_id: interimCategoryId(q.category),
    vehicle_category_type_id: TYPE_IDS[q.vehicle_type],
    example: "",
    daily_rate_nzd: q.daily_rate,
    total_rate_nzd: q.rental,
    days: q.days,
    class2_required: q.class2,
    per_km_charge_nzd: unlimitedKm ? null : q.mileage.per_km,
    kilometres: unlimitedKm ? "unlimited" : q.mileage.per_km > 0 ? `${q.mileage.per_km.toFixed(2)} NZD per additional km` : q.mileage.allowance,
    insurance_options: q.insurance.map((i) => ({ insurance_id: Number(i.id), name: i.name, per_day_nzd: i.daily, total_nzd: i.total, excess_nzd: i.excess })).sort((a, b) => a.total_nzd - b.total_nzd),
  };
}

async function selectedQuote(call: InterimCall, search: Search, categoryId: unknown): Promise<{ search: Search; data: any; quote: Quote } | { error: string }> {
  const category = interimCategory(categoryId);
  if (!category) return { error: "Choose the exact vehicle returned by check_availability." };
  const data = await call({ action: "search", search });
  const quote = (data.results || []).find((q: Quote) => q.category === category);
  if (!quote) return { error: "The selected vehicle is no longer available for those details. Recheck availability and ask the caller to choose again." };
  return { search, data, quote };
}

export async function checkInterimAvailability(p: Record<string, unknown>, call: InterimCall = interimRequest) {
  const rawPickup = String(p.pickup_date || "").trim();
  const rawDropoff = String(p.dropoff_date || "").trim();
  if (!p.branch || !rawPickup || !rawDropoff) return { error: "branch, pickup_date and dropoff_date are required" };
  const today = nzDate();
  const dates = normaliseHireDates(rawPickup, rawDropoff, today);
  if (!dates) return { error: `Dates must be YYYY-MM-DD. Today in New Zealand is ${today}. Retry with corrected dates.` };
  const age = Number(p.driver_age ?? p.driver_age_id ?? 25);
  if (!Number.isInteger(age) || age < 21 || age > 99) return { error: "Ask for the driver's actual age. Online bookings accept drivers aged 21–99.", recoverable: true };
  const search = searchFor({ ...p, pickup_date: dates.pickup, dropoff_date: dates.dropoff }, age);
  if ("error" in search) return search;
  try {
    const data = await call({ action: "search", search });
    const all = (data.results || []) as Quote[];
    const requested = String(p.vehicle_type || "");
    const matches = matchingVehicles(all.map(quoteVehicle), requested);
    const selected = matches.map((v) => all.find((q) => q.category === v.vehiclecategory)!).filter(Boolean);
    const alternatives = selected.length === 0 && requested ? matchingVehicles(all.map(quoteVehicle), "").slice(0, 8).map((v) => all.find((q) => q.category === v.vehiclecategory)!) : [];
    const messages = [...new Set((data.messages || []).map(String).filter(Boolean))].slice(0, 3);
    const minimum = messages.map((m) => /(\d+)[ -]day minimum/i.exec(m)).find(Boolean);
    return {
      branch: branchName(search.branch), dropoff_branch: branchName(search.branch), one_way: false,
      driver_age_id_used: age, driver_age_options: [], driver_age_confirmed: p.driver_age !== undefined || p.driver_age_id !== undefined,
      pickup_date: dates.pickup, dropoff_date: dates.dropoff,
      pickup_time: search.pickup.slice(11), dropoff_time: search.dropoff.slice(11),
      ...(dates.pickup !== rawPickup || dates.dropoff !== rawDropoff ? { dates_corrected_note: `Dates were adjusted to the upcoming ${dates.pickup} to ${dates.dropoff} (today in NZ is ${today}). Confirm these dates with the caller.` } : {}),
      vehicle_type_requested: requested || null,
      vehicles_found: selected.length,
      vehicles: selected.slice(0, 6).map(summarise),
      ...(alternatives.length ? { other_available_vehicles: alternatives.map(summarise) } : {}),
      ...(messages.length ? { booking_system_messages: messages } : {}),
      ...(minimum ? { minimum_hire_restriction: { minimum_days: Number(minimum[1]), message: messages.find((m) => m.includes(minimum[0])) } } : {}),
      note: "These are live online booking prices in NZD including GST, before optional insurance. A $50 deposit or full rental plus selected insurance can be paid securely. Collection and return must be at the same branch. Quote the returned kilometre allowance or per-km charge. If vehicles_found is 0, explain booking_system_messages rather than saying the branch has no vehicles. Never claim availability without this successful check.",
    };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Availability could not be checked. Retry once, then offer a callback.", recoverable: true };
  }
}

export async function getInterimQuoteOptions(p: Record<string, unknown>, call: InterimCall = interimRequest) {
  const age = Number(p.driver_age_id);
  if (!Number.isInteger(age) || age < 21 || age > 99) return { error: "Use the driver's age returned as driver_age_id_used by check_availability." };
  const dates = normaliseHireDates(String(p.pickup_date || ""), String(p.dropoff_date || ""), nzDate());
  if (!dates || dates.pickup !== p.pickup_date || dates.dropoff !== p.dropoff_date) return { error: "Confirm the upcoming dates before loading options." };
  const search = searchFor(p, age);
  if ("error" in search) return search;
  try {
    const selected = await selectedQuote(call, search, p.vehicle_category_id);
    if ("error" in selected) return selected;
    return {
      insurance_options: selected.quote.insurance.map((i) => ({ insurance_id: Number(i.id), name: i.name, per_day_nzd: i.daily, total_nzd: i.total, excess_nzd: i.excess })).sort((a, b) => a.total_nzd - b.total_nzd),
      extras: [],
      note: "Read every returned insurance option plainly, cheapest first, including its excess. Only pass an insurance_id the caller explicitly chose. If they decline or are unsure, omit insurance_id and the no-cost standard option will be used. Optional extras are not priced by this online tool; offer staff help rather than inventing an extra.",
    };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Insurance options could not be loaded." };
  }
}

function checkoutUrl(reference: string, requestId: string) {
  return `${SITE}/temporary-booking?reference=${encodeURIComponent(reference)}&request=${encodeURIComponent(requestId)}`;
}

function sameRequest(existing: any, p: any) {
  return Object.keys(p).every((key) => key === "email" || JSON.stringify(existing.request_data?.[key]) === JSON.stringify(p[key]));
}

export async function createInterimPhoneQuote(params: Record<string, unknown>, call: InterimCall = interimRequest, mail: Mailer = sendEmail) {
  const parsed = quoteSchema.safeParse(params);
  if (!parsed.success) return { error: "Confirm first and last name, valid email, phone, same pickup/return branch, exact vehicle, driver age, both dates and HH:MM times, and permission to create the booking and send the payment email.", fields: parsed.error.flatten().fieldErrors };
  const p = parsed.data;
  const db = dbClient();
  const { data: existing, error: lookupError } = await db.from("voice_booking_requests").select("*").eq("request_id", p.request_id).maybeSingle();
  if (lookupError) throw new Error("Could not read phone request tracking");
  let row = existing;
  const paymentRequestId = await interimRequestId(p.request_id);
  if (row && !sameRequest(row, p)) return { error: "This request already exists with different hire or customer details. Do not create a duplicate; ask staff to amend it." };
  if (row && row.request_data.email.toLowerCase() !== p.email.toLowerCase()) {
    if (!String(row.reservation_reference || "").startsWith("JB-") || row.state !== "quoted") return { error: "Email corrections through this tool apply only to an existing online booking awaiting payment. Ask staff to amend other requests." };
    const requestData = { ...row.request_data, email: p.email.toLowerCase() };
    const { error } = await db.from("voice_booking_requests").update({ request_data: requestData, quote_email_id: null }).eq("id", row.id).eq("request_data->>email", row.request_data.email);
    if (error) throw new Error("Could not save the corrected email. Do not promise it was sent.");
    const { data: corrected, error: rereadError } = await db.from("voice_booking_requests").select("*").eq("id", row.id).maybeSingle();
    if (rereadError || corrected?.request_data?.email !== requestData.email) return { error: "Another correction is being processed. Check the same request before resending." };
    row = corrected;
  }

  if (!row) {
    const dates = normaliseHireDates(p.pickup_date, p.dropoff_date, nzDate());
    if (!dates || dates.pickup !== p.pickup_date || dates.dropoff !== p.dropoff_date) return { error: "Confirm the corrected future dates with the caller first." };
    const search = searchFor(p, p.driver_age_id);
    if ("error" in search) return search;
    let selected: Awaited<ReturnType<typeof selectedQuote>>;
    try { selected = await selectedQuote(call, search, p.vehicle_category_id); }
    catch (e) { return { error: `Could not recheck availability. No booking was created. ${e instanceof Error ? e.message : ""}` }; }
    if ("error" in selected) return selected;
    if (selected.quote.class2 && p.class2_confirmed !== true) return { error: "This 19–20m³ truck requires a Class 2 licence. Read that requirement aloud and obtain explicit confirmation, then retry with class2_confirmed true." };
    if (p.extra_ids?.length) return { error: "Optional extras are not available through this online booking tool. Continue without extras only if the caller agrees, or offer staff help." };
    const insurance = p.insurance_id
      ? selected.quote.insurance.find((i) => Number(i.id) === p.insurance_id)
      : [...selected.quote.insurance].sort((a, b) => a.total - b.total)[0];
    if (!insurance) return { error: "Choose an insurance option returned for this vehicle and driver age." };
    const { data: claimed, error: claimError } = await db.from("voice_booking_requests").insert({ request_id: p.request_id, request_data: p, state: "creating" }).select("*").single();
    if (claimError || !claimed) return { error: "This request is already being processed. Check its status instead of creating another booking." };
    row = claimed;
    try {
      // One explicit write only. Network/timeout failures are never automatically replayed.
      const reservation = await call({
        action: "reserve", request_id: paymentRequestId, search,
        category: selected.quote.category, insurance_id: insurance.id,
        name: `${p.first_name} ${p.last_name}`, email: p.email.toLowerCase(), phone: p.phone,
        consent: true, class2: selected.quote.class2 ? p.class2_confirmed === true : false,
      });
      const reference = String(reservation.reference || "");
      if (!/^JB-[A-Z0-9]{12}$/.test(reference)) throw new Error("The booking reference could not be verified.");
      const { error: saveError } = await db.from("voice_booking_requests").update({ reservation_reference: reference, reservation_number: reference, state: "quoted", expected_amount: Number(reservation.quote?.estimated_total) || 0 }).eq("id", row.id);
      if (saveError) throw new Error("The booking was saved but phone tracking failed. Ask staff to check it before any new request.");
      row = { ...row, reservation_reference: reference, reservation_number: reference, state: "quoted" };
    } catch (e) {
      await db.from("voice_booking_requests").update({ state: "needs_review" }).eq("id", row.id);
      return { error: `Booking creation could not be confirmed. Do not create another request or take another payment; ask staff to check this request. ${e instanceof Error ? e.message : ""}` };
    }
  }
  if (!String(row.reservation_reference || "").startsWith("JB-")) return { error: "This request needs staff review. Do not create a second booking." };

  let info: any;
  try { info = await call({ action: "payment_info", request_id: paymentRequestId, reference: row.reservation_reference }); }
  catch (e) { return { error: `Booking ${row.reservation_reference} exists, but its checkout details could not be read. Do not create another booking. ${e instanceof Error ? e.message : ""}` }; }
  const total = Number(info.total);
  if (!(total > 0)) return { error: "The booking total could not be verified. Ask staff to check it before requesting payment." };
  const email = String(row.request_data.email).toLowerCase();
  const emailNumber = customerBookingNumber(info.booking_number);
  if (!row.quote_email_id) {
    const q = info.quote;
    try {
      const id = await mail(email, `Your James Blond Rentals booking ${emailNumber}`, [
        `Hi ${row.request_data.first_name},`, "", "Here are the booking details we discussed on the phone.",
        `Booking number: ${emailNumber}`, `Vehicle: ${q.category}`,
        `Pickup: ${q.pickup.replace("T", " ")} — ${branchName(info.branch)}`,
        `Return: ${q.dropoff.replace("T", " ")} — ${branchName(info.branch)}`,
        `Selected insurance: ${q.selected_insurance.name}`,
        `Rental and selected insurance: NZD ${total.toFixed(2)} including GST.`,
        "Secure your booking with a NZD $50 deposit or pay in full now. Any unpaid rental balance is collected at pickup. The booking deposit is a rental part-payment, not a security bond.",
        "", `Review and pay securely: ${checkoutUrl(row.reservation_reference, paymentRequestId)}`,
        "", "Your booking is confirmed after payment is verified. Pickup bond and usage charges are separate.",
        "Never share card details over the phone. Call 0800 525 663 for assistance.", "", "James Blond Rentals",
      ].join("\n"), `voice-interim-checkout/${row.id}/${email}`);
      const { error } = await db.from("voice_booking_requests").update({ quote_email_id: id, expected_amount: total }).eq("id", row.id);
      if (error) throw new Error("Email accepted but tracking could not be saved.");
      row.quote_email_id = id;
    } catch (e) {
      return { error: `Booking ${row.reservation_reference} is saved, but the payment email was not confirmed. Reuse this same request; do not create another booking. ${e instanceof Error ? e.message : ""}` };
    }
  }
  return {
    success: true, request_id: p.request_id, reservation_number: row.reservation_reference,
    quote_total_nzd: total, payment_link_sent: true, email, booking_confirmed: false,
    booking_customer_email_updated: false,
    instruction: "The booking and secure payment link were accepted for sending to the confirmed email; this is not proof of inbox delivery or booking confirmation. The caller can pay a $50 deposit or full rental plus selected insurance on their own device. When they say checkout is finished, call check_phone_booking with the same request_id. Never collect card details. An email correction changes only this phone email destination, not the saved customer record; offer staff help if that record also needs correction.",
  };
}

export function verifiedInterimBooking(info: any, verification: any): boolean {
  return info?.status === "accepted" && verification?.confirmed === true
    && Number(info?.amount_paid) > 0 && Number(verification?.amount_paid) > 0
    && info?.payment_status !== "unpaid" && verification?.payment_status !== "unpaid";
}

export async function checkInterimOrLegacyPhoneBooking(params: Record<string, unknown>, rcm: RcmCall, call: InterimCall = interimRequest, mail: Mailer = sendEmail) {
  const requestId = String(params.request_id || "").trim();
  if (requestId.length < 8 || requestId.length > 120) return { error: "The same request_id used to create this phone booking is required." };
  const db = dbClient();
  const { data: row, error } = await db.from("voice_booking_requests").select("*").eq("request_id", requestId).maybeSingle();
  if (error || !row?.reservation_reference) return { error: "No completed booking is tracked for this phone request. Ask staff to check it." };
  if (!String(row.reservation_reference).startsWith("JB-")) return checkRcmPhoneBooking(params, rcm);
  const paymentRequestId = await interimRequestId(requestId);
  let verification: any;
  let info: any;
  try {
    verification = await call({ action: "payment_verify", request_id: paymentRequestId, reference: row.reservation_reference });
    info = await call({ action: "payment_info", request_id: paymentRequestId, reference: row.reservation_reference });
  } catch (e) {
    return { booking_confirmed: false, payment_verified: false, reservation_number: row.reservation_reference, instruction: `Payment could not be verified. Never claim booking success or request another payment. ${e instanceof Error ? e.message : ""}` };
  }
  if (!verifiedInterimBooking(info, verification)) return {
    booking_confirmed: false, payment_verified: false, reservation_number: row.reservation_reference,
    payment_status: info.payment_status, provider_status: verification.provider_status,
    instruction: "Payment and confirmed booking have not both been verified. Ask the customer to finish secure checkout and check the SAME request again. If they already paid, ask staff to reconcile it; never ask them to pay again.",
  };
  const emailNumber = customerBookingNumber(info.booking_number);
  const paid = Number(info.amount_paid);
  const total = Number(info.total);
  const balance = pickupRentalBalance(total, paid);
  let confirmationSent = Boolean(row.confirmation_email_id);
  if (!confirmationSent) {
    const p = row.request_data;
    try {
      const emailId = await mail(p.email, `James Blond Rentals booking confirmation ${emailNumber}`, [
        `Hi ${p.first_name},`, "", `Your booking ${emailNumber} is confirmed and payment has been verified.`,
        `Vehicle: ${info.quote.category}`,
        `Pickup: ${info.quote.pickup.replace("T", " ")} — ${branchName(info.branch)}`,
        `Return: ${info.quote.dropoff.replace("T", " ")} — ${branchName(info.branch)}`,
        `Paid so far: NZD ${paid.toFixed(2)}.`,
        `Rental and selected insurance balance due at pickup: NZD ${balance.toFixed(2)}.`,
        "Pickup bond and usage charges are separate. Call 0800 525 663 for assistance.", "", "James Blond Rentals",
      ].join("\n"), `voice-confirmation/${row.id}`);
      const { error: saveError } = await db.from("voice_booking_requests").update({ state: "confirmed", confirmation_email_id: emailId }).eq("id", row.id);
      if (saveError) throw new Error("Confirmation email tracking could not be saved.");
      confirmationSent = true;
    } catch {
      confirmationSent = false;
    }
  }
  return {
    booking_confirmed: true, payment_verified: true, confirmation_email_sent: confirmationSent,
    reservation_number: row.reservation_reference, amount_paid_nzd: paid,
    rental_balance_due_at_pickup_nzd: balance,
    instruction: `Confirm the booking and the verified NZD ${paid.toFixed(2)} payment. ${balance > 0 ? `Tell the caller NZD ${balance.toFixed(2)} rental and selected insurance balance is due at pickup.` : "The rental and selected insurance are paid."} ${confirmationSent ? "Say the confirmation email was accepted for sending." : "Do not say the confirmation email was sent; staff can resend it."} Discuss bonds only if asked about them or further charges.`,
  };
}
