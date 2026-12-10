import { test, expect } from 'bun:test';
import { isBookingHost, loginDestination } from '../src/lib/booking-host';

test('booking address opens the booking dashboard after login', () => {
  expect(loginDestination('bookings.jamesblond.co.nz')).toBe('/admin/management');
  expect(loginDestination('bookings.jamesblond.co.nz', '/member-dashboard')).toBe('/admin/management');
});
test('customer website retains its member dashboard and requested booking page', () => {
  expect(loginDestination('www.jamesblond.co.nz')).toBe('/member-dashboard');
  expect(loginDestination('www.jamesblond.co.nz', '/admin/management?view=staff')).toBe('/admin/management?view=staff');
});
test('only the exact staff hostname selects booking mode', () => {
  expect(isBookingHost('bookings.jamesblond.co.nz')).toBe(true);
  expect(isBookingHost('bookings.jamesblond.co.nz.example.com')).toBe(false);
  expect(isBookingHost('www.jamesblond.co.nz')).toBe(false);
});
test('external navigation state is rejected', () => {
  for (const requested of ['https://example.com', '//example.com', '/\\example.com', { pathname: '/admin' }]) {
    expect(loginDestination('www.jamesblond.co.nz', requested)).toBe('/member-dashboard');
  }
});