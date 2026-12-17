import { describe, expect, test } from 'bun:test';
import { accessForMethod, ownsBooking, parseProxyBody } from '../supabase/functions/rcm-proxy/access-policy';
import { officeRole } from '../supabase/functions/_shared/customer-access-policy';

describe('RCM proxy security boundary', () => {
  test('front-desk and administrator roles may read agreements without customer ownership', () => {
    expect(officeRole(['moderator'])).toBe(true);
    expect(officeRole(['admin'])).toBe(true);
    expect(officeRole(['user', 'moderator'])).toBe(true);
  });
  test('customer, location staff labels and absent roles do not grant office access', () => {
    for (const roles of [[], ['user'], ['location_manager'], ['location_operator'], ['frontdesk']]) {
      expect(officeRole(roles)).toBe(false);
    }
  });
  test('only public browsing operations are anonymous', () => {
    for (const method of ['step1', 'step2', 'step3', 'officetimes']) expect(accessForMethod(method)).toBe('public');
    for (const method of ['bookinginfo', 'findbooking']) expect(accessForMethod(method)).toBe('customer');
  });
  test('booking/payment/cancellation writes and unknown methods are denied', () => {
    for (const method of ['booking', 'createbooking', 'cancelbooking', 'editbooking', 'createdpspayment', 'getdpspayment', 'confirmpayment', 'anything', 'STEP1']) expect(accessForMethod(method)).toBe('denied');
  });
  test('a login alone does not authorise another customer booking', () => {
    expect(ownsBooking({ user_id: 'other', customer_email: 'other@example.com' }, { id: 'me', email: 'me@example.com', emailConfirmed: true })).toBe(false);
  });
  test('persisted ownership or verified matching email authorises a read', () => {
    expect(ownsBooking({ user_id: 'me' }, { id: 'me', emailConfirmed: false })).toBe(true);
    expect(ownsBooking({ customer_email: 'Me@Example.com' }, { id: 'me', email: 'me@example.com', emailConfirmed: true })).toBe(true);
    expect(ownsBooking({ customer_email: 'me@example.com' }, { id: 'me', email: 'me@example.com', emailConfirmed: false })).toBe(false);
    expect(ownsBooking({}, { id: 'me', emailConfirmed: true })).toBe(false);
  });
  test('plain RCM read requests and wrapped website requests share the same policy', () => {
    for (const method of ['step1', 'step2', 'step3', 'officetimes']) {
      expect(accessForMethod(String(parseProxyBody({ method })?.method))).toBe('public');
      expect(accessForMethod(String(parseProxyBody({ body: { method } })?.method))).toBe('public');
    }
    expect(accessForMethod(String(parseProxyBody({ method: 'cancelbooking' })?.method))).toBe('denied');
  });
  test('client signing and method confusion cannot override the body policy', () => {
    expect(parseProxyBody({ body: { method: 'step1' } })).toEqual({ method: 'step1' });
    expect(parseProxyBody({ apiKey: 'untrusted', body: { method: 'step1' } })).toBeNull();
    expect(parseProxyBody({ method: 'step1', apiSecret: 'untrusted' })).toBeNull();
    expect(parseProxyBody({ body: { method: 'step1', signature: 'untrusted' } })).toBeNull();
    expect(accessForMethod(String(parseProxyBody({ method: 'step1', body: { method: 'cancelbooking' } })?.method))).toBe('denied');
    for (const input of [null, [], {}, { body: [] }, { body: { method: 1 } }]) expect(parseProxyBody(input)).toBeNull();
  });
});