import type { DeskReservation } from './reservation-desk';

// Only a future staff-authorised payment read may supply this evidence.
// Never derive it from a booking status, source string or browser storage.
export type AllocationEvidence = {
  bookingId: string;
  channel: 'website' | 'agent_api' | 'other';
  reserved: boolean;
  onlinePaymentVerified: boolean;
  quoteAccepted: boolean;
  bookingCardVerified: boolean;
};
export function allocationEligibility(row: DeskReservation, evidence?: AllocationEvidence): 'excluded' | 'unverified' | 'ready' {
  if (row.vehicle_id || !['reservation', 'quotation'].includes(row.status)) return 'excluded';
  if (!evidence || evidence.bookingId !== row.id) return 'unverified';
  const paidOnline = evidence.reserved && evidence.onlinePaymentVerified && ['website', 'agent_api'].includes(evidence.channel);
  const acceptedWithCard = evidence.quoteAccepted && evidence.bookingCardVerified;
  return paidOnline || acceptedWithCard ? 'ready' : 'excluded';
}