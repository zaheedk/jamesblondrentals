import { test, expect } from 'bun:test';
import { QUOTE_LINK_LIFETIME_MS, validQuoteToken, quoteLinkMatches, publicQuoteSummary } from '../supabase/functions/_shared/rcm-quote-policy';

const now = Date.parse('2026-12-08T00:00:00Z');
const link = { reservation_ref: 'test-reference', email: 'test@example.invalid', expires_at: new Date(now + QUOTE_LINK_LIFETIME_MS).toISOString() };
test('quote credentials require 256-bit hexadecimal tokens, never booking references', () => {
  expect(validQuoteToken('a'.repeat(64))).toBe(true);
  for (const token of ['34694', 'a'.repeat(63), 'g'.repeat(64), 'a'.repeat(65)]) expect(validQuoteToken(token)).toBe(false);
});
test('expired links and links for other bookings or changed emails fail closed', () => {
  expect(quoteLinkMatches(link, 'test-reference', 'TEST@example.invalid', now)).toBe(true);
  expect(quoteLinkMatches(link, 'other-reference', link.email, now)).toBe(false);
  expect(quoteLinkMatches(link, link.reservation_ref, 'other@example.invalid', now)).toBe(false);
  expect(quoteLinkMatches(link, link.reservation_ref, link.email, now + QUOTE_LINK_LIFETIME_MS)).toBe(false);
  expect(quoteLinkMatches({ ...link, expires_at: 'invalid' }, link.reservation_ref, link.email, now)).toBe(false);
});
test('quote links reveal no contact, licence, document or payment-token fields', () => {
  const summary = publicQuoteSummary({ bookinginfo: [{ reservationno: 12345, totalcost: 500, vehiclecategory: 'Van', urlpathfordocuments: 'private', rebillingtoken: 'private' }], customerinfo: [{ firstname: 'Test', lastname: 'Private', email: 'private@example.invalid', address: 'private', license: 'private' }], extrafees: [{ isbondfee: true, fees: 250, private_notes: 'private' }], paymentinfo: [{ token: 'private' }] });
  expect(summary.bookinginfo[0]).toEqual({ reservationno: 12345, totalcost: 500, vehiclecategory: 'Van' });
  expect(summary.customerinfo).toEqual([{ firstname: 'Test' }]);
  expect(summary.extrafees).toEqual([{ isbondfee: true, fees: 250 }]);
  expect(summary).not.toHaveProperty('paymentinfo');
});