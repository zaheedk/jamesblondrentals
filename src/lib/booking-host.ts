export const BOOKING_HOST = 'bookings.jamesblond.co.nz';
export const BOOKING_DASHBOARD = '/admin/management';

export function isBookingHost(hostname: string): boolean {
  return hostname.toLowerCase() === BOOKING_HOST;
}

export function isStaffSystemPath(pathname: string): boolean {
  return ['/', '/admin/management', '/admin/rental-agreement', '/admin/card-save-return',
    '/login', '/forgot-password', '/reset-password', '/ra', '/photos', '/photo-gallery'].includes(pathname);
}

export function loginDestination(hostname: string, requested?: unknown): string {
  if (isBookingHost(hostname)) return BOOKING_DASHBOARD;
  // Never let navigation state send credentials or the session to another origin.
  if (typeof requested === 'string' && requested.startsWith('/') && !requested.startsWith('//') && !requested.includes('\\')) return requested;
  return '/member-dashboard';
}