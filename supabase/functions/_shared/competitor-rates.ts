// Competitor price collection for the staff Competitor rates screen: which hires to price each day
// and how the comparison site's results page is read. Pure, so the browser tests can run it.
export interface Season { id: string; start: string; end: string }
export interface Band { id: string; from: number; to: number }
export interface Sample { pickup: string; days: number }
export interface Quote { vehicle_class: string; vehicle: string; supplier: string; total: number; daily_rate: number }
export interface CollectionWatch { location_id: string; market_code: string; car_group: string }
export interface CollectionScope { location_id?: string; market?: string; car_group?: string }

/** A manual check may cover one vehicle group, every group at one location, or every permitted location. */
export function watchInScope(watch: CollectionWatch, scope: CollectionScope): boolean {
  return (!scope.location_id || watch.location_id === scope.location_id)
    && (!scope.market || watch.market_code === scope.market)
    && (scope.car_group === undefined || watch.car_group === scope.car_group);
}

/** Pacing for the comparison service: a few pages at a time, a ceiling per minute, and a pause when it says slow down. */
export const PACING = { wave: 3, perCall: 6, perMinute: 12, pauseSeconds: 90 };
/** How many comparison pages this call may start, and how long the caller should wait when it may start none. */
export function collectionBudget(state: { pausedSecondsAgo: number | null; startedLastMinute: number }): { allow: number; waitSeconds: number } {
  if (state.pausedSecondsAgo != null && state.pausedSecondsAgo < PACING.pauseSeconds) return { allow: 0, waitSeconds: Math.ceil(PACING.pauseSeconds - state.pausedSecondsAgo) };
  const allow = Math.max(0, Math.min(PACING.perCall, PACING.perMinute - state.startedLastMinute));
  return { allow, waitSeconds: allow ? 0 : 20 };
}

const DAY = 86400000;
export const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const gap = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);

/** One hire length that stands for a rate band: 1, 2, 4, 10, 18 and 25 days for the usual six bands. */
export const bandDays = (b: Band) => b.from + Math.floor(Math.min((b.to || b.from + 6) - b.from, 6) / 2);

/** A pickup date inside the season, a week or more ahead where the season allows; null once the season is over. */
export function sampleDate(season: Season, days: number, today: string): string | null {
  const from = (lead: number) => { const d = addDays(today, lead); return season.start > d ? season.start : d; };
  let start = from(7);
  if (start >= season.end) start = from(2);
  if (start >= season.end) return null;
  return addDays(start, Math.max(0, Math.min(14, Math.floor((gap(start, season.end) - days) / 2))));
}

/** The hires to price today: one per band for every season that is running or starts within the horizon. */
export function planSamples(seasons: Season[], bands: Band[], today: string, horizonDays = 120): Sample[] {
  const out = new Map<string, Sample>(), limit = addDays(today, horizonDays);
  for (const s of seasons) {
    if (!s.start || !s.end || s.end <= today || s.start > limit) continue;
    for (const b of bands) {
      const days = bandDays(b), pickup = sampleDate(s, days, today);
      if (pickup) out.set(`${pickup}|${days}`, { pickup, days });
    }
  }
  return [...out.values()].sort((a, b) => a.pickup.localeCompare(b.pickup) || a.days - b.days);
}

/** The comparison site's results page for one airport market, hire and car group. */
export function searchUrl(market: string, carGroup: string, s: Sample): string {
  const [py, pm, pd] = s.pickup.split("-").map(Number), [dy, dm, dd] = addDays(s.pickup, s.days).split("-").map(Number);
  const q = new URLSearchParams({ locationIata: market, dropLocationIata: market, puDay: String(pd), puMonth: String(pm), puYear: String(py), puHour: "10", puMinute: "0",
    doDay: String(dd), doMonth: String(dm), doYear: String(dy), doHour: "10", doMinute: "0", driversAge: "30", prefcurrency: "NZD" });
  if (carGroup) q.set("filterCriteria_carCategory", carGroup);
  return `https://www.rentalcars.com/search-results?${q}`;
}

/** Reads the offers out of the results page text. Offers in another currency or for another hire length are left out. */
export function parseOffers(markdown: string, days: number): Quote[] {
  const out: Quote[] = [];
  for (const block of markdown.split(/^## /m).slice(1)) {
    const lines = block.split("\n").map(l => l.trim()).filter(Boolean);
    const length = /Price for (\d+) days?:/.exec(block);
    const price = /Price for \d+ days?:\s*NZD\s*([\d,]+(?:\.\d+)?)/.exec(block.replace(/\u00a0/g, " "));
    if (!lines.length || !length || Number(length[1]) !== days || !price) continue;
    const total = Number(price[1].replace(/,/g, ""));
    if (!(total > 0)) continue;
    out.push({
      vehicle_class: lines[0].slice(0, 60),
      vehicle: (/^(.+?) or similar/m.exec(block)?.[1] || "").trim().slice(0, 80),
      supplier: (/Supplied by ([^\]\n]+)\]/.exec(block)?.[1] || "").trim().slice(0, 60),
      total, daily_rate: Math.round(total / days * 100) / 100,
    });
  }
  return out;
}

const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, "");
/** Offers in the watched vehicle classes, without our own listings. */
export const comparableOffers = (offers: Quote[], classes: string[]) =>
  offers.filter(o => classes.some(c => norm(c) === norm(o.vehicle_class)) && !norm(o.supplier).includes("jamesblond"));
