// Own-system broker replies in RCM agent API v3.2 shape, selected server-side at the shared broker endpoint.
import { available, quote, servable, timestamp, type Occupancy, type Search, type Source, type Vehicle } from "./engine.ts";
import { brokerSearch, brokerReference, brokerRepeat, rcmBrokerBooking, bookingResults, collectedBalance, record, records, roundMoney, selectBrokerExtras, normalizedName, type RecordValue } from "../_shared/broker-jb-policy.ts";
import { interpretRcmStep2, rcmSearchSnapshot } from "../_shared/rcm-availability.ts";
import { carTemplates, insuranceTemplates, rcmCar, rcmInsurance, rcmOneWay, rcmSeason, rcmStep2Results, type PricedCar } from "../_shared/broker-rcm-shape.ts";
import { compareBookingCategories } from "../_shared/booking-category-order.ts";
import { alertRcmStaff, createRcmBooking, jbDailyRate } from "../_shared/rcm-booking.ts";
type Db = any;
const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message); };
const ok = (base: RecordValue, results: unknown) => ({ ...base, status: "OK", error: "", issues: [], ms: 0, results });
const types: Record<string, number> = { "Car": 1, "People Mover": 4, "Standard Van": 11, "Jumbo Van": 24, "Truck": 12, "UTE": 10, "TRAILER": 13 };
async function contracts(db: Db) {
  const r = await db.from("booking_broker_contracts").select("method,response"); fail(r.error);
  const map = Object.fromEntries((r.data || []).map((x: any) => [x.method, x.response]));
  if (!map.step1 || !map.step2 || !map.step3) throw new Error("Broker response templates are not configured");
  return map as Record<string, RecordValue>;
}
function categoryIds(step2: RecordValue, step3: RecordValue) {
  const ids = new Map<string, number>();
  for (const x of [...records(record(step2.results).availablecars), ...records(record(step3.results).availablecars)]) if (Number(x.vehiclecategoryid) > 0) ids.set(normalizedName(x.vehiclecategory), Number(x.vehiclecategoryid));
  return ids;
}
async function stock(db: Db) {
  const vs = await db.from("interim_vehicles").select("*"); fail(vs.error);
  const rows: Occupancy[] = [];
  for (let offset = 0; ; offset += 1000) { const o = await db.from("interim_occupancies").select("vehicle_id,starts_at,ends_at,pickup_branch,dropoff_branch,active").eq("active", true).order("id").range(offset, offset + 999); fail(o.error); rows.push(...(o.data || [])); if ((o.data?.length || 0) < 1000) break; }
  return { vehicles: vs.data as Vehicle[], rows };
}
function options(vehicles: Vehicle[], s: Search, rows: Occupancy[], source: Source, ids: Map<string, number>) {
  // RCM decides availability: every usable unit is a candidate, units our records show free first.
  const grouped = new Map<string, { q: ReturnType<typeof quote>; ids: string[]; rcmId: number; free: number; held?: number }>();
  for (const v of vehicles) {
    const rcmId = ids.get(normalizedName(v.category));
    if (!rcmId || /do not rent/i.test(v.category) || (s.group && v.vehicle_type !== s.group) || !servable({ ...v }, { ...s, group: undefined }, rows)) continue;
    try {
      let g = grouped.get(v.category);
      if (!g) { g = { q: quote(v, s, source), ids: [], rcmId, free: 0 }; grouped.set(v.category, g); }
      if (available(v, s, rows)) g.ids.splice(g.free++, 0, v.id); else if (v.status === "clear") g.ids.splice(g.free + (g.held = (g.held || 0) + 1) - 1, 0, v.id); else g.ids.push(v.id);
    } catch { /* not online-bookable */ }
  }
  return [...grouped.values()].sort((a, b) => compareBookingCategories(a.q.category, b.q.category));
}
const priced = (g: { q: any; rcmId: number; ids: string[] }): PricedCar & { count: number } => ({ category: g.q.category, rcmId: g.rcmId, typeId: types[g.q.vehicle_type] || 0, days: g.q.days, daily: g.q.daily_rate, rental: g.q.rental, oneWayFee: g.q.one_way_fee || 0, insurance: g.q.insurance, count: g.ids.length });
const fees = (q: any) => q.extras.map((x: any) => ({ id: Number(x.id), name: x.name, feedescription: x.name, feegroupname: x.group, fees: x.unit_price, totalfeeamount: x.total, maxquantity: x.max_qty, qtyapply: x.max_qty > 1, type: x.daily ? "Daily" : "Fixed", numberofdays: q.days }));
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
export async function brokerAction(db: Db, input: RecordValue, source: Source) {
  const brokerId = String(input.broker_id), body = record(input.payload);
  const b = await db.from("agent_brokers").select("id,name,rcm_credential_ref,api_backend,active").eq("id", brokerId).single(); fail(b.error);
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
  const s = brokerSearch(body, setup) as Search, ids = categoryIds(c.step2, c.step3);
  const snapshot = method === "step2" || method === "step3" ? rcmSearchSnapshot(s, setup) : null;
  const { vehicles, rows } = await stock(db);
  const localGroups = options(vehicles, s, rows, source, ids);
  const reply = snapshot ? await snapshot : null;
  const groups = snapshot ? localGroups.filter(g => interpretRcmStep2(reply, g.q.category).result === "available") : localGroups;
  const carT = carTemplates(c.step2, c.step3), insT = insuranceTemplates(c.step3, c.step2);
  // Mirror RCM's whole step2 payload: brokers read prices from seasonalrates/insuranceoptions as well as availablecars.
  if (method === "step2") return ok(base, rcmStep2Results(groups.map(priced), body, setup, s.pickup, s.dropoff, carT, insT));
  const g = groups.find(x => x.rcmId === Number(body.vehiclecategoryid));
  if (!g) return { status: "ERR", error: "Vehicle category is not available for these dates" };
  const q: any = g.q, pc = priced(g);
  if (method === "step3") return ok(base, { availablecars: [rcmCar(pc, carT, pc.count)], insuranceoptions: rcmInsurance(pc, insT, false), kmcharges: [{ id: 1, name: q.mileage.allowance, totalkmamount: 0, isdefault: true }], optionalfees: fees(q), mandatoryfees: rcmOneWay(pc, false), driverages: setup.driverages, seasonalrates: [rcmSeason(pc)], statetax: 0, taxinclusive: true, taxrate: 0.15 });
  const ins = q.insurance.find((i: any) => String(i.id) === String(body.insuranceid));
  if (!ins) return { status: "ERR", error: "Invalid insuranceid" };
  const extras = selectBrokerExtras(fees(q), body.optionalfees);
  const money = collectedBalance(body, q.rental, ins.total, extras.total, q.after_hours.total, q.one_way_fee || 0, b.data.rcm_credential_ref);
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
  const remark = [`Broker booking from ${b.data.name}, broker reference ${ref}.`, `Insurance: ${ins.name}`, `Extras: ${extras.selected.map((x: any) => `${x.qty ?? 1} x ${x.name}`).join(", ") || "none"}`, `JB rate sent to RCM: NZ$${Number(q.daily_rate || 0).toFixed(2)}/day x ${q.days} days = rental NZ$${Number(q.rental).toFixed(2)}; total NZ$${Number(money.total).toFixed(2)}; collected by the broker NZ$${roundMoney(money.collected).toFixed(2)}.`].join(" ");
  const created = await createRcmBooking({ branch: s.branch, pickup: s.pickup, dropoff: s.dropoff, age: s.age, category: q.category, ...(s.dropoff_branch && s.dropoff_branch !== s.branch ? { dropoff_branch: s.dropoff_branch } : {}), dailyrate: jbDailyRate(q.rental, q.days) }, setup, { name, email, phone }, remark);
  const selectedQuote = { ...q, vehiclecategorytypeid: types[q.vehicle_type] || 0, selected_insurance: ins, selected_extras: extras.selected, extras_total: extras.total, after_hours_total: q.after_hours.total, one_way_fee: q.one_way_fee || 0, dropoff_branch: s.dropoff_branch || s.branch, estimated_total: money.total, branch: s.branch, pickup: s.pickup, dropoff: s.dropoff, source: "broker_api" };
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
