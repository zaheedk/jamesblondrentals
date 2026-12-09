// Customer-selectable extras and automatic after-hours fees for public bookings.
// Prices come from the reviewed RCM extras export (source-data.json); category scope is explicit here.
type Row = Record<string, string>;
export interface ExtraOption { id: string; name: string; group: string; unit_price: number; daily: boolean; total: number; max_qty: number }
export interface AfterHours { pickup: boolean; dropoff: boolean; fee: number; total: number }

const PASSENGER = ["Car", "People Mover"];
const CARGO = ["Truck", "Standard Van", "Jumbo Van", "UTE"];
// Extra fee row number -> vehicle types it is offered to (undefined = use the row's own category scope).
const OFFERED: Record<string, { types?: string[]; max: number }> = {
  "56": { types: PASSENGER, max: 3 }, // Child Booster Seat
  "57": { types: PASSENGER, max: 3 }, // Child Seat
  "11": { types: PASSENGER, max: 1 }, // GPS
  "12": { types: CARGO, max: 2 },     // Hand Trolley
  "7": { types: CARGO, max: 1 },      // Big Hand Trolley
  "33": { types: [...CARGO, "TRAILER"], max: 4 }, // Truck Ratchet Straps (Pair)
  "36": { max: 2 },                    // Car Transporter Strops – Car Transporter Trailer only
  "80": { types: ["People Mover"], max: 1 }, // Luggage Trailer (daily)
};
const money = (v: string) => Number(String(v).replace(/[^\d.-]/g, ""));
const round = (v: number) => Math.round(v * 100) / 100;

export function extraOptions(rows: Row[], v: { category: string; vehicle_type: string }, days: number): ExtraOption[] {
  return rows.filter(r => {
    if (r.Location && r.Location !== "ALL") return false;
    if (r["Group Name"] === "Mileage Bundles") return r.Category === v.category; // km bundles are per category
    const o = OFFERED[r["#"]];
    if (!o) return false;
    if (r.Category && r.Category !== v.category) return false;
    if (r["Category Type"] && r["Category Type"] !== v.vehicle_type) return false;
    return !o.types || o.types.includes(v.vehicle_type);
  }).map(r => {
    const unit = money(r.Fees), daily = r.Type === "Daily";
    if (!(unit > 0)) return null;
    return { id: r["#"], name: r["Extra Fee"].replace(/^\+/, "").trim(), group: r["Group Name"] || "Extras", unit_price: unit, daily, total: round(daily ? unit * days : unit), max_qty: r["Group Name"] === "Mileage Bundles" ? 4 : OFFERED[r["#"]].max };
  }).filter((x): x is ExtraOption => !!x);
}

// Location hours and after-hours fees come from staff-editable booking_location_settings.
export interface HourRow { day: number; closed: boolean; open: string; close: string; am_from?: string; am_until?: string; pm_from?: string; pm_until?: string }
export interface LocationHours { hours: HourRow[]; after_hours: boolean; fee: number }
export type HoursConfig = Record<string, LocationHours>;
const within = (t: string, a?: string, b?: string) => !!a && !!b && a < b && t >= a && t <= b;
// "office" = inside office hours, "after" = inside an after-hours window the location allows, "closed" otherwise.
export function timeStatus(cfg: LocationHours | undefined, local: string): "office" | "after" | "closed" {
  if (!cfg || !cfg.hours.length) return "office"; // no hours configured: no restriction, no fee
  const day = new Date(`${local.slice(0, 10)}T12:00:00Z`).getUTCDay(), t = local.slice(11, 16);
  const h = cfg.hours.find(x => x.day === day);
  if (!h) return "closed";
  if (!h.closed && within(t, h.open, h.close)) return "office";
  if (cfg.after_hours && (within(t, h.am_from, h.am_until) || within(t, h.pm_from, h.pm_until))) return "after";
  return "closed";
}
export function checkOpen(config: HoursConfig | undefined, branch: string, pickup: string, dropoff: string, dropoffBranch = branch) {
  if (!config) return;
  if (timeStatus(config[branch], pickup) === "closed") throw new Error("The branch is closed at the chosen pickup time. Please choose a time within its opening hours.");
  if (timeStatus(config[dropoffBranch], dropoff) === "closed") throw new Error("The branch is closed at the chosen return time. Please choose a time within its opening hours.");
}
export function afterHours(config: HoursConfig | undefined, branch: string, pickup: string, dropoff: string, dropoffBranch = branch): AfterHours {
  const pc = config?.[branch], dc = config?.[dropoffBranch];
  const p = timeStatus(pc, pickup) === "after", d = timeStatus(dc, dropoff) === "after";
  const fee = Number(pc?.fee || dc?.fee || 0);
  return { pickup: p, dropoff: d, fee, total: round((p ? Number(pc?.fee || 0) : 0) + (d ? Number(dc?.fee || 0) : 0)) };
}
export function selectExtras(options: ExtraOption[], picked: unknown) {
  if (picked == null) return { selected: [], total: 0 };
  if (!Array.isArray(picked) || picked.length > 20) throw new Error("Choose valid extras.");
  const selected = picked.map(p => {
    const o = options.find(x => x.id === String(p?.id)); const qty = Number(p?.qty);
    if (!o || !Number.isInteger(qty) || qty < 1 || qty > o.max_qty) throw new Error("Choose valid extras.");
    return { id: o.id, name: o.name, qty, unit_price: o.unit_price, daily: o.daily, total: round(o.total * qty) };
  });
  if (new Set(selected.map(s => s.id)).size !== selected.length) throw new Error("Choose valid extras.");
  return { selected, total: round(selected.reduce((s, x) => s + x.total, 0)) };
}
