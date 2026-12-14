import { createClient } from 'npm:@supabase/supabase-js@2'
import { windcavePxPayProcessResponse, windcavePxPayPurchaseOutcome } from './booking-card-policy.ts'
import { pxPayCredentials, pxPayRequest } from './windcave.ts'
import { bookingStaffRecipients } from './booking-staff-recipients.ts'
import { syncRcmPayment } from './interim-payment-service.ts'
import { sendBookingConfirmation } from './customer-booking-confirmation.ts'
type Db = ReturnType<typeof createClient>

async function notifyPaid(db: Db, op: Record<string, any>) {
  const key = Deno.env.get('RESEND_API_KEY')
  if (!key || !op.interim_id) return
  try {
    const r = (await db.from('interim_reservations').select('reference,customer_name,customer_email,customer_phone,branch,status,amount_paid,quote').eq('id', op.interim_id).single()).data
    if (!r) return
    const text = [r.quote?.rcm_booking ? `WEBSITE PAYMENT VERIFIED — RCM ${r.quote.rcm_booking.reservationno || r.quote.rcm_booking.reservationref}` : 'WEBSITE PAYMENT VERIFIED — CHECK RCM / REFUND STATUS', `Website reference: ${r.reference}`, `Website booking: ${r.status === 'accepted' ? 'Confirmed' : 'STAFF REVIEW REQUIRED — do not reopen or reallocate automatically'}`,
      `Payment: NZ$${Number(op.amount).toFixed(2)} received via Windcave card`, `Windcave reference: ${op.provider_reference}`, `Total paid so far: NZ$${Number(r.amount_paid).toFixed(2)}`,
      `Customer: ${r.customer_name}`, `Email: ${r.customer_email}`, `Phone: ${r.customer_phone}`, `Category: ${r.quote?.category}`, `Branch: ${r.branch}`, `Pickup: ${r.quote?.pickup}`, `Return: ${r.quote?.dropoff}`,
      'https://www.jamesblond.co.nz/admin/temporary-bookings'].join('\n')
    const response = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': `jb-windcave-paid-${op.id}` },
      body: JSON.stringify({ from: 'James Blond Rentals <info@jamesblond.co.nz>', to: bookingStaffRecipients(), reply_to: r.customer_email, subject: `Payment received ${r.reference} — RCM synchronization status`, text }), signal: AbortSignal.timeout(15000) })
    if (!response.ok) console.error('Windcave paid staff email failed', response.status, (await response.text()).slice(0, 300))
  } catch (e) { console.error('Windcave paid staff email failed', e instanceof Error ? e.message : 'Unknown error') }
}

/** Maps only a persisted, provider-verified card settlement to the shared RCM flow. */
export async function syncWindcaveRcm(db: Db, op: Record<string, any>, send: typeof fetch = fetch) {
  if(op.status !== 'succeeded' || op.kind !== 'checkout' || !op.interim_id || !op.provider_reference) return
  await syncRcmPayment(db, {id:op.id, reservation_id:op.interim_id, status:op.status, amount:Number(op.amount), intent_id:op.provider_reference, payment_type:op.reason === 'full' ? 'full' : 'deposit', payment_method:'card', provider:'windcave', rcm_payment_status:op.rcm_payment_status}, send)
}

/** Decrypts a PxPay result with Windcave and settles only the matching saved checkout. */
export async function settleWindcaveCheckout(db: Db, operationId: string, result: string) {
  const { data: op, error } = await db.from('booking_payment_operations').select('*').eq('id', operationId).single()
  if (error || !op || op.kind !== 'checkout') throw new Error('Payment not found')
  if (op.status === 'succeeded') { await syncWindcaveRcm(db, op); if (op.interim_id) await sendBookingConfirmation(db, op.interim_id); return op }
  const xml = await pxPayRequest(windcavePxPayProcessResponse({ ...pxPayCredentials(), result }))
  const outcome = windcavePxPayPurchaseOutcome(xml, { txnId: op.txn_id, merchantReference: op.merchant_reference, amount: Number(op.amount) })
  if (outcome.status === 'review') {
    const { data } = await db.from('booking_payment_operations').update({ status: 'review', failure_reason: outcome.reason }).eq('id', op.id).in('status', ['ready', 'processing']).select('*').maybeSingle()
    return data || op
  }
  const applied = await db.rpc('booking_apply_windcave_operation', { _operation: op.id, _reference: outcome.status === 'succeeded' ? outcome.reference : null, _amount: outcome.status === 'succeeded' ? outcome.amount : null, _success: outcome.status === 'succeeded', _failure: outcome.status === 'failed' ? outcome.reason : null })
  if (applied.error) throw new Error(applied.error.message)
  if (applied.data?.status === 'succeeded') await syncWindcaveRcm(db, applied.data)
  if (applied.data?.status === 'succeeded' && op.status !== 'succeeded') await notifyPaid(db, applied.data)
  if (applied.data?.status === 'succeeded' && op.interim_id) await sendBookingConfirmation(db, op.interim_id)
  return applied.data
}
