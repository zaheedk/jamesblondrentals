import { test, expect } from 'bun:test';
import { matchesReservationSearch, hasReservationSearch } from '../src/lib/reservation-search';
import type { DeskReservation, DeskVehicle } from '../src/lib/reservation-desk';
const row = { reservation_no: '34604', agent_reference: 'AG-123', customer_email: 'test@example.com', customer_last_name: 'Smith', customer_mobile: '021 123 4567', customer_phone: '09 123 4567', vehicle_id: 'v1', status: 'returned', pickup_at: '2020-01-01T00:00:00Z' } as DeskReservation;
const vehicles = [{ id: 'v1', rego: 'NEF673' }] as DeskVehicle[];
test('reservation and agent reference each find the booking', () => {
  expect(matchesReservationSearch(row, { reference: '34604' }, vehicles)).toBe(true);
  expect(matchesReservationSearch(row, { reference: 'ag-123' }, vehicles)).toBe(true);
  expect(matchesReservationSearch(row, { reference: '0000' }, vehicles)).toBe(false);
});
test('email independently finds the booking case insensitively', () => {
  expect(matchesReservationSearch(row, { email: 'TEST@EXAMPLE.COM' }, vehicles)).toBe(true);
  expect(matchesReservationSearch(row, { email: 'other@example.com' }, vehicles)).toBe(false);
});
test('surname independently finds the booking', () => {
  expect(matchesReservationSearch(row, { surname: 'smith' }, vehicles)).toBe(true);
  expect(matchesReservationSearch(row, { surname: 'Jones' }, vehicles)).toBe(false);
});
test('rego independently finds historical returned bookings', () => {
  expect(matchesReservationSearch(row, { rego: 'nef 673' }, vehicles)).toBe(true);
  expect(matchesReservationSearch(row, { rego: 'NEF674' }, vehicles)).toBe(false);
});
test('mobile and phone match regardless of spacing', () => {
  expect(matchesReservationSearch(row, { mobile: '0211234567' }, vehicles)).toBe(true);
  expect(matchesReservationSearch(row, { mobile: '091234567' }, vehicles)).toBe(true);
  expect(matchesReservationSearch(row, { mobile: '0229999999' }, vehicles)).toBe(false);
});
test('either provided field may match, rather than requiring both', () => {
  expect(matchesReservationSearch(row, { surname: 'Jones', rego: 'NEF673' }, vehicles)).toBe(true);
  expect(matchesReservationSearch(row, { surname: 'Jones', rego: 'WRONG' }, vehicles)).toBe(false);
  expect(hasReservationSearch({ reference: '  ' })).toBe(false);
});