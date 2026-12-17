// Owner rule (18 Dec 2026): for the website and brokers our system supplies only the hire rate.
// Availability, days, discounts, insurance, extras, fees, booking and payment all stay RCM's own.
import { normalizedName, record, records, roundMoney, type RecordValue } from "./broker-jb-policy.ts";

export interface RateTable {
  bands: { id: string; from: number; to: number }[];
  seasons: { id: string; start: string; end: string; isDefault: boolean }[];
  categories: Map<string, string>;   // normalised category name -> category id
  rates: Map<string, number>;        // `${category}|${season}|${band}` -> daily rate
}
// Long passenger hires keep the 15-21 day rate through the summer peak (owner pricing rule).
const PEAK_FROM = "2026-11-01", PEAK_TO = "2027-01-05";
const dayAfter = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** Our hire rate for RCM's own count of days; null when the staff rate screen has no single rate for every day. */
export function hireRate(t: RateTable, category: string, pickupDate: string, days: number, passenger: boolean): { daily: number; rental: number } | null {
  if (!Number.isInteger(days) || days < 1 || !/^\d{4}-\d{2}-\d{2}$/.test(pickupDate)) return null;
  const cat = t.categories.get(normalizedName(category));
  const bands = [...t.bands].sort((a, b) => a.from - b.from), top = bands[bands.length - 1];
  const band = bands.find(b => b.from <= days && days <= b.to) ?? (top && days > top.to ? top : undefined);
  if (!cat || !band) return null;
  const fallback = t.seasons.find(s => s.isDefault);
  const floor = passenger && band === top && bands.length > 1 ? bands[bands.length - 2] : null;
  let rental = 0;
  for (let i = 0; i < days; i++) {
    const day = dayAfter(pickupDate, i);
    const dated = t.seasons.filter(s => !s.isDefault && s.start <= day && day < s.end && t.rates.has(`${cat}|${s.id}|${band.id}`));
    if (dated.length > 1) return null;
    const season = dated[0] ?? fallback;
    let rate = season ? t.rates.get(`${cat}|${season.id}|${band.id}`) : undefined;
    if (!(Number(rate) > 0)) return null;
    if (floor && season && day >= PEAK_FROM && day <= PEAK_TO) {
      const held = t.rates.get(`${cat}|${season.id}|${floor.id}`);
      if (!(Number(held) > 0)) return null;
      rate = Math.max(rate!, held!);
    }
    rental += rate!;
  }
  rental = roundMoney(rental);
  return { daily: roundMoney(rental / days), rental };
}

export interface JbRate { daily: number; rcmDaily: number }
/**
 * Puts our hire rate into an RCM step2/step3 reply. RCM's own discount share, days, fees and every other
 * field are kept; hourly hires and categories our rate screen cannot price keep RCM's rate.
 * `rates` lists only the categories whose rate differs from RCM's, keyed by RCM category id.
 */
export function overlayJbRates(results: RecordValue, t: RateTable, pickupDate: string) {
  const rates = new Map<number, JbRate>(), scale = new Map<string, { f: number; before: number; after: number }>();
  const cars = records(results.availablecars).map(car => {
    const days = Number(car.numberofdays), before = Number(car.totalratebeforediscount);
    if (!(before > 0) || Number(car.numberofhours) > 0 || Number(car.freedays) > 0) return car;
    const ours = hireRate(t, String(car.vehiclecategory), pickupDate, days, [1, 4].includes(Number(car.vehiclecategorytypeid)));
    if (!ours || Math.abs(ours.rental - before) < 0.005) return car;
    const f = ours.rental / before, wasAfter = Number(car.totalrateafterdiscount) || before, after = roundMoney(wasAfter * f);
    rates.set(Number(car.vehiclecategoryid), { daily: ours.daily, rcmDaily: roundMoney(before / days) });
    scale.set(String(car.vehiclecategoryid), { f, before: wasAfter, after });
    return { ...car, avgrate: roundMoney(Number(car.avgrate) * f), totalratebeforediscount: ours.rental, totalrateafterdiscount: after, totaldiscountamount: roundMoney(ours.rental - after), discounteddailyrate: roundMoney(Number(car.discounteddailyrate) * f) };
  });
  if (!rates.size) return { results, rates };
  const seasonal = records(results.seasonalrates).map(row => {
    const s = scale.get(String(row.vehiclecategoryid));
    if (!s) return row;
    const x = (k: string) => roundMoney(Number(row[k] || 0) * s.f);
    return { ...row, dailyratebeforediscount: x("dailyratebeforediscount"), dailyrateafterdiscount: x("dailyrateafterdiscount"), ratesubtotal: x("ratesubtotal"), rateperiod_rateafterdiscount: x("rateperiod_rateafterdiscount"), rateperiod_dailyrateafterdiscountforremainingdays: x("rateperiod_dailyrateafterdiscountforremainingdays") };
  });
  // Rounding must not leave the season lines a cent away from the category total they add up to.
  for (const [id, s] of scale) {
    const before = records(results.seasonalrates).filter(r => String(r.vehiclecategoryid) === id), mine = seasonal.filter(r => String(r.vehiclecategoryid) === id);
    if (!mine.length || Math.abs(before.reduce((a, r) => a + Number(r.ratesubtotal || 0), 0) - s.before) > 0.01) continue;
    const last = mine[mine.length - 1];
    last.ratesubtotal = roundMoney(Number(last.ratesubtotal) + s.after - mine.reduce((a, r) => a + Number(r.ratesubtotal || 0), 0));
  }
  return { results: { ...results, availablecars: cars, seasonalrates: seasonal }, rates };
}

// Branches that share another branch's rate card.
const RATE_LOCATION: Record<string, string> = { wellingtonairport: "wellingtoncbd" };
const cache = new Map<string, { at: number; table: Promise<RateTable | null> }>();
type Db = any;
/** The staff-managed rate card (Rates screen) for one pickup location, cached briefly per function instance; concurrent callers share one load. */
export function loadRateTable(db: Db, location: string): Promise<RateTable | null> {
  const wanted = normalizedName(location), key = RATE_LOCATION[wanted] || wanted, hit = cache.get(key);
  if (hit && Date.now() - hit.at < 5 * 60000) return hit.table;
  const table = readRateTable(db, key);
  cache.set(key, { at: Date.now(), table });
  // A failed load is not remembered, so the next request tries again.
  table.catch(() => { if (cache.get(key)?.table === table) cache.delete(key); });
  return table;
}
async function readRateTable(db: Db, key: string): Promise<RateTable | null> {
  const check = <T>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data; };
  const branch = (check(await db.from("branches").select("id,name")) as RecordValue[]).find(b => normalizedName(b.name) === key);
  if (!branch) return null;
  const setup = (kind: string) => db.from("booking_system_setup").select("id,data").eq("kind", kind).eq("active", true);
  const ratePage = (from: number) => setup("rate").eq("data->>location_id", branch.id).order("id").range(from, from + 999);
  const [bands, seasons, cats, first] = await Promise.all([setup("rate_band"), setup("season").eq("data->>location_id", branch.id), db.from("vehicle_categories").select("id,name"), ratePage(0)]);
  const rows = [...(check(first) as RecordValue[])];
  for (let from = 1000; rows.length === from; from += 1000) rows.push(...(check(await ratePage(from)) as RecordValue[]));
  const table: RateTable = {
    bands: (check(bands) as RecordValue[]).map(b => ({ id: String(b.id), from: Number(record(b.data).from_day), to: Number(record(b.data).to_day) || Infinity })),
    seasons: (check(seasons) as RecordValue[]).map(s => ({ id: String(s.id), start: String(record(s.data).start_date || ""), end: String(record(s.data).end_date || ""), isDefault: record(s.data).is_default === true })),
    categories: new Map((check(cats) as RecordValue[]).map(c => [normalizedName(c.name), String(c.id)])),
    rates: new Map(rows.map(r => { const d = record(r.data); return [`${d.category_id}|${d.season_id}|${d.band_id}`, Number(d.daily_rate)]; })),
  };
  return table;
}

const isoDate = (v: unknown) => { const s = String(v ?? ""), m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s); return m ? `${m[3]}-${m[2]}-${m[1]}` : s.slice(0, 10); };
/** RCM step2/step3 results with our hire rate applied for the pickup branch RCM names in the reply. */
export async function applyJbRates(db: Db, results: RecordValue, pickupDate: unknown) {
  const pickup = records(results.locationfees).find(l => String(l.loctype).toLowerCase() === "pickup" || Number(l.loctypeid) === 1);
  const table = pickup?.location ? await loadRateTable(db, String(pickup.location)) : null;
  return table ? overlayJbRates(results, table, isoDate(pickupDate)) : { results, rates: new Map<number, JbRate>() };
}
