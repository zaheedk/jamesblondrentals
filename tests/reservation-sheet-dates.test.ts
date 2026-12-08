import { describe, expect, test } from 'bun:test';
import { reservationSheetDays, shiftSheetDate } from '../src/lib/reservation-sheet-dates';

describe('reservation sheet date range', () => {
  test('shows more than 30 days and includes the selected to date', () => {
    const days = reservationSheetDays('2026-12-08', '2027-02-08');
    expect(days.length).toBe(63);
    expect(days[0]).toBe('2026-12-08');
    expect(days.at(-1)).toBe('2027-02-08');
  });
  test('allows a single day', () => {
    expect(reservationSheetDays('2026-12-08', '2026-12-08')).toEqual(['2026-12-08']);
  });
  test('rejects reversed or invalid ranges', () => {
    expect(reservationSheetDays('2026-12-08', '2026-12-07')).toEqual([]);
    expect(reservationSheetDays('invalid', '2026-12-08')).toEqual([]);
  });
  test('fortnight navigation preserves the selected range length', () => {
    expect(reservationSheetDays(shiftSheetDate('2026-12-08', 14), shiftSheetDate('2027-02-08', 14)).length).toBe(63);
  });
});