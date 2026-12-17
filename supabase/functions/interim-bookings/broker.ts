// Own-system broker replies in RCM agent API v3.2 shape, selected server-side at the shared broker endpoint.
import { available, quote, servable, timestamp, type Occupancy, type Search, type Source, type Vehicle } from "./engine.ts";
import { brokerSearch, brokerReference, bookingResults, collectedBalance, record, records, roundMoney, selectBrokerExtras, normalizedName, type RecordValue } from "../_shared/broker-jb-policy.ts";
import { alertUncheckedBooking, checkRcmAvailability, interpretRcmStep2, rcmSearchSnapshot } from "../_shared/rcm-availability.ts";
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
async function owned(db: Db, broker: string, body: RecordValue) {
  const n = String(body.reservationref ?? body.reservationno ?? "").replace(/\D/g, "").padStart(5, "0");
  if (!/^\d{5}$/.test(n)) throw new Error("Booking not found");
  const r = await db.from("booking_broker_reservations").select("*,interim_reservations!inner(booking_number,status)").eq("broker_id", broker).eq("interim_reservations.booking_number", n).maybeSingle(); fail(r.error);
  if (!r.data) throw new Error("Booking not found");
  return { ...r.data, booking_number: r.data.interim_reservations.booking_number, status: r.data.interim_reservations.status };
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
    const r = await db.rpc("broker_booking_cancel", { _broker: brokerId, _booking: row.id, _reason: `Broker cancellation ${String(body.reasonid ?? "")}`.trim() }); fail(r.error);
    // Our website key cannot cancel in RCM (live test, 14 Dec 2026), so staff cancel the RCM copy by hand.
    const rcmNo = String(record(record(row.quote).rcm_booking).reservationno || "");
    if (rcmNo) await alertRcmStaff(`broker-cancel-${row.id}`, "Broker cancelled a booking: please cancel it in RCM", [`Broker: ${b.data.name}`, `Our booking number: ${row.booking_number}`, `RCM booking number: ${rcmNo}`, "It is cancelled in our system. Please cancel the matching booking in RCM."]);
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
  const rcm = await checkRcmAvailability({ branch: s.branch, dropoff_branch: s.dropoff_branch, pickup: s.pickup, dropoff: s.dropoff, age: s.age, category: q.category }, setup);
  if (rcm.result === "unavailable" || (rcm.result !== "available" && !g.free)) return { status: "ERR", error: "Vehicle category is not available for these dates" };
  if (name.length < 2 || name.length > 120 || !/^[^\s@]+@[^\s@]+[.][^\s@]+$/.test(email) || phone.length < 8 || phone.length > 25) return { status: "ERR", error: "Invalid booking details" };
  // Owner rule (17 Dec 2026): a broker booking is created in RCM at our rate before it is saved here.
  // A repeated broker reference never creates a second RCM booking, and an unclear RCM answer is never retried.
  const prior = await db.from("booking_broker_reservations").select("id").eq("broker_id", brokerId).eq("agent_reference", ref.slice(0, 100)).maybeSingle(); fail(prior.error);
  let rcmBooking: RecordValue | null = null, rcmFailure: RecordValue | null = null;
  if (!prior.data) {
    const remark = [`Broker booking from ${b.data.name}, broker reference ${ref}.`, `Insurance: ${ins.name}`, `Extras: ${extras.selected.map((x: any) => `${x.qty ?? 1} x ${x.name}`).join(", ") || "none"}`, `JB rate sent to RCM: NZ$${Number(q.daily_rate || 0).toFixed(2)}/day x ${q.days} days = rental NZ$${Number(q.rental).toFixed(2)}; total NZ$${Number(money.total).toFixed(2)}; collected by the broker NZ$${roundMoney(money.collected).toFixed(2)}.`].join(" ");
    const created = await createRcmBooking({ branch: s.branch, pickup: s.pickup, dropoff: s.dropoff, age: s.age, category: q.category, ...(s.dropoff_branch && s.dropoff_branch !== s.branch ? { dropoff_branch: s.dropoff_branch } : {}), dailyrate: jbDailyRate(q.rental, q.days) }, setup, { name, email, phone }, remark);
    if (created.result === "refused") return { status: "ERR", error: /fully booked|not available/i.test(created.reason) ? "Vehicle category is not available for these dates" : "Booking could not be created. Please try again shortly." };
    if (created.result === "booked") rcmBooking = { reservationref: created.reservationref, reservationno: created.reservationno, booked_at: created.at };
    else {
      rcmFailure = { result: created.result, reason: created.reason, at: new Date().toISOString() };
      await alertRcmStaff(`broker-unclear-${brokerId}-${ref}`, "Broker booking may be missing from RCM", [`Broker: ${b.data.name}, reference ${ref}`, `Category: ${q.category}`, `Branch: ${s.branch}`, `Pickup: ${s.pickup}`, `Return: ${s.dropoff}`, `Customer: ${name}, ${email}, ${phone}`, `RCM said: ${created.reason}`, "The booking is saved in our system. Please check RCM and create it there if it is missing; it was not retried automatically."]);
    }
  }
  const selectedQuote = { ...(rcmBooking ? { rcm_booking: rcmBooking } : {}), ...(rcmFailure ? { rcm_booking_failure: rcmFailure } : {}), ...q, vehiclecategorytypeid: types[q.vehicle_type] || 0, selected_insurance: ins, selected_extras: extras.selected, extras_total: extras.total, after_hours_total: q.after_hours.total, one_way_fee: q.one_way_fee || 0, dropoff_branch: s.dropoff_branch || s.branch, estimated_total: money.total, branch: s.branch, pickup: s.pickup, dropoff: s.dropoff, source: "broker_api", rcm_check: rcm, rcm_override: rcm.result === "available" };
  const r = await db.rpc("broker_booking_save", { _broker: brokerId, _reference: ref.slice(0, 100), _hash: await hash(body), _payload: body, _quote: selectedQuote, _candidates: rcm.result === "available" ? g.ids : g.ids.slice(0, g.free), _branch: s.branch, _start: new Date(timestamp(s.pickup)).toISOString(), _end: new Date(timestamp(s.dropoff)).toISOString(), _name: name, _email: email, _phone: phone, _age: s.age, _collected: roundMoney(money.collected) });
  if (r.error) {
    // The RCM booking exists but our record failed: staff must reconcile, the broker must not assume success.
    if (rcmBooking) await alertRcmStaff(`broker-orphan-${brokerId}-${ref}`, "Broker booking is in RCM but was not saved in our system", [`Broker: ${b.data.name}, reference ${ref}`, `RCM booking number: ${rcmBooking.reservationno}`, `Customer: ${name}, ${email}, ${phone}`, `Our system said: ${r.error.message}`, "Please check this booking in RCM and tell the broker its status."]);
    fail(r.error);
  }
  await alertUncheckedBooking(`broker-${brokerId}-${ref}`, [`Broker booking from ${b.data.name}, broker reference ${ref}`, `Category: ${q.category}`, `Branch: ${s.branch}${s.dropoff_branch ? ` → ${s.dropoff_branch} (one-way fee $${q.one_way_fee})` : ""}`, `Pickup: ${s.pickup}`, `Return: ${s.dropoff}`, `Customer: ${name}, ${email}, ${phone}`], rcm);
  const flagged = { agentinfo: records(base.agentinfo).map(a => ({ ...a, agentcollected: money.collected > 0 ? "1" : "0" })) };
  return ok(flagged, bookingResults(r.data));
}
