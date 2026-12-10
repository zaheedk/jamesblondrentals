import { staffBookingCheck, staffPermissionCheck } from '../_shared/booking-staff-access.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { z } from 'npm:zod@3.23.8'
import { validPaymentAmount, windcavePxPostCharge, windcavePxPostOutcome, windcavePxPostRefund, windcavePxPostStatus, type PxPostOutcome } from '../_shared/booking-card-policy.ts'
import { pxPayCredentials, pxPostCredentials, pxPostRequest, WindcaveError } from '../_shared/windcave.ts'
import { settleWindcaveCheckout } from '../_shared/windcave-checkout.ts'
import { bookingCardMerchantReference } from '../_shared/booking-card-policy.ts'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const Amount = z.number().refine(validPaymentAmount, 'Enter an amount between $0.01 and $20,000 in whole cents')
const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('charge'), requestId: z.string().uuid(), reservationId: z.string().uuid(), cardId: z.string().uuid(), amount: Amount }),
  z.object({ action: z.literal('refund'), requestId: z.string().uuid(), paymentId: z.string().uuid(), amount: Amount, reason: z.string().trim().min(3).max(500) }),
  z.object({ action: z.literal('status'), paymentId: z.string().uuid() }),
])
type Db = ReturnType<typeof createClient>

async function staff(req: Request, admin: Db, url: string, anon: string) {
  const header = req.headers.get('Authorization') || ''
  if (!header.startsWith('Bearer ')) return null
  const caller = createClient(url, anon, { global: { headers: { Authorization: header } } })
  const { data } = await caller.auth.getClaims(header.slice(7))
  const id = data?.claims?.sub
  if (!id) return null
  const { data: roles } = await admin.from('user_roles').select('role').eq('user_id', id).in('role', ['admin', 'moderator']).limit(1)
  const { data: permitted } = await admin.rpc('booking_staff_permission', { _user: id, _key: 'view_financials' })
  return permitted === true ? id : null
}

async function settle(admin: Db, op: Record<string, any>, outcome: PxPostOutcome) {
  if (outcome.status === 'review') {
    const { data } = await admin.from('booking_payment_operations').update({ status: 'review', failure_reason: outcome.reason }).eq('id', op.id).select('*').single()
    return data
  }
  const { data, error } = await admin.rpc('booking_apply_windcave_operation', { _operation: op.id, _reference: outcome.status === 'succeeded' ? outcome.reference : null, _amount: outcome.status === 'succeeded' ? outcome.amount : null, _success: outcome.status === 'succeeded', _failure: outcome.status === 'failed' ? outcome.reason : null })
  if (error) throw new Error(error.message)
  await admin.from('booking_reservation_history').insert({ reservation_id: op.reservation_id, changed_by: op.created_by, action: `windcave_${op.kind}`, detail: { payment_id: op.id, amount: op.amount, status: data.status, reference: data.provider_reference } })
  return data
}

async function send(admin: Db, op: Record<string, any>, document: string, type: 'Purchase' | 'Refund') {
  await admin.from('booking_payment_operations').update({ status: 'processing' }).eq('id', op.id).eq('status', 'creating')
  let xml = ''
  try { xml = await pxPostRequest(document) } catch (e) { console.error('Windcave transaction needs status check', op.id, e instanceof Error ? e.message : '') }
  return await settle(admin, op, windcavePxPostOutcome(xml, { txnId: op.txn_id, amount: Number(op.amount), type }))
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  const url = Deno.env.get('SUPABASE_URL'), key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'), anon = Deno.env.get('SUPABASE_ANON_KEY')
  if (!url || !key || !anon) return json({ error: 'Payment service unavailable' }, 503)
  const admin = createClient(url, key, { auth: { persistSession: false } })
  try {
    // Windcave's server-to-server website payment notice: the encrypted result is decrypted by Windcave and bound to the saved checkout.
    if (req.method === 'GET') {
      const q = new URL(req.url).searchParams
      const id = q.get('payment') || '', result = q.get('result') || ''
      if (!z.string().uuid().safeParse(id).success || !result || result.length > 4096) return json({ error: 'Invalid payment notice' }, 400)
      if (q.get('userid') !== pxPayCredentials().userId) return json({ error: 'Payment notice rejected' }, 403)
      await settleWindcaveCheckout(admin, id, result)
      return json({ received: true })
    }
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
    const userId = await staff(req, admin, url, anon)
    if (!userId) return json({ error: 'Office staff access required' }, 403)
    const parsed = Body.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return json({ error: 'Check the payment details', details: parsed.error.flatten().fieldErrors }, 400)
    const body = parsed.data
    const creds = pxPostCredentials()

    if (body.action === 'status') {
      const { data: op } = await admin.from('booking_payment_operations').select('*').eq('id', body.paymentId).not('reservation_id', 'is', null).single()
      if (!op) return json({ error: 'Payment not found' }, 404)
      await staffBookingCheck(admin, userId, op.reservation_id, 'view_financials')
      if (['succeeded', 'failed'].includes(op.status) || op.kind === 'checkout') return json({ payment: op })
      const xml = await pxPostRequest(windcavePxPostStatus({ ...creds, txnId: op.txn_id }))
      return json({ payment: await settle(admin, op, windcavePxPostOutcome(xml, { txnId: op.txn_id, amount: Number(op.amount), type: op.kind === 'refund' ? 'Refund' : 'Purchase' })) })
    }

    if (body.action === 'charge') {
      const { data: reservation } = await admin.from('booking_reservations').select('id,reservation_no').eq('id', body.reservationId).single()
      if (!reservation) return json({ error: 'Booking not found' }, 404)
      await staffBookingCheck(admin, userId, reservation.id, 'charge_cards')
      const claim = await admin.rpc('booking_claim_payment_operation', { _request: body.requestId, _reservation: reservation.id, _booking: null, _interim: null, _kind: 'charge', _parent: null, _card: body.cardId, _amount: body.amount, _reference: bookingCardMerchantReference(reservation.reservation_no, body.requestId), _reason: '', _staff: userId })
      if (claim.error) return json({ error: claim.error.message }, 409)
      const op = claim.data.operation
      if (!claim.data.created) return json({ payment: op })
      const { data: secret } = await admin.from('booking_payment_method_secrets').select('provider_consent_id').eq('payment_method_id', body.cardId).single()
      if (!secret?.provider_consent_id) {
        await admin.rpc('booking_apply_windcave_operation', { _operation: op.id, _reference: null, _amount: null, _success: false, _failure: 'Saved card token missing' })
        return json({ error: 'This saved card cannot be charged; add the card again' }, 409)
      }
      return json({ payment: await send(admin, op, windcavePxPostCharge({ ...creds, token: secret.provider_consent_id, amount: body.amount, txnId: op.txn_id, merchantReference: op.merchant_reference }), 'Purchase') })
    }

    const { data: original } = await admin.from('booking_payment_operations').select('*').eq('id', body.paymentId).not('reservation_id', 'is', null).single()
    if (!original) return json({ error: 'Original payment not found' }, 404)
    await staffBookingCheck(admin, userId, original.reservation_id, 'refund_payments')
    const { data: reservation } = await admin.from('booking_reservations').select('reservation_no').eq('id', original.reservation_id).single()
    if (!reservation) return json({ error: 'Booking not found' }, 404)
    const claim = await admin.rpc('booking_claim_payment_operation', { _request: body.requestId, _reservation: original.reservation_id, _booking: null, _interim: null, _kind: 'refund', _parent: original.id, _card: null, _amount: body.amount, _reference: bookingCardMerchantReference(reservation.reservation_no, body.requestId), _reason: body.reason, _staff: userId })
    if (claim.error) return json({ error: claim.error.message }, 409)
    const op = claim.data.operation
    if (!claim.data.created) return json({ payment: op })
    return json({ payment: await send(admin, op, windcavePxPostRefund({ ...creds, originalReference: original.provider_reference, amount: body.amount, txnId: op.txn_id, merchantReference: op.merchant_reference }), 'Refund') })
  } catch (e) {
    if (e instanceof WindcaveError) return json({ error: e.message }, e.status)
    console.error('booking-payments failed', e instanceof Error ? e.message : e)
    return json({ error: e instanceof Error ? e.message : 'Payment failed' }, 500)
  }
})
