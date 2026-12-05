import { expect, test } from 'bun:test';
import { bookingOwner, officeRole, exactLegacyPayment } from '../supabase/functions/_shared/customer-access-policy';
import { publicEnquiry } from '../supabase/functions/_shared/public-enquiry-policy';
import { ownsOfflinePhoto } from '../src/lib/offline-photo-policy';
import { safeCsvCell } from '../src/lib/safe-csv';

const customerA = { id: 'customer-a', email: 'a@example.com', emailConfirmed: true };
test('untrusted report cells cannot execute spreadsheet formulas', () => {
  for (const value of ['=HYPERLINK("https://example.com")','+SUM(1,2)','-1+2','@SUM(1,2)','  =1+1','\t=1+1'])
    expect(safeCsvCell(value).startsWith('"\'')).toBe(true);
  expect(safeCsvCell('normal text')).toBe('"normal text"');
  expect(safeCsvCell(-5)).toBe('"-5"');
});
const customerB = { id: 'customer-b', email: 'b@example.com', emailConfirmed: true };
test('offline photos stay with their uploader and unknown legacy ownership is not assumed', () => {
  expect(ownsOfflinePhoto('customer-a','customer-a')).toBe(true);
  expect(ownsOfflinePhoto('customer-a','customer-b')).toBe(false);
  expect(ownsOfflinePhoto('customer-a',undefined)).toBe(false);
  expect(ownsOfflinePhoto(undefined,'customer-a')).toBe(false);
});
test('customers cannot access another customer booking', () => {
  const booking = { user_id: 'customer-a', customer_email: 'a@example.com' };
  expect(bookingOwner(booking, customerA)).toBe(true);
  expect(bookingOwner(booking, customerB)).toBe(false);
});
test('public enquiries cannot choose recipients, HTML or attachments', () => {
  const input = { enquiryType: 'contact', requestId: '123e4567-e89b-42d3-a456-426614174000', details: { name: '<script>bad</script>', email: 'a@example.com', phone: '021234567', message: 'A rental enquiry' } };
  expect(publicEnquiry(input)?.to).toBe('info@jamesblond.co.nz');
  expect(publicEnquiry(input)?.html).toContain('&lt;script&gt;');
  for (const key of ['to','html','attachments']) expect(publicEnquiry({ ...input, [key]: 'untrusted' })).toBeNull();
  expect(publicEnquiry({ ...input, details: { ...input.details, message: 'x'.repeat(5001) } })).toBeNull();
});
test('email-based booking access requires a verified matching email', () => {
  expect(bookingOwner({ customer_email: 'A@Example.com' }, customerA)).toBe(true);
  expect(bookingOwner({ customer_email: 'a@example.com' }, { ...customerA, emailConfirmed: false })).toBe(false);
  expect(bookingOwner({}, customerA)).toBe(false);
});
test('only administrator and moderator roles confer office access', () => {
  expect(officeRole(['admin'])).toBe(true);
  expect(officeRole(['moderator'])).toBe(true);
  expect(officeRole(['user'])).toBe(false);
  expect(officeRole([])).toBe(false);
});
test('payment verification binds intent, booking, amount, currency and merchant order', () => {
  const saved = { intent: 'intent-a', reference: 'booking-a', amount: 50, currency: 'NZD', order: 'order-a' };
  const intent = { id: 'intent-a', amount: 50, currency: 'NZD', merchant_order_id: 'order-a', metadata: { reservation_ref: 'booking-a' } };
  expect(exactLegacyPayment(saved, intent)).toBe(true);
  for (const change of [{ id: 'intent-b' }, { amount: 1 }, { currency: 'AUD' }, { merchant_order_id: 'order-b' }, { metadata: { reservation_ref: 'booking-b' } }])
    expect(exactLegacyPayment(saved, { ...intent, ...change })).toBe(false);
});