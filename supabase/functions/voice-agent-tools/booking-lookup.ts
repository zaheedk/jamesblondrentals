// Look up an existing booking by number once the caller is verified
// (booking number + surname + phone on the booking). Only safe fields are
// returned — never names, contact details, licence data or card information.
import { verifyCaller, samePhone } from "./front-desk.ts";
import { z } from "npm:zod@3.23.8";
import { createClient } from "npm:@supabase/supabase-js@2";
import { nzDate } from "./availability.ts";

type RcmCall = (method: string, payload: Record<string, unknown>) => Promise<any>;
const number = (value: unknown) => Number(value) || 0;

export async function checkBookingByNumber(p: Record<string, unknown>, rcm: RcmCall) {
  const v = await verifyCaller(p, rcm);
  if (!("ok" in v)) return v;
  const info = v.info;
  const paid = number(info.payment);
  const total = number(info.totalrateafterdiscount) || number(info.totalcost);
  const isQuote = info.isquotation === true || info.isonrequest === true;
  return {
    found: true,
    reservation_number: v.reservation_number,
    status: String(info.reservationstatus || "unknown"),
    is_quote_only: isQuote,
    vehicle: info.vehiclecategory || "Vehicle",
    registration: info.isvehicleallocated ? info.vehicle_registrationnumber || null : null,
    pickup: { date: info.pickupdate, time: info.pickuptime, branch: info.pickuplocationname },
    dropoff: { date: info.dropoffdate, time: info.dropofftime, branch: info.dropofflocationname },
    total_nzd: total > 0 ? total : null,
    amount_paid_nzd: paid > 0 ? paid : 0,
    balance_nzd: total > 0 ? Math.max(total - paid, 0) : null,
    note: "Caller verified. Share status, vehicle, registration, pickup/return details and amounts. Never read out the email, licence or payment card details. For changes use request_booking_change; to resend links use resend_booking_links; cancellations and refunds need a callback. If is_quote_only is true, it is an unpaid quote, not a confirmed booking.",
  };
}

// ---------- Find a booking when the caller has no booking number ----------
// Many callers lose their confirmation email. Website bookings are mirrored in
// our bookings table, so surname + phone (both re-checked against the live
// booking) recover the number; the caller is then verified as usual.

const findSchema = z.object({
  last_name: z.string().trim().min(1).max(120),
  phone: z.string().trim().regex(/^\+?[\d ()-]{7,25}$/),
  pickup_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

type Candidate = { reservation_reference: string; customer_phone: string | null; pickup_date: string };

/** Keep candidates whose saved phone matches, optionally narrowed to one pickup date. */
export function matchCandidates(rows: Candidate[], phone: string, pickupDate?: string): Candidate[] {
  const seen = new Set<string>();
  return rows.filter((r) => {
    if (!r.reservation_reference || seen.has(r.reservation_reference)) return false;
    if (!samePhone(phone, r.customer_phone)) return false;
    if (pickupDate && r.pickup_date !== pickupDate) return false;
    seen.add(r.reservation_reference);
    return true;
  });
}

export async function findBooking(p: Record<string, unknown>, rcm: RcmCall) {
  const parsed = findSchema.safeParse(p);
  if (!parsed.success) return { error: "Ask for the last name and the phone number used on the booking (digits), then retry." };
  const { last_name, phone, pickup_date } = parsed.data;
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return { error: "Booking search is unavailable right now. Offer a callback." };
  const db = createClient(url, key, { auth: { persistSession: false } });
  const from = new Date(Date.parse(nzDate()) - 21 * 86400000).toISOString().slice(0, 10);
  const { data, error } = await db.from("bookings")
    .select("reservation_reference, customer_phone, pickup_date")
    .ilike("customer_last_name", last_name.replace(/[%_]/g, ""))
    .not("reservation_reference", "is", null)
    .gte("dropoff_date", from)
    .order("booking_status", { ascending: true })
    .order("pickup_date", { ascending: true })
    .limit(30);
  if (error) return { error: "Booking search is unavailable right now. Offer a callback." };
  const matches = matchCandidates((data || []) as Candidate[], phone, pickup_date);
  if (matches.length === 0) {
    return { found: false, note: "No current website booking matches that last name and phone. Ask whether it may be under another name or number (once), or whether they booked by phone/email; otherwise offer a callback. Do not share any details." };
  }
  if (new Set(matches.map((m) => m.pickup_date)).size > 1 && !pickup_date) {
    return { found: false, multiple: true, note: "Several bookings match. Ask the caller for the pickup date of the booking they mean, then call find_booking again with pickup_date. Do not list the bookings." };
  }
  const res = await rcm("bookinginfo", { reservationref: matches[0].reservation_reference });
  const info = res?.results?.bookinginfo?.[0];
  const customer = res?.results?.customerinfo?.[0];
  if (res?.status !== "OK" || !info || !customer || (!samePhone(phone, customer.mobile) && !samePhone(phone, customer.phone))
    || String(customer.lastname || "").trim().toLowerCase() !== last_name.toLowerCase()) {
    return { found: false, note: "Could not confirm a booking with those details. Offer a callback. Do not share any details." };
  }
  return {
    found: true,
    reservation_number: String(info.reservationno || ""),
    note: "Booking found. Tell the caller their booking number, then call check_booking with this number, the same last name and phone before sharing details or making requests.",
  };
}
