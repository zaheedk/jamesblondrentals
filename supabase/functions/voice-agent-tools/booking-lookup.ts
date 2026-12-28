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

type RcmCandidate = { reservation_reference: string; reservation_number: string; pickup_date: string };

function rcmDate(value: unknown): string {
  const text = String(value ?? "").trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(text);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  const named = /^(\d{1,2})\/([A-Za-z]{3})\/(\d{4})$/.exec(text);
  if (named) {
    const month = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(named[2].toLowerCase()) + 1;
    if (month) return `${named[3]}-${String(month).padStart(2, "0")}-${named[1].padStart(2, "0")}`;
  }
  return "";
}

function rcmRows(response: any): Record<string, any>[] {
  const results = response?.results;
  const rows = (value: unknown) => Array.isArray(value) ? value.filter((r) => r && typeof r === "object") : [];
  if (Array.isArray(results)) return rows(results);
  if (!results || typeof results !== "object") return [];
  if ("reservationref" in results || "reservationno" in results) return [results];
  for (const key of ["agentbookings", "bookings", "bookinginfo", "reservations"]) {
    const value = (results as Record<string, unknown>)[key];
    if (Array.isArray(value)) return rows(value);
  }
  for (const value of Object.values(results)) {
    if (Array.isArray(value) && value.some((r) => r && typeof r === "object" && ("reservationref" in r || "reservationno" in r))) return rows(value);
  }
  return [];
}

/** Search RCM for a non-website booking, then verify surname and phone against live bookinginfo. */
export async function findRcmBooking(
  p: { last_name: string; phone: string; pickup_date: string },
  rcm: RcmCall,
  agentRcm: RcmCall,
) {
  const start = new Date(`${p.pickup_date}T00:00:00Z`);
  if (!Number.isFinite(start.getTime()) || start.toISOString().slice(0, 10) !== p.pickup_date) {
    return { error: "Confirm a valid pickup date, then retry the RCM booking search." };
  }
  const end = new Date(start.getTime() + 86400000);
  const asRcmDate = (d: Date) => `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
  const list = await agentRcm("agentbookings", { startdate: asRcmDate(start), enddate: asRcmDate(end) });
  if (list?.status !== "OK") return { error: "RCM booking search is unavailable right now. Offer a callback." };

  const seen = new Set<string>();
  const candidates: RcmCandidate[] = [];
  for (const row of rcmRows(list)) {
    const reference = String(row.reservationref ?? "").trim();
    const number = String(row.reservationno ?? "").trim();
    if (!reference && !number) continue;
    const phoneValue = row.customerphone ?? row.customer_mobile ?? row.mobile ?? row.phone;
    if (phoneValue && !samePhone(p.phone, phoneValue)) continue;
    const lastValue = row.lastname ?? row.customerlastname ?? row.customer_last_name;
    if (lastValue && String(lastValue).trim().toLowerCase() !== p.last_name.trim().toLowerCase()) continue;
    const candidate = { reservation_reference: reference, reservation_number: number, pickup_date: rcmDate(row.pickupdate ?? row.pickup_date) };
    if (candidate.pickup_date && candidate.pickup_date !== p.pickup_date) continue;
    const key = reference || number;
    if (seen.has(key)) continue;
    seen.add(key);
    candidates.push(candidate);
    if (candidates.length >= 12) break;
  }

  const matches: { reservation_number: string; pickup_date: string }[] = [];
  for (const candidate of candidates) {
    const res = await rcm("bookinginfo", candidate.reservation_reference
      ? { reservationref: candidate.reservation_reference }
      : { reservationno: candidate.reservation_number, lastname: p.last_name });
    const info = res?.results?.bookinginfo?.[0];
    const customer = res?.results?.customerinfo?.[0];
    if (res?.status !== "OK" || !info || !customer) continue;
    if ((!samePhone(p.phone, customer.mobile) && !samePhone(p.phone, customer.phone))
      || String(customer.lastname || "").trim().toLowerCase() !== p.last_name.trim().toLowerCase()) continue;
    const pickupDate = rcmDate(info.pickupdate) || candidate.pickup_date;
    if (pickupDate && pickupDate !== p.pickup_date) continue;
    const reservationNumber = String(info.reservationno || candidate.reservation_number || "");
    if (!reservationNumber) continue;
    matches.push({ reservation_number: reservationNumber, pickup_date: pickupDate });
  }
  if (!matches.length) {
    return { found: false, note: "No RCM booking matches that last name, phone and pickup date. Ask whether the details may be different (once); otherwise offer a callback. Do not share any details." };
  }
  return {
    found: true,
    reservation_number: matches[0].reservation_number,
    note: "Booking found in RCM. Tell the caller their booking number, then call check_booking with this number, the same last name and phone before sharing details or making requests.",
  };
}

export async function findBooking(p: Record<string, unknown>, rcm: RcmCall, agentRcm?: RcmCall) {
  const parsed = findSchema.safeParse(p);
  if (!parsed.success) return { error: "Ask for the last name and the phone number used on the booking (digits), then retry." };
  const { last_name, phone, pickup_date } = parsed.data;
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return { error: "Booking search is unavailable right now. Offer a callback." };
  const db = createClient(url, key, { auth: { persistSession: false } });
  const from = new Date(Date.parse(nzDate()) - 21 * 86400000).toISOString().slice(0, 10);
  // Page both saved sources: imported RCM bookings live separately from website bookings.
  const surname = last_name.replace(/[%_]/g, "");
  async function readCandidates(imported: boolean): Promise<any[]> {
    const rows: any[] = [];
    for (let offset = 0; ; offset += 200) {
      let query = imported
        ? db.from("booking_reservations")
          .select("reservation_no, customer_phone, customer_mobile, pickup_at")
          .like("source", "rcm-import-%").gte("return_at", from)
          .order("id", { ascending: true })
        : db.from("bookings")
          .select("reservation_reference, customer_phone, pickup_date")
          .not("reservation_reference", "is", null).gte("dropoff_date", from)
          .order("id", { ascending: true });
      const { data, error } = await query.ilike("customer_last_name", surname).range(offset, offset + 199);
      if (error) throw new Error("Saved booking search failed");
      rows.push(...(data || []));
      if (!data || data.length < 200) return rows;
    }
  }
  let website: any[], imported: any[];
  try { [website, imported] = await Promise.all([readCandidates(false), readCandidates(true)]); }
  catch { return { error: "Booking search is unavailable right now. Offer a callback." }; }
  const matches: RcmCandidate[] = matchCandidates(website, phone, pickup_date).map((row) => ({
    reservation_reference: row.reservation_reference, reservation_number: "", pickup_date: row.pickup_date,
  }));
  const importedNumbers = new Set<string>();
  for (const row of imported) {
    const number = /^#?(\d{4,7})$/.exec(String(row.reservation_no || "").trim())?.[1];
    if (!number || importedNumbers.has(number)) continue;
    if (!samePhone(phone, row.customer_phone) && !samePhone(phone, row.customer_mobile)) continue;
    const date = new Date(row.pickup_at);
    if (!Number.isFinite(date.getTime())) continue;
    const pickupDate = nzDate(date);
    if (pickup_date && pickupDate !== pickup_date) continue;
    importedNumbers.add(number);
    matches.push({ reservation_reference: "", reservation_number: number, pickup_date: pickupDate });
  }
  if (matches.length === 0) {
    if (!agentRcm) return { error: "The wider RCM booking search is not configured. Offer a callback." };
    if (!pickup_date) {
      return { found: false, needs_pickup_date: true, note: "No current website booking matches. To search RCM for a booking made by phone, email or staff, ask for the pickup date, then call find_booking again with the same last name, phone and pickup_date." };
    }
    return await findRcmBooking({ last_name, phone, pickup_date }, rcm, agentRcm);
  }
  if (new Set(matches.map((m) => m.pickup_date)).size > 1 && !pickup_date) {
    return { found: false, multiple: true, note: "Several bookings match. Ask the caller for the pickup date of the booking they mean, then call find_booking again with pickup_date. Do not list the bookings." };
  }
  // Saved data only locates candidates. Live RCM remains the identity authority.
  if (matches.length > 12) return { found: false, needs_pickup_date: true, note: "Several saved bookings match. Confirm the pickup date; otherwise offer a callback. Do not list bookings." };
  const verified = new Set<string>();
  for (const candidate of matches) {
    const res = await rcm("bookinginfo", candidate.reservation_reference
      ? { reservationref: candidate.reservation_reference }
      : { reservationno: candidate.reservation_number, lastname: last_name });
    const info = res?.results?.bookinginfo?.[0];
    const customer = res?.results?.customerinfo?.[0];
    if (res?.status !== "OK" || !info || !customer) continue;
    if ((!samePhone(phone, customer.mobile) && !samePhone(phone, customer.phone))
      || String(customer.lastname || "").trim().toLowerCase() !== last_name.toLowerCase()) continue;
    if (pickup_date && rcmDate(info.pickupdate) !== pickup_date) continue;
    const number = String(info.reservationno || "");
    if (!/^\d{4,7}$/.test(number)) continue;
    if (candidate.reservation_number && number !== candidate.reservation_number) continue;
    verified.add(number);
  }
  if (verified.size !== 1) return {
    found: false,
    note: verified.size > 1 ? "Several bookings match. Ask for the pickup date; if still ambiguous offer a callback. Do not list bookings."
      : "Could not confirm a booking with those details. Offer a callback. Do not share any details.",
  };
  return {
    found: true,
    reservation_number: [...verified][0],
    note: "Booking found and verified against live RCM. Tell the caller their booking number, then call check_booking with this number, the same last name and phone before sharing details or making requests.",
  };
}
