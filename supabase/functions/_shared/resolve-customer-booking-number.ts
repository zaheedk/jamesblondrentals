import type { PaymentDb } from './interim-payment-service.ts';
import { customerBookingNumber } from './customer-booking-number.ts';
/** Privileged email senders resolve opaque IDs from saved bookings, never by truncating them. */
export async function resolveCustomerBookingNumber(db: PaymentDb, value: unknown): Promise<string> {
  try { const n = customerBookingNumber(value); if (n) return n; } catch { /* Resolve the saved number below. */ }
  const reference = String(value ?? '').trim();
  if (!reference || reference.length > 120) throw new Error('Booking number is missing.');
  const [interim, booking] = await Promise.all([
    db.from('interim_reservations').select('booking_number').eq('reference', reference).maybeSingle(),
    db.from('bookings').select('booking_reference').eq('reservation_reference', reference).maybeSingle(),
  ]);
  if (interim.error || booking.error) throw new Error('Booking number could not be verified.');
  const number = customerBookingNumber(interim.data?.booking_number || booking.data?.booking_reference);
  if (!number) throw new Error('Booking number could not be verified.');
  return number;
}
