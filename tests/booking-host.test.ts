import { test, expect } from 'bun:test';
import { isBookingHost, isStaffSystemPath, loginDestination } from '../src/lib/booking-host';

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
test('staff system does not serve public website or customer-portal pages', () => {
  for (const path of ['/price-guide', '/contact', '/vehicles', '/fleet/cars', '/member-dashboard', '/register', '/faq']) expect(isStaffSystemPath(path)).toBe(false);
});
test('staff booking forms, agreements, photos and recovery remain accessible', () => {
  for (const path of ['/', '/login', '/admin/management', '/admin/rental-agreement', '/admin/card-save-return', '/ra', '/photos', '/photo-gallery', '/reset-password']) expect(isStaffSystemPath(path)).toBe(true);
});
test('booking hostname cannot open website administration pages', () => {
  for (const path of ['/admin', '/admin/dashboard', '/admin/blog', '/admin/customers', '/admin/vehicles', '/admin/broker-api', '/admin/management/other']) {
    expect(isStaffSystemPath(path)).toBe(false);
  }
});