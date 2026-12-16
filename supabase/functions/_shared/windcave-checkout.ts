import { createClient } from 'npm:@supabase/supabase-js@2'
import { windcavePxPayProcessResponse, windcavePxPayPurchaseOutcome } from './booking-card-policy.ts'
import { pxPayCredentials, pxPayRequest } from './windcave.ts'
import { notifyPaidStaff, syncRcmPayment } from './interim-payment-service.ts'
import { sendBookingConfirmation } from './customer-booking-confirmation.ts'
type Db = ReturnType<typeof createClient>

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
  if (applied.data?.status === 'succeeded' && op.status !== 'succeeded') await notifyPaidStaff(db, applied.data)
  if (applied.data?.status === 'succeeded' && op.interim_id) await sendBookingConfirmation(db, op.interim_id)
  return applied.data
}
