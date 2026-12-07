import { test, expect, describe } from 'bun:test';
import { deskFormUrl, deskFormPreset, notifyDeskChanged, DESK_SYNC_KEY } from '../src/lib/reservation-desk';

const id = '00000000-0000-4000-8000-000000000001';
const van = '00000000-0000-4000-8000-000000000002';
const cat = '00000000-0000-4000-8000-000000000003';
const akl = '00000000-0000-4000-8000-000000000004';

const query = (url: string) => new URL(url, 'http://localhost').searchParams;

describe('booking forms open in their own window', () => {
  test('the form address names the booking it edits', () => {
    const q = query(deskFormUrl('/admin/management', { form: id }));
    expect(q.get('view')).toBe('reservations');
    expect(q.get('desk-form')).toBe(id);
    expect(q.get('kind')).toBe(null);
  });

  test('a new booking keeps its preset through the address, including the pickup instant', () => {
    const url = deskFormUrl('/admin/management', { form: 'new', kind: 'reservation', vehicle: van, category: cat, location: akl, pickup: '2026-12-10T20:00:00.000Z', back: '2026-12-12T20:00:00.000Z' });
    const preset = deskFormPreset(query(url));
    expect(preset.status).toBe('reservation');
    expect(preset.vehicle_id).toBe(van);
    expect(preset.category_id).toBe(cat);
    expect(preset.pickup_location_id).toBe(akl);
    expect(preset.return_location_id).toBe(akl);
    expect(preset.pickup_at).toBe('2026-12-10T20:00:00.000Z');
    expect(preset.return_at).toBe('2026-12-12T20:00:00.000Z');
  });

  test('an offset pickup instant survives the address round trip unchanged', () => {
    const preset = deskFormPreset(query(deskFormUrl('/admin/management', { form: 'new', kind: 'quotation', pickup: '2027-01-05T08:00:00+13:00' })));
    expect(preset.pickup_at).toBe('2027-01-05T08:00:00+13:00');
    expect(preset.status).toBe('quotation');
    expect(preset.vehicle_id).toBe(undefined);
  });

  test('a form opened without a preset still starts as a reservation draft', () => {
    const preset = deskFormPreset(query(deskFormUrl('/admin/management', { form: 'new' })));
    expect(preset.status).toBe('reservation');
    expect(preset.pickup_at).toBe(undefined);
    expect(preset.pickup_location_id).toBe(undefined);
  });

  test('a save tells every other open window to reload its drafts', () => {
    const written: string[] = [];
    const store = { setItem: (key: string, value: string) => { written.push(key + '=' + value); } };
    const previous = (globalThis as { localStorage?: unknown }).localStorage;
    (globalThis as { localStorage?: unknown }).localStorage = store;
    try {
      notifyDeskChanged();
      notifyDeskChanged();
    } finally {
      (globalThis as { localStorage?: unknown }).localStorage = previous;
    }
    expect(written.length).toBe(2);
    expect(written.every(line => line.startsWith(DESK_SYNC_KEY + '='))).toBe(true);
    expect(Number(written[1].split('=')[1]) >= Number(written[0].split('=')[1])).toBe(true);
  });
});
