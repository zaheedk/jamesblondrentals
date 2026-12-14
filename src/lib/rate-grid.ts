import type { SetupConfigRecord } from './booking-system-setup';

export type RateCell = { value: number | null; revision: number };
export type RateGrid = Record<string, Record<string, RateCell>>; // category -> band -> cell
export type ManagedStaff = { staff_role: string; access_level: string; location_id: string | null } | null | undefined;

/** Locations a staff member may manage rates for. Location managers/operators: only their own. */
export function manageableLocations<T extends { id: string }>(locations: T[], staff: ManagedStaff): T[] {
  if (staff && staff.staff_role !== 'company_admin' && ['location_manager', 'location_operator'].includes(staff.access_level)) {
    return locations.filter(l => l.id === staff.location_id);
  }
  return locations;
}

export function buildRateGrid(records: SetupConfigRecord[], location: string, season: string | null): RateGrid {
  const grid: RateGrid = {};
  for (const r of records) {
    if (r.kind !== 'rate' || !r.active || r.data.location_id !== location) continue;
    if ((r.data.season_id ?? null) !== season) continue;
    const c = String(r.data.category_id), b = String(r.data.band_id);
    (grid[c] ||= {})[b] = { value: Number(r.data.daily_rate), revision: r.revision };
  }
  return grid;
}

export type RateChange = { category_id: string; band_id: string; daily_rate: number | null; revision: number };
/** Cells whose draft differs from the saved grid, in the shape the save action accepts. */
export function rateChanges(saved: RateGrid, draft: Record<string, Record<string, number | null>>): RateChange[] {
  const out: RateChange[] = [];
  for (const [c, bands] of Object.entries(draft)) for (const [b, v] of Object.entries(bands)) {
    const cell = saved[c]?.[b];
    const before = cell?.value ?? null;
    if (before === v) continue;
    if (before === null && v === null) continue;
    out.push({ category_id: c, band_id: b, daily_rate: v, revision: cell?.revision ?? 0 });
  }
  return out;
}

/** Percentage adjustment, rounded to whole dollars; blanks stay blank. */
export function adjustRate(value: number | null, percent: number): number | null {
  if (value == null) return null;
  return Math.max(0, Math.round(value * (1 + percent / 100)));
}

/** Parses a typed cell: blank clears the rate, otherwise a non-negative amount with up to 2 decimals. */
export function parseRateInput(text: string): number | null | 'invalid' {
  const t = text.trim().replace(/^\$/, '');
  if (t === '') return null;
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return 'invalid';
  const n = Number(t);
  return n > 1000000 ? 'invalid' : n;
}

/** Longer hires should never cost more per day than shorter ones; returns band ids that break that. */
export function rateOrderWarnings(row: Record<string, number | null>, bandOrder: string[]): string[] {
  const out: string[] = []; let prev: number | null = null;
  for (const b of bandOrder) { const v = row[b]; if (v == null) continue; if (prev != null && v > prev) out.push(b); prev = v; }
  return out;
}
