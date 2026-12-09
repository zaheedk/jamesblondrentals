import { expect, test } from 'vitest';
import { eligibleMileage, excessKmCharge } from '@/lib/reservation-pricing';
const rec = (id: string, d: object) => ({ id, kind: 'mileage', name: id, active: true, data: { from_day: 1, to_day: 0, date_range: false, is_default: true, daily_rate: 0, max_charge: 0, unlimited: false, included_km: 0, additional_per_km: 0, ...d } }) as never;
const ctx = { categoryId: 'van', pickupLocationId: 'akl', rateLocationId: 'akl', categoryTypeId: null } as never;
test('category option replaces the All Category option', () => {
  const out = eligibleMileage([rec('all', { unlimited: true }), rec('van', { category_id: 'van', additional_per_km: 0.25, included_km: 100 })], ctx, 3);
  expect(out.map((r: { id: string }) => r.id)).toEqual(['van']);
});
test('All Category option applies when the category has none', () => {
  expect(eligibleMileage([rec('all', { unlimited: true }), rec('ute', { category_id: 'ute' })], ctx, 3).map((r: { id: string }) => r.id)).toEqual(['all']);
});
test('Premium Cargo Van: 100 km/day free, $0.25/km after', () => {
  expect(excessKmCharge(rec('v', { included_km: 100, additional_per_km: 0.25 }), 3, 450)?.total).toBe(37.5);
});
test('2 Ton Box: every km at $0.44', () => expect(excessKmCharge(rec('t', { additional_per_km: 0.44 }), 2, 200)?.total).toBe(88));
test('unlimited never charges', () => expect(excessKmCharge(rec('m', { unlimited: true }), 2, 900)).toBeNull());
