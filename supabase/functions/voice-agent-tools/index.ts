// James Blond Rentals — voice agent tools.
// Webhook endpoints called by the ElevenLabs phone agent during a call.
// Auth: header x-voice-agent-key must match VOICE_AGENT_TOOLS_SECRET
// (configured on the agent by voice-agent-admin), or x-admin-key must
// match ELEVENLABS_API_KEY (admin/testing only).
import { corsHeaders } from "./cors.ts";
import { matchingVehicles, normaliseHireDates, oneWayFees, nzDate, perKmCharge, minimumHireRestriction, resolveLocation, sundayClosureError } from "./availability.ts";
import { callbackSchema } from "./booking-policy.ts";
// Owner decision (17 Dec 2026): new phone quotes and payment links go through RCM again. The interim tools stay
// in interim-phone-booking.ts for a future switch back, and existing JB phone bookings are still checked there.
import { checkInterimOrLegacyPhoneBooking } from "./interim-phone-booking.ts";
import { createPhoneQuote } from "./phone-booking.ts";
import { issueQuoteLink, quoteAdmin } from "../_shared/rcm-quote-access.ts";
import { checkBookingByNumber, findBooking } from "./booking-lookup.ts";
import { getQuoteOptions, reportBreakdown, requestBookingChange, resendBookingLinks } from "./front-desk.ts";
import { sendEmail } from "./phone-booking.ts";
import { RETURN_POLICY, RETURN_POLICY_PROMPT } from "../_shared/voice-return-policy.ts";
import { driverAgeOptions, resolveDriverAge } from "./driver-age.ts";

async function sendStaffSms(to: string, message: string): Promise<string> {
  const token = Deno.env.get("TNZ_AUTH_TOKEN");
  if (!token) throw new Error("TNZ not configured");
  const res = await fetch("https://api.tnz.co.nz/api/v3.00/sms", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ Destination: to, Message: message, Reference: "James Blond breakdown alert" }),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.MessageID) throw new Error(`TNZ rejected [${res.status}]`);
  return String(data.MessageID);
}

const RCM_API_URL = "https://apis.rentalcarmanager.com/booking/v3.2";
// Server-only credentials; never fall back to historical exposed literals.
const RCM_API_KEY = Deno.env.get("RCM_SITE_API_KEY") || Deno.env.get("RCM_API_KEY") || "";
const RCM_API_SECRET = Deno.env.get("RCM_SITE_API_SECRET") || Deno.env.get("RCM_API_SECRET") || "";
const RCM_AGENT_API_URL = "https://apis.rentalcarmanager.com/agent/booking/v3.2/";
const RCM_AGENT_API_KEY = Deno.env.get("RCM_AGENT_API_KEY") || "";
const RCM_AGENT_SHARED_SECRET = Deno.env.get("RCM_AGENT_SHARED_SECRET") || "";

const CALLBACK_EMAIL = "zaheed@jamesblond.co.nz";

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function authorized(req: Request): boolean {
  const toolKey = Deno.env.get("VOICE_AGENT_TOOLS_SECRET") || "";
  const adminKey = Deno.env.get("ELEVENLABS_API_KEY") || "";
  const gotTool = req.headers.get("x-voice-agent-key") || "";
  const gotAdmin = req.headers.get("x-admin-key") || "";
  return (toolKey.length > 0 && gotTool === toolKey) || (adminKey.length > 0 && gotAdmin === adminKey);
}

// ---------- RCM helpers ----------

const enc = new TextEncoder();

async function hmacHex(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(body));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

// The booking system's edge occasionally returns transient 5xx (e.g. 520)
// or drops the connection; a single blip must not end a caller's quote.
const RETRYABLE = new Set([429, 500, 502, 503, 504, 520, 521, 522, 523, 524]);
const MAX_ATTEMPTS = 4;

async function rcmCall(method: string, payload: Record<string, unknown>): Promise<any> {
  if (!RCM_API_KEY || !RCM_API_SECRET) throw new Error("Booking service not configured");
  const body = JSON.stringify({ method, ...payload });
  const signature = await hmacHex(RCM_API_SECRET, body);
  let lastError = "no response";
  const maxAttempts = method === "booking" || method === "confirmpayment" ? 1 : MAX_ATTEMPTS;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 700 * attempt));
    try {
      const res = await fetch(`${RCM_API_URL}/${RCM_API_KEY}?apikey=${RCM_API_KEY}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json", signature },
        body,
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) return await res.json();
      lastError = String(res.status);
      await res.body?.cancel();
      if (!RETRYABLE.has(res.status)) break;
      console.warn(`RCM ${method} returned ${res.status}, attempt ${attempt + 1}/${MAX_ATTEMPTS}`);
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
      console.warn(`RCM ${method} request failed (${lastError}), attempt ${attempt + 1}/${MAX_ATTEMPTS}`);
    }
  }
  throw new Error(`Booking system error (${lastError})`);
}

// RCM's website key cannot list bookings. The separate agent credential is
// required for the surname/phone fallback used when no website booking matches.
async function rcmAgentCall(method: string, payload: Record<string, unknown>): Promise<any> {
  if (!RCM_AGENT_API_KEY || !RCM_AGENT_SHARED_SECRET) throw new Error("RCM booking search not configured");
  const body = JSON.stringify({ method, ...payload });
  const signature = await hmacHex(RCM_AGENT_SHARED_SECRET, body);
  const res = await fetch(`${RCM_AGENT_API_URL}?apikey=${encodeURIComponent(RCM_AGENT_API_KEY)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", signature },
    body,
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`RCM booking search failed [${res.status}]`);
  return await res.json();
}

// Branch list and driver ages change rarely; caching them halves the
// booking-system calls per quote and the chance of hitting a transient error.
let step1Cache: { at: number; data: any } | null = null;
async function getStep1(): Promise<any> {
  if (step1Cache && Date.now() - step1Cache.at < 15 * 60_000) return step1Cache.data;
  const data = await rcmCall("step1", {});
  if (data?.status === "OK" || data?.results?.locations?.length) step1Cache = { at: Date.now(), data };
  return data;
}

// DD/MM/YYYY for the booking system
function toRcmDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) throw new Error("invalid date");
  return `${m[3]}/${m[2]}/${m[1]}`;
}

// ---------- Tools ----------

const BUSINESS_INFO = {
  company: "James Blond Rentals",
  founded: 2004,
  phone: "0800 525 663",
  website: "https://www.jamesblond.co.nz",
  family_run: true,
  branches: [
    { name: "West Auckland (Henderson)", vehicles: "cars, vans, utes, trucks, minibuses" },
    { name: "Auckland Airport", vehicles: "cars, vans, utes, trucks, minibuses" },
    { name: "South Auckland", vehicles: "cars, vans, utes, trucks" },
    { name: "Mt Wellington (East Auckland)", vehicles: "cars and vans only — no trucks" },
    { name: "Hamilton", vehicles: "cars, vans, trucks" },
    { name: "Wellington CBD", vehicles: "cars, vans, utes, trucks", closed: "Sundays — no pickups or returns" },
    { name: "Wellington Airport", vehicles: "cars, vans" },
    { name: "Christchurch Central", vehicles: "cars, vans, utes, trucks" },
    { name: "Christchurch Airport", vehicles: "cars, vans, utes, trucks" },
    { name: "New Plymouth Airport", vehicles: "cars, vans" },
    { name: "Palmerston North", vehicles: "cars, vans" },
  ],
  licence_rules: {
    cars_vans: "A standard full car licence (Class 1) is fine for cars, vans, utes and minibuses up to 12 seats.",
    trucks_3_tonne: "All trucks up to 18 cubic metres (including the 16m³ and 18m³ 3-tonne trucks) can be driven on a standard Class 1 car licence. Only the 19–20m³ truck requires a Class 2 licence.",
  },
  insurance: "Standard insurance is included with an excess. An optional excess-reduction upgrade is available at $39 per day — it is opt-in, never pre-selected.",
  pricing: {
    general: "Prices are live and demand-based for passenger vehicles; commercial vehicle rates are fixed and do not change with demand.",
    minibus: "Minibus and 12-seater rates are quoted on request, except schools: $210 per day flat rate for 12-seaters.",
    long_hire: "Discounted rates apply for hires of 21 days or more.",
  },
  payment: "Visa and Mastercard accepted. Book with a NZD $50 rental deposit or pay in full in advance. Any unpaid rental balance is collected at pickup. A booking deposit is not the refundable security bond. Confirm a booking after live verification of its deposit and non-quote reservation status, not only after full payment. Discuss security bonds only if asked about them or further charges.",
  pre_checkin: "Customers can complete pre-check-in online before pickup to save time at the branch.",
  return_policy: { ...RETURN_POLICY, instructions: RETURN_POLICY_PROMPT },
  one_way: "One-way hires between branches are available on many routes — ask for a quote. Commercial vehicles must return to a city location during opening hours, never an airport or after hours.",
};

async function toolCheckAvailability(p: Record<string, unknown>) {
  const branch = String(p.branch || "").trim();
  const rawPickup = String(p.pickup_date || "").trim();
  const rawDropoff = String(p.dropoff_date || "").trim();
  const pickupTime = String(p.pickup_time || "10:00").trim();
  const dropoffTime = String(p.dropoff_time || "10:00").trim();
  const vehicleType = String(p.vehicle_type || "").toLowerCase().trim();
  const driverAgeId = p.driver_age_id === undefined ? undefined : Number(p.driver_age_id);
  const driverAge = p.driver_age === undefined ? undefined : Number(p.driver_age);

  if (!branch || !rawPickup || !rawDropoff) {
    return { error: "branch, pickup_date and dropoff_date are required" };
  }

  const today = nzDate();
  const dates = normaliseHireDates(rawPickup, rawDropoff, today);
  if (!dates) {
    return { error: `Dates must be YYYY-MM-DD. Today in New Zealand is ${today}. Retry with corrected dates.` };
  }
  const pickupDate = dates.pickup;
  const dropoffDate = dates.dropoff;
  const datesCorrected = pickupDate !== rawPickup || dropoffDate !== rawDropoff;

  const step1 = await getStep1();
  const locations = step1?.results?.locations || [];
  const loc = resolveLocation(locations, branch);
  if (!loc) {
    return { error: `Could not find a branch matching "${branch}". Branches: ${locations.map((l: any) => l.location).join(", ")}` };
  }

  const dropoffBranch = String(p.dropoff_branch || "").trim();
  const dropLoc = dropoffBranch ? resolveLocation(locations, dropoffBranch) : loc;
  if (!dropLoc) {
    return { error: `Could not find a return branch matching "${dropoffBranch}". Branches: ${locations.map((l: any) => l.location).join(", ")}`, recoverable: true };
  }
  const oneWay = Number(dropLoc.id) !== Number(loc.id);
  const sundayError = sundayClosureError(loc, pickupDate, "") || sundayClosureError(dropLoc, "", dropoffDate);
  if (sundayError) return { error: sundayError, recoverable: true };

  const ages = step1?.results?.driverages || [];
  const chosenAge = resolveDriverAge(ages, driverAge, driverAgeId);
  if (!chosenAge) return {
    error: "Driver age could not be matched. Use a returned age band or ask for the driver's age in years; do not guess an id.",
    driver_age_options: driverAgeOptions(ages),
    recoverable: true,
  };
  const ageid = chosenAge?.id ?? chosenAge?.ageid;

  // The booking system returns zero vehicles when pickup/return times fall
  // outside the branch's office hours, so clamp to the published hours for
  // the actual pickup/return weekdays and tell the agent what changed.
  const officeTimes: any[] = step1?.results?.officetimes || [];
  const branchHours = (dateStr: string, kind: "pickup" | "dropoff") => {
    const dow = new Date(`${dateStr}T12:00:00Z`).getUTCDay() + 1; // booking system: 1 = Sunday
    const locId = kind === "pickup" ? loc.id : dropLoc.id;
    const rows = officeTimes.filter((o: any) => Number(o.locationid) === Number(locId));
    const row = rows.find((o: any) => Number(o.dayofweek) === dow) || rows[0];
    if (!row) return null;
    const start = (kind === "pickup" ? row.startpickup : row.startdropoff) || row.openingtime || "09:00";
    const end = (kind === "pickup" ? row.endpickup : row.enddropoff) || row.closingtime || "17:00";
    return { start: String(start).slice(0, 5), end: String(end).slice(0, 5) };
  };
  const clampTime = (t: string, start: string, end: string) => (t < start ? start : t > end ? end : t);
  const pickupHours = branchHours(pickupDate, "pickup");
  const dropoffHours = branchHours(dropoffDate, "dropoff");
  const adjPickupTime = pickupHours ? clampTime(pickupTime, pickupHours.start, pickupHours.end) : pickupTime;
  const adjDropoffTime = dropoffHours ? clampTime(dropoffTime, dropoffHours.start, dropoffHours.end) : dropoffTime;
  const timeNotes: string[] = [];
  if (adjPickupTime !== pickupTime && pickupHours) {
    timeNotes.push(`Pickup time ${pickupTime} is outside ${loc.location} hours for that day (${pickupHours.start}–${pickupHours.end}), so ${adjPickupTime} was used. Confirm this with the caller.`);
  }
  if (adjDropoffTime !== dropoffTime && dropoffHours) {
    timeNotes.push(`Return time ${dropoffTime} is outside ${dropLoc.location} hours for that day (${dropoffHours.start}–${dropoffHours.end}), so ${adjDropoffTime} was used. Confirm this with the caller.`);
  }

  const step2 = await rcmCall("step2", {
    pickuplocationid: loc.id,
    pickupdate: toRcmDate(pickupDate),
    pickuptime: adjPickupTime,
    dropofflocationid: dropLoc.id,
    dropoffdate: toRcmDate(dropoffDate),
    dropofftime: adjDropoffTime,
    ...(ageid ? { ageid } : {}),
    vehiclecategorytypeid: 0,
  });

  if (step2?.status !== "OK") {
    console.error("check_availability step2 failed", JSON.stringify({ branch: loc.id, dropoffBranch: dropLoc.id, pickupDate, dropoffDate, pickupTime, dropoffTime, status: step2?.status, error: step2?.error }));
    return { error: `Availability check failed (${step2?.error || "booking system error"}) for ${pickupDate} to ${dropoffDate}. No availability or price is verified. Correct missing/invalid input, or retry this read once if transient; do not loop.`, driver_age_options: driverAgeOptions(ages), recoverable: true };
  }

  const allCars: any[] = step2?.results?.availablecars || [];
  const cars: any[] = matchingVehicles(allCars, vehicleType);
  const summarise = (c: any) => {
    const km = perKmCharge(c);
    const unlimitedKm = [1, 4].includes(Number(c.vehiclecategorytypeid));
    return {
      name: c.vehiclecategory || "Vehicle",
      vehicle_category_id: Number(c.vehiclecategoryid ?? c.id),
      vehicle_category_type_id: Number(c.vehiclecategorytypeid),
      example: c.categoryfriendlydescription || "",
      daily_rate_nzd: Number(c.avgrate),
      total_rate_nzd: Number(c.totalrateafterdiscount) > 0 ? Number(c.totalrateafterdiscount) : null,
      days: Number(c.numberofdays) || null,
      per_km_charge_nzd: km,
      kilometres: unlimitedKm ? "unlimited" : km !== null ? `${km.toFixed(2)} NZD per km` : "no per-km charge published — confirm with the branch",
    };
  };

  const vehicles: any[] = cars.slice(0, 6).map(summarise);
  // step2 totals exclude route fees; for one-way hires read each offered
  // vehicle's mandatory one-way fee from step3 so quotes aren't understated.
  if (oneWay) {
    await Promise.all(vehicles.map(async (v) => {
      try {
        const d = await rcmCall("step3", {
          pickuplocationid: loc.id, dropofflocationid: dropLoc.id,
          pickupdate: toRcmDate(pickupDate), dropoffdate: toRcmDate(dropoffDate),
          pickuptime: adjPickupTime, dropofftime: adjDropoffTime,
          ...(ageid ? { ageid } : {}),
          vehiclecategorytypeid: v.vehicle_category_type_id, vehiclecategoryid: v.vehicle_category_id,
        });
        if (d?.status !== "OK") { v.one_way_fee_nzd = null; v.one_way_fee_note = "One-way fee could not be read; say a one-way fee may apply and the quote email confirms it."; return; }
        const fees = oneWayFees(d?.results?.mandatoryfees);
        const fee = fees.reduce((a, f) => a + f.amount_nzd, 0);
        v.one_way_fee_nzd = fee;
        if (v.total_rate_nzd !== null) v.total_with_one_way_fee_nzd = Math.round((v.total_rate_nzd + fee) * 100) / 100;
      } catch { v.one_way_fee_nzd = null; v.one_way_fee_note = "One-way fee could not be read; say a one-way fee may apply and the quote email confirms it."; }
    }));
  }
  // When the requested wording matches nothing, show what IS free so the
  // assistant never tells a caller "nothing available" when similar stock exists.
  // Minimum-hire rules (e.g. 3 days over Christmas) arrive as unavailable rows
  // with an explanatory message; surface them so Sarah doesn't say "sold out".
  const requestedRows = vehicleType ? allCars.filter((c) => matchingVehicles([{ ...c, available: 1, avgrate: 1 }], vehicleType).length > 0) : allCars;
  const minimumHire = cars.length === 0 ? minimumHireRestriction(requestedRows.length ? requestedRows : allCars) : null;
  const otherAvailable = cars.length === 0 && vehicleType
    ? matchingVehicles(allCars, "").slice(0, 8).map(summarise)
    : undefined;

  return {
    branch: loc.location,
    dropoff_branch: dropLoc.location,
    one_way: oneWay,
    ...(oneWay ? { one_way_note: `Results are for the actual one-way route ${loc.location} → ${dropLoc.location}. Pass dropoff_branch "${dropLoc.location}" to create_phone_quote. If the requested type is missing, it is not offered one-way on this route; offer listed alternatives or a same-branch return. Each vehicle lists one_way_fee_nzd (a fixed fee on top of the hire, 0 = none on this route) — always tell the caller this fee and the total_with_one_way_fee_nzd when quoting a one-way hire.` } : {}),
    driver_age_id_used: Number(ageid),
    driver_age_options: driverAgeOptions(ages),
    driver_age_confirmed: driverAge !== undefined || driverAgeId !== undefined,
    pickup_date: pickupDate,
    dropoff_date: dropoffDate,
    pickup_time: adjPickupTime,
    dropoff_time: adjDropoffTime,
    branch_hours: {
      pickup: pickupHours ? `${pickupHours.start}–${pickupHours.end}` : "not published",
      dropoff: dropoffHours ? `${dropoffHours.start}–${dropoffHours.end}` : "not published",
    },
    ...(datesCorrected ? { dates_corrected_note: `Dates were adjusted to the upcoming ${pickupDate} to ${dropoffDate} (today in NZ is ${today}). Confirm these dates with the caller.` } : {}),
    ...(timeNotes.length ? { times_adjusted_note: timeNotes.join(" ") } : {}),
    vehicle_type_requested: vehicleType || null,
    vehicles_found: cars.length,
    vehicles,
    ...(otherAvailable ? { other_available_vehicles: otherAvailable } : {}),
    ...(cars.length === 0 ? { booking_system_messages: [...new Set((requestedRows.length ? requestedRows : allCars).map((c: any) => String(c.availablemessage || "").trim()).filter(Boolean))].slice(0, 3) } : {}),
    ...(minimumHire ? { minimum_hire_restriction: { ...minimumHire, note: `These vehicles are NOT sold out: the booking system requires a minimum hire of ${minimumHire.minimum_days} days for these dates. Tell the caller this minimum and offer to re-check with a return date at least ${minimumHire.minimum_days} days after pickup. Never say no vehicles are available. Explain using the booking system wording in message.` } } : {}),
    note: "Rates are in NZD including GST, before optional extras such as insurance upgrades. Final total is confirmed at booking. Mention the returned per-km charge for commercial vehicles, or unlimited kilometres for cars/minibuses. A $50 booking deposit secures a confirmed booking after live verification; unpaid rental balance is due at pickup. This is not a security bond. Discuss security bonds only if asked about them or further charges, never quote a bond amount. Trucks are listed by size, e.g. '2 Ton Box'. If vehicles_found is 0, explain the reason given in booking_system_messages (the booking system's own wording, e.g. minimum hire periods or age limits) rather than saying nothing is available. If vehicles_found is 0 but other_available_vehicles lists something close, offer it. Otherwise ask whether dates or another suitable branch are flexible before offering a callback. Never claim availability without a successful live check.",
  };
}

async function toolRequestCallback(p: Record<string, unknown>) {
  const parsed = callbackSchema.safeParse(p);
  if (!parsed.success) return { error: "Please confirm the name and a valid email if supplied. Ask the caller to say their callback number digit by digit and read it back; never use a placeholder number." };
  const { name, phone, email, topic, preferred_time: preferredTime } = parsed.data;

  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!resendKey) return { error: "Email service not configured" };

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "James Blond Rentals <info@jamesblond.co.nz>",
      to: [CALLBACK_EMAIL],
      subject: `Voice agent callback request — ${name}`,
      text: [
        `A caller asked for a callback via the phone voice agent.`,
        ``,
        `Name: ${name}`,
        `Phone: ${phone}`,
        ...(email ? [`Email: ${email}`] : []),
        `Topic: ${topic}`,
        `Preferred time: ${preferredTime}`,
        ``,
        `Please call them back.`,
      ].join("\n"),
    }),
  });
  const result = await res.json().catch(() => null);
  if (!res.ok || !result?.id) {
    console.error("callback email failed", res.status);
    return { error: "Could not send the callback request — please take the details manually." };
  }
  return { success: true, email_recorded: Boolean(email), message: `Callback request noted for ${name} on ${phone}${email ? `, email ${email}` : ""}. The team will call back.` };
}

// ---------- Handler ----------

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (!["POST", "GET"].includes(req.method)) return json({ error: "Method not allowed" }, 405);
  if (!authorized(req)) return json({ error: "Unauthorized" }, 401);

  const url = new URL(req.url);
  const tool = url.searchParams.get("tool") || "";
  let params: Record<string, unknown> = {};
  if (req.method === "GET" && tool !== "get_business_info") return json({ error: "POST required" }, 405);
  if (req.method === "POST") {
    const raw = await req.text();
    try { params = raw.trim() ? JSON.parse(raw) : {}; }
    catch { return json({ error: "Invalid JSON body" }, 400); }
  }

  try {
    switch (tool) {
      case "get_business_info":
        console.info("voice tool get_business_info succeeded");
        return json({ ...BUSINESS_INFO, current_date_nz: nzDate(), timezone: "Pacific/Auckland" });
      case "check_availability":
        return json(await toolCheckAvailability(params));
      case "request_callback":
        return json(await toolRequestCallback(params));
      case "create_phone_quote":
        return json(await createPhoneQuote(params, rcmCall, getStep1, async (reference, email) => (await issueQuoteLink(quoteAdmin(), reference, email)).url));
      case "check_phone_booking":
        return json(await checkInterimOrLegacyPhoneBooking(params, rcmCall));
      case "check_booking":
        return json(await checkBookingByNumber(params, rcmCall));
      case "find_booking":
        return json(await findBooking(params, rcmCall, RCM_AGENT_API_KEY && RCM_AGENT_SHARED_SECRET ? rcmAgentCall : undefined));
      case "get_quote_options":
        return json(await getQuoteOptions(params, rcmCall, getStep1));
      case "resend_booking_links":
        return json(await resendBookingLinks(params, rcmCall, sendEmail));
      case "request_booking_change":
        return json(await requestBookingChange(params, rcmCall, sendEmail));
      case "report_breakdown":
        return json(await reportBreakdown(params, sendEmail, sendStaffSms));
      default:
        return json({ error: `Unknown tool "${tool}"` }, 404);
    }
  } catch (e) {
    console.error(`tool ${tool} failed:`, e);
    const transient = tool === "check_availability" && e instanceof Error && e.message.startsWith("Booking system error");
    return json({
      error: transient
        ? "The booking system had a temporary connection problem. Tell the caller you'll try once more, then call check_availability again with the same details. If it fails a second time, offer a callback."
        : "Tool failed — please offer the caller a callback.",
    }, 200);
  }
});
