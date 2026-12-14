import { describe, it, expect } from 'vitest';
import { manageableLocations, buildRateGrid, rateChanges, adjustRate, parseRateInput, rateOrderWarnings } from '../src/lib/rate-grid';

const locs = [{ id: 'akl' }, { id: 'hml' }];
const rec = (id: string, loc: string, season: string | null, cat: string, band: string, rate: number, revision = 1) =>
  ({ id, kind: 'rate', name: '', code: '', rcm_id: null, active: true, revision, notes: '', data: { location_id: loc, season_id: season ?? undefined, category_id: cat, band_id: band, daily_rate: rate } });

describe('rate grid', () => {
  it('location managers and operators manage only their own location', () => {
    expect(manageableLocations(locs, { staff_role: 'standard', access_level: 'location_manager', location_id: 'hml' })).toEqual([{ id: 'hml' }]);
    expect(manageableLocations(locs, { staff_role: 'standard', access_level: 'location_operator', location_id: 'akl' })).toEqual([{ id: 'akl' }]);
    expect(manageableLocations(locs, { staff_role: 'standard', access_level: 'head_office_manager', location_id: null })).toHaveLength(2);
    expect(manageableLocations(locs, null)).toHaveLength(2);
  });
  it('builds a grid for one location and season only', () => {
    const g = buildRateGrid([rec('1', 'akl', 's1', 'c', 'b', 100), rec('2', 'hml', 's1', 'c', 'b', 90), rec('3', 'akl', 's2', 'c', 'b', 80)], 'akl', 's1');
    expect(g).toEqual({ c: { b: { value: 100, revision: 1 } } });
  });
  it('sends only changed cells with their revisions', () => {
    const saved = { c: { b1: { value: 100, revision: 3 }, b2: { value: 90, revision: 1 } } };
    expect(rateChanges(saved, { c: { b1: 100, b2: 95, b3: 80 }, d: { b1: null } })).toEqual([
      { category_id: 'c', band_id: 'b2', daily_rate: 95, revision: 1 },
      { category_id: 'c', band_id: 'b3', daily_rate: 80, revision: 0 },
    ]);
  });
  it('adjusts by percent rounded to whole dollars', () => {
    expect(adjustRate(120, 10)).toBe(132);
    expect(adjustRate(99, -5)).toBe(94);
    expect(adjustRate(null, 10)).toBeNull();
  });
  it('parses typed rates', () => {
    expect(parseRateInput(' $120.50 ')).toBe(120.5);
    expect(parseRateInput('')).toBeNull();
    expect(parseRateInput('-5')).toBe('invalid');
    expect(parseRateInput('12.345')).toBe('invalid');
  });
  it('flags a longer-hire rate above a shorter one', () => {
    expect(rateOrderWarnings({ a: 100, b: 110, c: 90 }, ['a', 'b', 'c'])).toEqual(['b']);
  });
});
