// Website checkout through RCM: create the reservation, open RCM's Windcave payment page and record the
// verified result. Replaces the old open relay with validated operations bound to a per-reservation token.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { alertRcmStaff, rcmCall } from '../_shared/rcm-booking.ts';
import { applyJbRates } from '../_shared/jb-hire-rate.ts';
import { REFERENCE, allowedReturnUrl, bookingPayload, claimId, minimumPayment, paymentAmount, signToken, verifyToken, type Fields } from '../_shared/rcm-checkout-policy.ts';

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const fail = (error: string, status: number) => json({ status: 'ERR', error }, status);
const plain = (v: unknown): v is Fields => !!v && typeof v === 'object' && !Array.isArray(v);
const nzDate = () => new Intl.DateTimeFormat('en-GB', { timeZone: 'Pacific/Auckland', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date());

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return fail('POST required', 405);
  const url = Deno.env.get('SUPABASE_URL'), secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !secret) return fail('Booking service not configured', 503);
  let input: unknown;
  try { const raw = await req.text(); if (raw.length > 16384) return fail('Request too large', 413); input = JSON.parse(raw); } catch { return fail('Invalid JSON', 400); }
  if (!plain(input) || !plain(input.body)) return fail('Invalid request', 400);
  const method = String(input.method), body = input.body, token = input.token;
  const reference = typeof body.reservationref === 'string' ? body.reservationref.trim() : '';
  const owns = () => verifyToken(secret, reference, token);
  try {
    if (method === 'booking') {
      const payload = bookingPayload(body);
      if (!payload) return fail('Invalid booking details', 400);
      // Changing an existing reservation is only for the browser that created it.
      if (reference && !(await owns())) return fail('Booking access denied', 403);
      // A booking write is sent once; an unclear answer is reported, never retried.
      // Owner rule (18 Dec 2026): the hire rate is ours; RCM keeps discounts, fees and totals. Sent only when it differs from RCM's.
      let dailyrate: number | undefined;
      try {
        const hire = Object.fromEntries(['vehiclecategoryid', 'vehiclecategorytypeid', 'pickuplocationid', 'pickupdate', 'pickuptime', 'dropofflocationid', 'dropoffdate', 'dropofftime', 'ageid', 'campaigncode'].filter(k => payload[k] !== undefined && payload[k] !== '').map(k => [k, payload[k]]));
        const priced = await rcmCall({ ...hire, method: 'step3' }, 10000);
        if (String(priced.status).toUpperCase() === 'OK' && plain(priced.results)) dailyrate = (await applyJbRates(createClient(url, secret, { auth: { persistSession: false } }), priced.results, payload.pickupdate)).rates.get(Number(payload.vehiclecategoryid))?.daily;
      } catch (e) { console.error('rcm-checkout rate lookup failed', e instanceof Error ? e.message.slice(0, 120) : 'error'); }
      const reply = await rcmCall({ ...payload, ...(dailyrate ? { dailyrate } : {}), method: 'booking' }, 25000);
      const created = plain(reply.results) ? String(reply.results.reservationref ?? '') : '';
      return json(String(reply.status).toUpperCase() === 'OK' && REFERENCE.test(created) ? { ...reply, checkout_token: await signToken(secret, created) } : reply);
    }
    if (!['bookinginfo', 'createdpspayment', 'getdpspayment', 'confirmpayment'].includes(method)) return fail('Operation not permitted', 403);
    if (!REFERENCE.test(reference) || !(await owns())) return fail('Booking access denied', 403);
    if (method === 'bookinginfo') return json(await rcmCall({ method, reservationref: reference }, 20000));
    if (method === 'createdpspayment') {
      const amount = paymentAmount(body.amount), returnurl = allowedReturnUrl(body.returnurl);
      if (amount === null || !returnurl) return fail('Invalid payment request', 400);
      // The browser picks deposit or full payment, but never less than RCM's saved booking allows.
      const saved = await rcmCall({ method: 'bookinginfo', reservationref: reference }, 20000);
      const least = String(saved.status).toUpperCase() === 'OK' ? minimumPayment(saved.results) : null;
      if (least === null) return fail('Booking total unavailable. Please try again or call us.', 502);
      if (amount < least - 0.01) return fail('Payment amount is below the amount due', 400);
      return json(await rcmCall({ method, reservationref: reference, amount, returnurl }, 20000));
    }
    const db = createClient(url, secret, { auth: { persistSession: false } });
    if (method === 'confirmpayment') {
      // The browser can only ask whether the server already recorded its verified payment; it never supplies amounts.
      const txn = String(body.dpstxnref ?? '').trim();
      if (!/^[A-Za-z0-9_-]{4,64}$/.test(txn)) return fail('Invalid payment reference', 400);
      const saved = await db.from('payment_transactions').select('status').eq('id', await claimId(reference, txn)).maybeSingle();
      if (saved.error) return fail('Payment lookup unavailable', 503);
      return saved.data?.status === 'confirmed' ? json({ status: 'OK', results: {} }) : fail('Payment needs staff review before it is confirmed', 409);
    }
    // getdpspayment: RCM reports the Windcave result; an approved one is recorded on the reservation once, server-side.
    const result = String(body.result ?? '');
    if (!result || result.length > 2000) return fail('Invalid payment result', 400);
    const reply = await rcmCall({ method, reservationref: reference, result }, 25000);
    const paid = plain(reply.results) ? reply.results : {};
    const txn = String(paid.TransactionId ?? '').trim(), amount = paymentAmount(typeof paid.Amount === 'number' ? paid.Amount : String(paid.Amount ?? ''));
    if (String(reply.status).toUpperCase() !== 'OK' || paid.Status !== 'Approved') return json(reply);
    if (!/^[A-Za-z0-9_-]{4,64}$/.test(txn) || amount === null) {
      await alertRcmStaff(`checkout-odd-${reference}`, 'Website payment approved but could not be recorded in RCM', [`Reservation reference: ${reference}`, 'Windcave approved a payment but its transaction details were incomplete.', 'Please check the payment in Windcave and add it to the RCM booking.']);
      return json({ ...reply, payment_confirmed: false });
    }
    const id = await claimId(reference, txn);
    const claim = await db.from('payment_transactions').insert({ id, provider: 'windcave-rcm', provider_intent_id: txn, provider_payment_method: 'card', reservation_reference: reference, amount, currency: 'NZD', status: 'confirming' });
    if (claim.error) {
      // Already claimed (page reload or second tab): report what the first attempt achieved, never record twice.
      const saved = await db.from('payment_transactions').select('status').eq('id', id).maybeSingle();
      if (saved.error || !saved.data) return fail('Payment needs staff review before it is confirmed', 503);
      return json({ ...reply, payment_confirmed: saved.data.status === 'confirmed' });
    }
    let confirmed = false, reason = '';
    try {
      const done = await rcmCall({ method: 'confirmpayment', reservationref: reference, amount, success: true, paytype: 'Windcave', paydate: nzDate(), supplierid: 2, transactid: String(paid.RebillingToken ?? ''), dpstxnref: txn, paysource: 'Payment from website', transtype: 'Payment' }, 20000);
      confirmed = String(done.status).toUpperCase() === 'OK';
      if (!confirmed) reason = String(done.error || done.status).slice(0, 200);
    } catch (e) { reason = e instanceof Error ? e.message.slice(0, 200) : 'No answer from RCM'; }
    await db.from('payment_transactions').update({ status: confirmed ? 'confirmed' : 'review' }).eq('id', id);
    if (!confirmed) await alertRcmStaff(`checkout-pay-${id}`, 'Website payment taken but not recorded in RCM', [`Reservation reference: ${reference}`, `Amount: $${amount.toFixed(2)}`, `Windcave transaction: ${txn}`, `RCM said: ${reason}`, 'The customer has paid. Please check the RCM booking and add this payment if it is missing. It was not retried automatically.']);
    return json({ ...reply, payment_confirmed: confirmed });
  } catch (e) {
    // Never log payloads or upstream bodies; the message carries no customer data.
    console.error('rcm-checkout failed', method, e instanceof Error ? e.message.slice(0, 120) : 'error');
    return fail('Booking service temporarily unavailable', 502);
  }
});
