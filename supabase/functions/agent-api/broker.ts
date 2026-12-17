// Broker replies in RCM agent API v3.2 shape, selected server-side at the shared broker endpoint.
// Owner rule (18 Dec 2026): our system supplies only the hire rate. Availability, insurance, kilometre options,
// extras, fees and the booking itself are RCM's own live answers, passed through unchanged.
import { brokerSearch, brokerReference, brokerRepeat, brokerRcmSelection, rcmBrokerBooking, bookingResults, collectedBalance, record, records, roundMoney, normalizedName, type RecordValue } from "../_shared/broker-jb-policy.ts";
import { alertRcmStaff, createRcmBooking, jbDailyRate, rcmCall } from "../_shared/rcm-booking.ts";
import { applyJbRates, loadRateTable } from "../_shared/jb-hire-rate.ts";
type Db = any;
const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message); };
const ok = (base: RecordValue, results: unknown) => ({ ...base, status: "OK", error: "", issues: [], ms: 0, results });
// ECR allows 7 seconds per call, so setup that rarely changes is kept in memory instead of re-read on every request.
let contractCache: { at: number; map: Record<string, RecordValue> } | null = null;
async function contracts(db: Db) {
  if (contractCache && Date.now() - contractCache.at < 5 * 60000) return contractCache.map;
  const r = await db.from("booking_broker_contracts").select("method,response"); fail(r.error);
  const map = Object.fromEntries((r.data || []).map((x: any) => [x.method, x.response]));
  if (!map.step1 || !map.step2 || !map.step3) throw new Error("Broker response templates are not configured");
  contractCache = { at: Date.now(), map };
  return map as Record<string, RecordValue>;
}
// A search must answer (even with an error) inside the broker's 7-second limit.
const SEARCH_TIMEOUT_MS = 5500;
async function hash(v: unknown) { const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(v))); return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join(""); }
// Owner rule (18 Dec 2026): broker bookings live in RCM only. This link log (broker reference <-> RCM number)
// holds no vehicle and is not a booking; it stops duplicates and proves which broker owns an RCM booking.
async function owned(db: Db, broker: string, body: RecordValue) {
  const keys = [...new Set([body.reservationref, body.reservationno].map(v => String(v ?? "").trim()).filter(v => /^[A-Za-z0-9-]{1,60}$/.test(v)))];
  if (!keys.length) throw new Error("Booking not found");
  const list = `(${keys.join(",")})`;
  const link = await db.from("broker_rcm_bookings").select("*").eq("broker_id", broker).in("status", ["booked", "cancelled"]).or(`rcm_reservationref.in.${list},rcm_reservationno.in.${list}`).limit(1).maybeSingle(); fail(link.error);
  if (link.data) return { ...rcmBrokerBooking(link.data), legacy: false };
  // Bookings made before 18 Dec 2026 were also saved in our system under our own number.
  const n = keys.map(k => k.replace(/\D/g, "")).find(k => k.length > 0 && k.length <= 5)?.padStart(5, "0");
  if (!n) throw new Error("Booking not found");
  const r = await db.from("booking_broker_reservations").select("*,interim_reservations!inner(booking_number,status)").eq("broker_id", broker).eq("interim_reservations.booking_number", n).maybeSingle(); fail(r.error);
  if (!r.data) throw new Error("Booking not found");
  const rcm = record(record(r.data.quote).rcm_booking);
  return { ...r.data, own_number: r.data.interim_reservations.booking_number, booking_number: String(rcm.reservationno || r.data.interim_reservations.booking_number), reservationref: String(rcm.reservationref || ""), status: r.data.interim_reservations.status, legacy: true };
}
export async function brokerAction(db: Db, input: RecordValue) {
  const brokerId = String(input.broker_id), body = record(input.payload);
  // The endpoint has already loaded and authenticated the broker; only other callers need the lookup.
  const known = record(input.broker);
  const b = known.id && String(known.id) === brokerId ? { data: known as any, error: null } : await db.from("agent_brokers").select("id,name,rcm_credential_ref,api_backend,active").eq("id", brokerId).single(); fail(b.error);
  if (!b.data?.active || b.data.api_backend !== "jb") throw new Error("Own-system booking is not enabled");
  const c = await contracts(db), setup = record(c.step1.results);
  // Reuse schema templates, never another broker's identity or unknown provider IDs.
  const base = { agentinfo: records(record(c.step2).agentinfo).filter(a => normalizedName(a.agentcode) === normalizedName(b.data.rcm_credential_ref)).map(a => normalizedName(b.data.rcm_credential_ref) === 'ecr' ? { ...a, agentcollected: '0' } : a) };
  const method = String(body.method);
  if (method === "step1" || method === "locations" || method === "driverages") return ok(base, setup);
  if (method === "cancelreasons") return ok(base, { cancelreasons: [{ id: 1, reason: "Customer cancelled" }] });
  if (method === "bookinginfo") return ok(base, bookingResults(await owned(db, brokerId, body)));
  if (method === "cancelbooking") {
    const row = await owned(db, brokerId, body);
    if (row.legacy) { const r = await db.rpc("broker_booking_cancel", { _broker: brokerId, _booking: row.id, _reason: `Broker cancellation ${String(body.reasonid ?? "")}`.trim() }); fail(r.error); }
    else if (row.status !== "cancelled") fail((await db.from("broker_rcm_bookings").update({ status: "cancelled" }).eq("id", row.id).eq("broker_id", brokerId)).error);
    // Our website key cannot cancel in RCM (live test, 14 Dec 2026), so staff cancel the RCM booking by hand.
    if (row.reservationref) await alertRcmStaff(`broker-cancel-${row.id}`, `Broker cancelled booking ${row.booking_number}: please cancel it in RCM`, [`Broker: ${b.data.name}`, `RCM booking number: ${row.booking_number}`, `Broker reference: ${row.agent_reference}`, "The broker has been told it is cancelled. Please cancel this booking in RCM."]);
    return ok(base, bookingResults({ ...row, status: "cancelled" }));
  }
  if (!["step2", "step3", "booking"].includes(method)) return { status: "ERR", error: "Method is not available in the own-system test" };
  const s = brokerSearch(body, setup);
  // RCM answers with its own availability, insurance, extras and fees; only the hire rate is replaced with ours.
  const hire = { vehiclecategorytypeid: Number(body.vehiclecategorytypeid) || 0, pickuplocationid: Number(body.pickuplocationid), dropofflocationid: Number(body.dropofflocationid), pickupdate: body.pickupdate, pickuptime: body.pickuptime, dropoffdate: body.dropoffdate, dropofftime: body.dropofftime ?? body.dropoffTime, ageid: Number(body.ageid) };
  // Our rate card loads while RCM answers, so pricing adds no wait of its own.
  const pickupName = records(setup.locations).find(l => Number(l.id) === hire.pickuplocationid)?.location;
  if (pickupName) loadRateTable(db, String(pickupName)).catch(() => {});
  let reply: RecordValue;
  try { reply = await rcmCall(method === "step2" ? { ...hire, method: "step2" } : { ...hire, method: "step3", vehiclecategoryid: Number(body.vehiclecategoryid) }, SEARCH_TIMEOUT_MS); }
  catch { return { status: "ERR", error: "Availability could not be confirmed. Please try again shortly." }; }
  if (String(reply.status).toUpperCase() !== "OK") return { status: "ERR", error: String(reply.error || "Availability could not be confirmed. Please try again shortly.").slice(0, 300) };
  let results = record(reply.results);
  try { results = (await applyJbRates(db, results, body.pickupdate)).results; }
  catch (e) { console.error("broker rate lookup failed", e instanceof Error ? e.message.slice(0, 120) : "error"); return { status: "ERR", error: "Prices could not be confirmed. Please try again shortly." }; }
  // "Deposit" and "FullPayment" are RCM's website pay-now choices, not extras; the website hides them too.
  results = { ...results, availablecars: records(results.availablecars).map(car => ({ ...car, agencypaymenttype: 2, agentcommissionrate: 0 })), optionalfees: records(results.optionalfees).filter(f => !["Deposit", "FullPayment"].includes(String(f.name))) };
  if (method === "step2") return ok(base, results);
  if (method === "step3") {
    const car = records(results.availablecars).find(x => String(x.vehiclecategoryid) === String(body.vehiclecategoryid));
    return car && [1, 2].includes(Number(car.available)) ? ok(base, results) : { status: "ERR", error: "Vehicle category is not available for these dates" };
  }
  let sel: ReturnType<typeof brokerRcmSelection>;
  try { sel = brokerRcmSelection(results, body); }
  catch (e) { return { status: "ERR", error: e instanceof Error ? e.message : "Invalid booking details" }; }
  const ins = sel.insurance, extras = sel.extras, category = String(sel.car.vehiclecategory);
  // Mandatory fees other than the bond and one-way fee (such as after-hours) are owed at the counter unless flagged collected.
  const money = collectedBalance(body, sel.rental, ins.total, roundMoney(extras.total + (sel.km?.total || 0)), sel.counterFees, sel.oneWay, b.data.rcm_credential_ref);
  const cust = record(body.customer), name = `${String(cust.firstname ?? "").trim()} ${String(cust.lastname ?? "").trim()}`.trim(), email = String(cust.email ?? "").trim().toLowerCase(), phone = String(cust.mobile ?? cust.phone ?? "").trim();
  const ref = brokerReference(body);
  if (!ref) return { status: "ERR", error: "Missing Parameter 'refno', broker booking reference." };
  if (name.length < 2 || name.length > 120 || !/^[^\s@]+@[^\s@]+[.][^\s@]+$/.test(email) || phone.length < 8 || phone.length > 25) return { status: "ERR", error: "Invalid booking details" };
  const flag = (collected: number) => ({ agentinfo: records(base.agentinfo).map(a => ({ ...a, agentcollected: collected > 0 ? "1" : "0" })) });
  const requestHash = await hash(body), reference = ref.slice(0, 100);
  // A reference booked before 18 Dec 2026 answers from its saved record and never creates a second RCM booking.
  const old = await db.from("booking_broker_reservations").select("*,interim_reservations!inner(booking_number,status)").eq("broker_id", brokerId).eq("agent_reference", reference).maybeSingle(); fail(old.error);
  if (old.data) { const rcmOld = record(record(old.data.quote).rcm_booking); return ok(flag(Number(old.data.agent_collected_amount)), bookingResults({ ...old.data, booking_number: String(rcmOld.reservationno || old.data.interim_reservations.booking_number), reservationref: String(rcmOld.reservationref || ""), status: old.data.interim_reservations.status })); }
  // Claim the broker reference before writing to RCM, so a repeated or concurrent request cannot create a second booking.
  const claim = await db.from("broker_rcm_bookings").insert({ broker_id: brokerId, agent_reference: reference, request_hash: requestHash, payload: body }).select("id").maybeSingle();
  if (claim.error || !claim.data) {
    const prior = await db.from("broker_rcm_bookings").select("*").eq("broker_id", brokerId).eq("agent_reference", reference).maybeSingle(); fail(prior.error);
    if (!prior.data) throw new Error(claim.error?.message || "Booking could not be created. Please try again shortly.");
    const repeat = brokerRepeat(prior.data, requestHash);
    if (repeat === "replay") return ok(flag(Number(prior.data.agent_collected_amount)), bookingResults(rcmBrokerBooking(prior.data)));
    return { status: "ERR", error: repeat === "conflict" ? "This booking reference has already been used for a different booking." : "A booking with this reference is already being processed. Please contact us before sending it again." };
  }
  const linkId = claim.data.id;
  // Owner rule (18 Dec 2026): RCM alone confirms availability and holds the booking, at our rate. An unclear RCM answer is never retried.
  const daily = jbDailyRate(sel.rentalBeforeDiscount, sel.days);
  const remark = [`Broker booking from ${b.data.name}, broker reference ${ref}.`, `Insurance: ${ins.name}`, `Extras: ${extras.selected.map((x: any) => `${x.qty ?? 1} x ${x.name}`).join(", ") || "none"}`, `JB rate sent to RCM: NZ$${Number(daily || 0).toFixed(2)}/day x ${sel.days} days = rental NZ$${sel.rental.toFixed(2)}; total excluding bond NZ$${Number(money.total).toFixed(2)}; collected by the broker NZ$${roundMoney(money.collected).toFixed(2)}.`].join(" ");
  const created = await createRcmBooking({ branch: s.branch, pickup: s.pickup, dropoff: s.dropoff, age: s.age, category, ...(s.dropoff_branch && s.dropoff_branch !== s.branch ? { dropoff_branch: s.dropoff_branch } : {}), dailyrate: daily }, setup, { name, email, phone }, remark, fetch,
    { insuranceid: ins.id, extrakmsid: sel.km?.id || 0, optionalfees: extras.selected.map((x: any) => ({ id: Number(x.id), qty: Number(x.qty) })), verifiedCar: sel.car });
  const q = { category, days: sel.days, daily_rate: daily, rental: sel.rental };
  const selectedQuote = { ...q, vehiclecategorytypeid: Number(sel.car.vehiclecategorytypeid) || 0, selected_insurance: ins, selected_km: sel.km, selected_extras: extras.selected.map((x: any) => ({ id: x.id, name: x.name, qty: x.qty, total: x.total })), extras_total: extras.total, after_hours_total: sel.counterFees, one_way_fee: sel.oneWay, bond: sel.bond, dropoff_branch: s.dropoff_branch || s.branch, estimated_total: money.total, branch: s.branch, pickup: s.pickup, dropoff: s.dropoff, source: "broker_api", fees_from: "rcm" };
  if (created.result === "refused") {
    // Nothing exists in RCM, so the broker may try this reference again.
    await db.from("broker_rcm_bookings").delete().eq("id", linkId).eq("status", "pending");
    return { status: "ERR", error: /fully booked|not available|did not list/i.test(created.reason) ? "Vehicle category is not available for these dates" : "Booking could not be created. Please try again shortly." };
  }
  if (created.result !== "booked") {
    await db.from("broker_rcm_bookings").update({ status: "unclear", quote: { ...selectedQuote, rcm_booking_failure: { reason: created.reason, at: new Date().toISOString() } } }).eq("id", linkId);
    await alertRcmStaff(`broker-unclear-${brokerId}-${ref}`, "Broker booking may or may not be in RCM", [`Broker: ${b.data.name}, reference ${ref}`, `Category: ${q.category}`, `Branch: ${s.branch}`, `Pickup: ${s.pickup}`, `Return: ${s.dropoff}`, `Customer: ${name}, ${email}, ${phone}`, `RCM said: ${created.reason}`, "The broker was told the booking is not confirmed. Please check RCM: if the booking is there, tell the broker its RCM number; it was not retried automatically and is not saved in our system."]);
    return { status: "ERR", error: "Booking could not be confirmed. Please contact us before sending it again." };
  }
  const saved = { id: linkId, broker_id: brokerId, agent_reference: reference, status: "booked", rcm_reservationref: created.reservationref, rcm_reservationno: created.reservationno, payload: body, quote: selectedQuote, agent_collected_amount: roundMoney(money.collected) };
  const link = await db.from("broker_rcm_bookings").update({ status: saved.status, rcm_reservationref: saved.rcm_reservationref, rcm_reservationno: saved.rcm_reservationno, quote: selectedQuote, agent_collected_amount: saved.agent_collected_amount }).eq("id", linkId);
  // The RCM booking stands either way, so the broker still gets its RCM number; staff are told the link is missing.
  if (link.error) await alertRcmStaff(`broker-link-${brokerId}-${ref}`, `Broker booking ${created.reservationno} is in RCM but its broker link was not saved`, [`Broker: ${b.data.name}, reference ${ref}`, `RCM booking number: ${created.reservationno}`, `Customer: ${name}, ${email}, ${phone}`, `Our system said: ${link.error.message}`, "The broker has the RCM number, but cannot look the booking up or cancel it through the API until this is fixed."]);
  return ok(flag(money.collected), bookingResults(rcmBrokerBooking(saved)));
}
