import { describe, expect, test } from 'bun:test';
import { reservationSheetDays, shiftSheetDate, sheetDefaultWindow, SHEET_PAST_DAYS, SHEET_FUTURE_DAYS } from '../src/lib/reservation-sheet-dates';

describe('reservation sheet date range', () => {
  test('opens three days in the past and thirty-five days in the future', () => {
    const w = sheetDefaultWindow('2026-12-08');
    expect(w.from).toBe('2026-12-05');
    expect(w.to).toBe('2027-01-12');
    expect(reservationSheetDays(w.from, w.to).length).toBe(SHEET_PAST_DAYS + SHEET_FUTURE_DAYS + 1);
  });
  test('keeps the window across a year change', () => {
    const w = sheetDefaultWindow('2026-12-30');
    expect(w.from).toBe('2026-12-27');
    expect(w.to).toBe('2027-02-03');
  });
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