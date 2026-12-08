import { describe, expect, it } from 'vitest';
import { vehicleCurrentLocation } from '@/lib/reservation-desk';
const v = { id: 'v1', branch: 'AKL' } as never;
const locs = [{ id: 'akl', code: 'AKL' }, { id: 'wlg', code: 'WLG' }] as never;
const r = (id: string, ret: string, loc: string, status = 'reservation') => ({ id, vehicle_id: 'v1', status, return_at: ret, return_location_id: loc }) as never;
describe('vehicle current location', () => {
  it('uses the latest earlier drop-off', () => expect(vehicleCurrentLocation(v, [r('a', '2026-12-01T00:00:00Z', 'akl'), r('b', '2026-12-05T00:00:00Z', 'wlg')], locs, '2026-12-10T00:00:00Z')).toBe('wlg'));
  it('ignores later bookings, quotes and cancellations', () => expect(vehicleCurrentLocation(v, [r('b', '2026-12-20T00:00:00Z', 'wlg'), r('c', '2026-12-05T00:00:00Z', 'wlg', 'cancelled')], locs, '2026-12-10T00:00:00Z')).toBe('akl'));
});
