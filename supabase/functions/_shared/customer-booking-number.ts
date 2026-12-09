/** Customer numbers are display-only; secure links and provider references retain their original IDs. */
export function customerBookingNumber(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const match = /^(?:#|[A-Za-z]+[- ]?)?(\d{1,5})$/.exec(raw);
  if (!match) throw new Error('A five-digit customer booking number is required.');
  return match[1].padStart(5, '0');
}


export type CustomerDocumentBooking = {
  booking_number?: unknown; reservationno?: unknown; reservationdocumentno?: unknown;
  reservation_no?: unknown; booking_reference?: unknown;
};
/** Opaque references are never a fallback for a number printed on a customer document. */
export function customerDocumentBookingNumber(booking: CustomerDocumentBooking | null | undefined): string {
  if (!booking) return '';
  for (const value of [booking.booking_number, booking.reservationno, booking.reservation_no, booking.booking_reference, booking.reservationdocumentno]) {
    try { const number = customerBookingNumber(value); if (number) return number; } catch { /* Try the next saved number, never truncate. */ }
  }
  return '';
}
export function customerAgreementFilename(number: unknown): string {
  const bookingNumber = customerBookingNumber(number);
  if (!bookingNumber) throw new Error('A five-digit booking number is required for this document.');
  return `Rental-Agreement-${bookingNumber}.pdf`;
}
