import { test, expect } from 'bun:test';
import { allocationEligibility, type AllocationEvidence } from '../src/lib/reservation-allocation';
import type { DeskReservation } from '../src/lib/reservation-desk';
const row = { id: 'booking-1', vehicle_id: null, status: 'reservation' } as DeskReservation;
const evidence: AllocationEvidence = { bookingId: row.id, channel: 'website', reserved: true, onlinePaymentVerified: true, quoteAccepted: false, bookingCardVerified: false };
test('reserved website bookings require verified online payment', () => {
  expect(allocationEligibility(row, evidence)).toBe('ready');
  expect(allocationEligibility(row, { ...evidence, onlinePaymentVerified: false })).toBe('excluded');
  expect(allocationEligibility(row, { ...evidence, reserved: false })).toBe('excluded');
});
test('reserved agent API bookings require verified online payment', () => {
  expect(allocationEligibility(row, { ...evidence, channel: 'agent_api' })).toBe('ready');
  expect(allocationEligibility(row, { ...evidence, channel: 'agent_api', onlinePaymentVerified: false })).toBe('excluded');
  expect(allocationEligibility(row, { ...evidence, channel: 'other' })).toBe('excluded');
});
test('accepted quotes qualify only with a card verified on that booking', () => {
  const quote = { ...row, status: 'quotation' };
  const accepted = { ...evidence, reserved: false, onlinePaymentVerified: false, quoteAccepted: true, bookingCardVerified: true };
  expect(allocationEligibility(quote, accepted)).toBe('ready');
  expect(allocationEligibility(quote, { ...accepted, quoteAccepted: false })).toBe('excluded');
  expect(allocationEligibility(quote, { ...accepted, bookingCardVerified: false })).toBe('excluded');
});
test('allocated and cancelled bookings do not belong in the allocation queue', () => {
  expect(allocationEligibility({ ...row, vehicle_id: 'vehicle-1' }, evidence)).toBe('excluded');
  expect(allocationEligibility({ ...row, status: 'cancelled' }, evidence)).toBe('excluded');
});
test('missing evidence and evidence for another booking never qualify', () => {
  expect(allocationEligibility(row)).toBe('unverified');
  expect(allocationEligibility(row, { ...evidence, bookingId: 'booking-2' })).toBe('unverified');
});