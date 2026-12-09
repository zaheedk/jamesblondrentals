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

// Owner-supplied office hours (RCM Location Hours, Dec 2026). null = closed that weekday. Sunday = 0.
const H = (open: string, close: string) => ({ open, close });
const week = (h: { open: string; close: string } | null, days = [0, 1, 2, 3, 4, 5, 6]) => Array.from({ length: 7 }, (_, d) => days.includes(d) ? h : null);
export const OFFICE_HOURS: Record<string, ({ open: string; close: string } | null)[] | "24h"> = {
  AKL: week(H("08:00", "17:00")),
  AAP: week(H("08:00", "17:00")),
  CAP: week(H("08:00", "16:55")),
  HML: week(H("08:00", "17:00")),
  WLG: week(H("08:00", "17:00"), [1, 2, 3, 4, 5, 6]),
  WLGAP: "24h",
};
export const AFTER_HOURS_FEE = 30; // per after-hours pickup and per after-hours drop-off (owner-confirmed)

function outside(branch: string, local: string) {
  const hours = OFFICE_HOURS[branch];
  if (!hours || hours === "24h") return false; // unknown branches are never charged automatically
  const day = new Date(`${local.slice(0, 10)}T12:00:00Z`).getUTCDay();
  const h = hours[day], t = local.slice(11, 16);
  return !h || t < h.open || t > h.close;
}
export function afterHours(branch: string, pickup: string, dropoff: string, dropoffBranch = branch): AfterHours {
  const p = outside(branch, pickup), d = outside(dropoffBranch, dropoff);
  return { pickup: p, dropoff: d, fee: AFTER_HOURS_FEE, total: AFTER_HOURS_FEE * (Number(p) + Number(d)) };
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
