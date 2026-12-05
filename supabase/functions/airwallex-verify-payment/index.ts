import { customerAccess, authorisedBooking, AccessError } from '../_shared/customer-access.ts';
import { exactLegacyPayment } from '../_shared/customer-access-policy.ts';
import { airwallexRequest, corsHeaders, json, normaliseIntentStatus, str } from '../_shared/airwallex.ts';

type Intent = { id: string; status?: string; amount?: number; currency?: string; merchant_order_id?: string; metadata?: Record<string, unknown>; latest_payment_attempt?: { payment_method?: { type?: string } } };
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const access = await customerAccess(req);
    const body = await req.json();
    const intentId = str(body?.intentId, 64).trim();
    const reference = str(body?.bookingReference, 120).trim();
    if (!intentId && !reference) throw new AccessError('A booking reference is required', 400);
    let query = access.admin.from('payment_transactions').select('*').eq('provider', 'airwallex');
    if (intentId) {
      if (!/^[A-Za-z0-9_-]{6,64}$/.test(intentId)) throw new AccessError('Invalid payment reference', 400);
      query = query.eq('provider_intent_id', intentId);
    } else {
      const booking = await authorisedBooking(access, reference);
      query = query.eq('reservation_reference', booking.reservation_reference || booking.booking_reference || reference);
    }
    const result = await query.order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (result.error) throw new AccessError('Payment lookup unavailable', 503);
    const saved = result.data;
    if (!saved?.provider_intent_id || !saved.reservation_reference) throw new AccessError('Payment needs staff review', 403);
    const booking = await authorisedBooking(access, saved.reservation_reference);
    if (reference && ![booking.booking_reference, booking.reservation_reference].includes(reference)) throw new AccessError('Payment access denied', 403);
    const order = typeof saved.raw_payload?.merchant_order_id === 'string' ? saved.raw_payload.merchant_order_id : '';
    const expected = { intent: saved.provider_intent_id, reference: saved.reservation_reference, amount: Number(saved.amount), currency: saved.currency, order };
    let intent = await airwallexRequest<Intent>('GET', `/api/v1/pa/payment_intents/${saved.provider_intent_id}`);
    if (!exactLegacyPayment(expected, intent)) throw new AccessError('Payment does not match the saved booking', 409);
    if (intent.status === 'REQUIRES_CAPTURE') {
      intent = await airwallexRequest<Intent>('POST', `/api/v1/pa/payment_intents/${saved.provider_intent_id}/capture`, { request_id: `capture-${saved.id}`, amount: saved.amount });
      if (!exactLegacyPayment(expected, intent)) throw new AccessError('Payment does not match the saved booking', 409);
    }
    const paymentStatus = normaliseIntentStatus(intent.status);
    // Never downgrade a paid/closed record or label a deposit as full payment.
    const settled = ['paid','refunded'].includes(booking.payment_status ?? '') || booking.date_closed || ['closed','returned','completed','cancelled'].includes(booking.booking_status ?? '');
    if (!settled && intent.status === 'SUCCEEDED') {
      const full = Number(saved.amount) >= Number(booking.total_amount) && Number(booking.total_amount) > 0;
      const update = await access.admin.from('bookings').update({ payment_status: full ? 'paid' : 'deposit_paid', payment_intent_id: intent.id, booking_status: 'confirmed' }).eq('id', booking.id).is('date_closed',null).or('payment_status.is.null,payment_status.not.in.(paid,refunded)').or('booking_status.is.null,booking_status.not.in.(closed,returned,completed,cancelled)');
      if (update.error) throw new AccessError('Payment saved; booking requires staff review', 503);
    }
    if (!['approved','succeeded','refunded'].includes(saved.status)) {
      const update = await access.admin.from('payment_transactions').update({ status: paymentStatus.toLowerCase() }).eq('id', saved.id);
      if (update.error) throw new AccessError('Payment requires staff review', 503);
    }
    return json({ status: 'OK', intentId: intent.id, paymentStatus, airwallexStatus: intent.status || 'UNKNOWN', amount: intent.amount, currency: intent.currency, paymentMethod: intent.latest_payment_attempt?.payment_method?.type || null, reservationRef: saved.reservation_reference });
  } catch (error) {
    console.error('Protected payment verification failed', error instanceof Error ? error.message : 'Unknown error');
    return json({ error: error instanceof AccessError ? error.message : 'Payment verification unavailable' }, error instanceof AccessError ? error.status : 502);
  }
});
