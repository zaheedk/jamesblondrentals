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
  expect(summary.extrafees).toEqual([{ name: '', isbondfee: true, isinsurancefee: false, isoptionalfee: false, qty: 0, fees: 250, totalfeeamount: 0 }]);
  expect(summary.rateinfo).toEqual([]);
  expect(summary).not.toHaveProperty('paymentinfo');
});
test('quote summary keeps the quoted rate, kilometre charge and chosen extras so the quote page can list them', () => {
  const summary = publicQuoteSummary({ bookinginfo: [{ reservationno: 1, kmcharges_description: 'Charge per kms $ 0.44' }], customerinfo: [{ firstname: 'T' }], extrafees: [{ name: '100 KMS Bundle - 10% Discount', isoptionalfee: true, qty: 2, fees: 40, totalfeeamount: 80, glcode: 'private' }], rateinfo: [{ numberofdays: 1, dailyrateafterdiscount: 65, discountdescription: 'EarlyWeek50', ratesubtotal: 65, internal: 'x' }] });
  expect(summary.bookinginfo[0]).toEqual({ reservationno: 1, kmcharges_description: 'Charge per kms $ 0.44' });
  expect(summary.extrafees).toEqual([{ name: '100 KMS Bundle - 10% Discount', isbondfee: false, isinsurancefee: false, isoptionalfee: true, qty: 2, fees: 40, totalfeeamount: 80 }]);
  expect(summary.rateinfo).toEqual([{ numberofdays: 1, numberofhours: 0, dailyrateafterdiscount: 65, discountdescription: 'EarlyWeek50', ratesubtotal: 65 }]);
});