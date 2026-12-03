export const BOOKING_STAFF_RECIPIENTS = [
  "info@jamesblond.co.nz",
  "christchurch@jamesblond.co.nz",
  "wellington@jamesblond.co.nz",
] as const;

/** Every website booking notification is copied to all three staff addresses. */
export function bookingStaffRecipients(): string[] {
  return [...BOOKING_STAFF_RECIPIENTS];
}
