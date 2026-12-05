export type CustomerIdentity = { id: string; email?: string; emailConfirmed: boolean };
export type OwnedBooking = { user_id?: string | null; customer_email?: string | null };
export const officeRole = (roles: string[]) => roles.some(role => role === 'admin' || role === 'moderator');
export function bookingOwner(booking: OwnedBooking, user: CustomerIdentity) {
  return booking.user_id === user.id || Boolean(user.emailConfirmed && user.email && booking.customer_email &&
    booking.customer_email.trim().toLowerCase() === user.email.trim().toLowerCase());
}
export function exactLegacyPayment(saved: { intent: string; reference: string; amount: number; currency: string; order: string },
  intent: { id?: string; amount?: number; currency?: string; merchant_order_id?: string; metadata?: Record<string, unknown> }) {
  return saved.intent === intent.id && saved.reference === intent.metadata?.reservation_ref &&
    saved.order === intent.merchant_order_id && Number.isFinite(saved.amount) && saved.amount > 0 &&
    saved.amount === intent.amount && saved.currency === intent.currency;
}