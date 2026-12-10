import { staffBookingCheck, staffPermissionCheck } from '../_shared/booking-staff-access.ts'
import { customerBookingNumber } from '../_shared/customer-booking-number.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3.23.8'
import { corsHeaders, json } from '../_shared/airwallex.ts'
import {
  allowedStaffCardReturnOrigin, bookingCardMerchantReference, bookingCardResultReference, bookingCardTxnId,
  windcavePxPayGenerateRequest, windcavePxPayHostedUrl, windcavePxPayOutcome, windcavePxPayProcessResponse,
  type WindcaveCardOutcome,
} from '../_shared/booking-card-policy.ts'

const RequestSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('start'), provider: z.literal('windcave'), reservationId: z.string().uuid(), consent: z.literal(true), returnOrigin: z.string().max(300) }),
  z.object({ action: z.literal('confirm'), attemptId: z.string().uuid(), result: z.string().min(1).max(4096).optional() }),
  z.object({ action: z.literal('check-windcave') }),
  z.object({ action: z.literal('send-link'), reservationId: z.string().uuid(), origin: z.string().max(300), to: z.string().trim().email().max(254).optional(), cc: z.array(z.string().trim().email().max(254)).max(10).default([]), message: z.string().max(2000).default('') }),
])
const CustomerSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('customer-info'), token: z.string().regex(/^[A-Za-z0-9_-]{40,64}$/) }),
  z.object({ action: z.literal('customer-start'), token: z.string().regex(/^[A-Za-z0-9_-]{40,64}$/), consent: z.literal(true), returnOrigin: z.string().max(300) }),
  z.object({ action: z.literal('customer-confirm'), token: z.string().regex(/^[A-Za-z0-9_-]{40,64}$/), attemptId: z.string().uuid(), result: z.string().min(1).max(4096).optional() }),
])
const sha256 = async (value: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))).map(b => b.toString(16).padStart(2, '0')).join('')
const escHtml = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

/** The link only resolves while unexpired and unused, and only for a booking that is not cancelled. */
async function activeLink(admin: AdminClient, token: string) {
  const { data: link } = await admin.from('booking_card_links').select('id,reservation_id,created_by,expires_at,used_at').eq('token_hash', await sha256(token)).maybeSingle()
  if (!link || link.used_at || new Date(link.expires_at).getTime() < Date.now()) return null
  const { data: reservation } = await admin.from('booking_reservations').select('id,reservation_no,status,customer_id,customer_email,customer_phone,customer_mobile,customer_first_name,customer_last_name').eq('id', link.reservation_id).single()
  if (!reservation || reservation.status === 'cancelled') return null
  return { link, reservation }
}

/** Cards from the vault link belong to the customer: reuse the booking's customer, else the customer with the same email, else create one. */
async function ensureCustomer(admin: AdminClient, r: { id: string; customer_id: string | null; customer_email: string; customer_first_name: string; customer_last_name: string; customer_phone: string | null; customer_mobile: string | null }) {
  if (r.customer_id) return r.customer_id
  const { data: found } = await admin.from('customers').select('id').ilike('email', r.customer_email.replace(/[%_\\]/g, m => `\\${m}`)).order('created_at').limit(1)
  let id = found?.[0]?.id as string | undefined
  if (!id) {
    const { data: created, error } = await admin.from('customers').insert({ email: r.customer_email, first_name: r.customer_first_name || '', last_name: r.customer_last_name || '', phone: r.customer_phone, mobile: r.customer_mobile }).select('id').single()
    if (error || !created) throw new Error('Could not create the customer record for this card')
    id = created.id
  }
  await admin.from('booking_reservations').update({ customer_id: id }).eq('id', r.id).is('customer_id', null)
  return id!
}

type AdminClient = ReturnType<typeof createClient>

class ProviderError extends Error {
  constructor(message: string, readonly status: number, readonly details: string) { super(message) }
}

async function staffUser(req: Request, admin: AdminClient, url: string, anonKey: string) {
  const authHeader = req.headers.get('Authorization') || ''
  if (!authHeader.startsWith('Bearer ')) return null
  const userClient = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } } })
  const { data, error } = await userClient.auth.getClaims(authHeader.replace(/^Bearer\s+/i, ''))
  if (error || !data?.claims?.sub) return null
  const { data: roles, error: roleError } = await admin.from('user_roles').select('role').eq('user_id', data.claims.sub).in('role', ['admin', 'moderator']).limit(1)
  const { data: permitted } = await admin.rpc('booking_staff_permission', { _user: data.claims.sub, _key: 'view_cards' })
  if (permitted !== true) return null
  return data.claims.sub
}

function pxPayCredentials() {
  const userId = Deno.env.get('WINDCAVE_PXPAY_USERID')
  const key = Deno.env.get('WINDCAVE_PXPAY_KEY')
  if (!userId || !key) throw new ProviderError('Windcave PxPay is not configured yet', 503, 'Add the PxPay username and key in the secure project settings.')
  return { userId, key }
}

async function windcavePxPayRequest(document: string): Promise<string> {
  let response: Response
  try {
    response = await fetch('https://sec.windcave.com/pxaccess/pxpay.aspx', {
      method: 'POST', headers: { 'Content-Type': 'application/xml; charset=utf-8' }, body: document,
    })
  } catch {
    throw new ProviderError('Windcave could not be reached', 502, 'The secure PxPay service did not answer. Please try again.')
  }
  const text = await response.text()
  if (!response.ok) {
    console.error('Windcave PxPay HTTP request failed', response.status)
    throw new ProviderError('Windcave request failed', response.status, `PxPay returned HTTP ${response.status}.`)
  }
  return text
}

async function confirmCardAttempt(admin: AdminClient, attemptId: string, pxPayResult?: string, options: { callback?: boolean; expectedProvider?: 'windcave' } = {}) {
  const respond = (payload: Record<string, unknown>) => json(options.callback ? { received: true } : payload)
  const { data: attempt, error: attemptError } = await admin.from('booking_payment_methods').select('*').eq('id', attemptId).single()
  if (attemptError || !attempt || (options.expectedProvider && attempt.provider !== options.expectedProvider)) return json({ error: 'Card-saving request not found' }, 404)
  if (attempt.status === 'active') return respond({ status: 'active', card: { brand: attempt.card_brand, last4: attempt.card_last4, expiryMonth: attempt.card_expiry_month, expiryYear: attempt.card_expiry_year } })
  if (attempt.status !== 'pending') return respond({ status: attempt.status, error: attempt.failure_reason || 'This card-saving request is no longer active' })
  const { data: secrets, error: secretsError } = await admin.from('booking_payment_method_secrets').select('*').eq('payment_method_id', attempt.id).single()
  if (secretsError || !secrets) return respond({ status: 'pending' })
  const { data: reservation } = await admin.from('booking_reservations').select('reservation_no').eq('id', attempt.reservation_id).single()
  if (!reservation) return json({ error: 'Reservation not found' }, 404)

  let result: WindcaveCardOutcome
  if (attempt.provider === 'windcave') {
    if (!secrets.provider_session_id || !pxPayResult) return respond({ status: 'pending' })
    const response = await windcavePxPayRequest(windcavePxPayProcessResponse({ ...pxPayCredentials(), result: pxPayResult }))
    result = windcavePxPayOutcome(response, { txnId: secrets.provider_session_id, merchantReference: bookingCardResultReference(reservation.reservation_no, attempt.id, response) })
  } else {
    return respond({ status: 'failed', error: 'Airwallex card saving has been removed; add the card with Windcave' })
  }

  if (result.status === 'pending') return respond({ status: 'pending' })
  if (result.status === 'failed') {
    await admin.from('booking_payment_methods').update({ status: 'failed', failure_reason: result.reason }).eq('id', attempt.id).eq('status', 'pending')
    return respond({ status: 'failed', error: result.reason })
  }
  if (!/^[0-9]{2,4}$/.test(result.last4 || '0000')) result.last4 = null
  if (!attempt.customer_id) await admin.from('booking_payment_methods').update({ status: 'replaced' }).eq('reservation_id', attempt.reservation_id).is('customer_id', null).eq('provider', attempt.provider).eq('status', 'active').neq('id', attempt.id)
  const { error: secretUpdateError } = await admin.from('booking_payment_method_secrets').update({ provider_consent_id: result.token, provider_reference: result.transactionId }).eq('payment_method_id', attempt.id)
  if (secretUpdateError) throw new Error('Could not retain the verified card token')
  const { error: activeError } = await admin.from('booking_payment_methods').update({ status: 'active', card_brand: result.brand, card_last4: result.last4, card_expiry_month: result.expiryMonth, card_expiry_year: result.expiryYear, failure_reason: null, verified_at: new Date().toISOString() }).eq('id', attempt.id).eq('status', 'pending')
  if (activeError) throw new Error('The card was verified, but its booking record could not be updated. Check card status before retrying.')
  if (attempt.card_link_id) await admin.from('booking_card_links').update({ used_at: new Date().toISOString() }).eq('id', attempt.card_link_id).is('used_at', null)
  return respond({ status: 'active', card: { brand: result.brand, last4: result.last4, expiryMonth: result.expiryMonth, expiryYear: result.expiryYear } })
}

type StartReservation = { id: string; reservation_no: string; customer_email: string; customer_phone: string | null; customer_mobile: string | null }
async function startWindcave(admin: AdminClient, url: string, reservation: StartReservation, o: { createdBy: string; customerId: string | null; returnUrl: URL; linkId?: string; onPending: (id: string) => void }) {
  const { data: attempt, error: attemptError } = await admin.from('booking_payment_methods').insert({ reservation_id: reservation.id, customer_id: o.customerId, provider: 'windcave', status: 'pending', consent_confirmed_at: new Date().toISOString(), created_by: o.createdBy, card_link_id: o.linkId ?? null }).select('id').single()
  if (attemptError || !attempt) return json({ error: 'Could not create the card-saving request' }, 500)
  o.onPending(attempt.id)
  o.returnUrl.searchParams.set('attempt', attempt.id)
  const txnId = bookingCardTxnId(attempt.id)
  const callbackUrl = new URL(`${url.replace(/\/$/, '')}/functions/v1/booking-save-card`)
  callbackUrl.searchParams.set('attempt', attempt.id)
  const response = await windcavePxPayRequest(windcavePxPayGenerateRequest({
    ...pxPayCredentials(), merchantReference: bookingCardMerchantReference(reservation.reservation_no, attempt.id), txnId, returnUrl: o.returnUrl.toString(), callbackUrl: callbackUrl.toString(),
    email: reservation.customer_email, phone: reservation.customer_mobile || reservation.customer_phone,
  }))
  const hosted = windcavePxPayHostedUrl(response)
  if ('error' in hosted) throw new ProviderError('Windcave did not provide a card form', 502, hosted.error)
  const { error: secretError } = await admin.from('booking_payment_method_secrets').upsert({ payment_method_id: attempt.id, provider: 'windcave', provider_customer_id: null, provider_session_id: txnId }, { onConflict: 'payment_method_id' })
  if (secretError) throw new Error('Could not retain the provider session for verification')
  return json({ attemptId: attempt.id, checkoutUrl: hosted.url })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (!['GET', 'POST'].includes(req.method)) return json({ error: 'Method not allowed' }, 405)
  const url = Deno.env.get('SUPABASE_URL'), serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'), anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  if (!url || !serviceKey || !anonKey) return json({ error: 'Card service unavailable' }, 503)
  const admin = createClient(url, serviceKey)
  const isCallback = req.method === 'GET'
  let pendingAttempt: string | null = null
  try {
    // Windcave's FPRN callback is server-to-server. Its encrypted result is verified
    // with PxPay and bound to the original attempt before any saved-card state changes.
    if (isCallback) {
      const callback = new URL(req.url).searchParams
      const attemptId = callback.get('attempt') || ''
      const result = callback.get('result') || ''
      const callbackUserId = callback.get('userid') || ''
      if (!z.string().uuid().safeParse(attemptId).success || !result) return json({ error: 'Invalid card callback' }, 400)
      if (callbackUserId !== pxPayCredentials().userId) return json({ error: 'Card callback rejected' }, 403)
      return await confirmCardAttempt(admin, attemptId, result, { callback: true, expectedProvider: 'windcave' })
    }

    const raw = await req.json().catch(() => null)
    const customer = CustomerSchema.safeParse(raw)
    if (customer.success) {
      const c = customer.data
      const found = await activeLink(admin, c.token)
      if (!found) return json({ error: 'This card link has expired or has already been used. Please contact James Blond for a new link.' }, 410)
      const { link, reservation } = found
      if (c.action === 'customer-info') return json({ reservationNo: reservation.reservation_no, firstName: reservation.customer_first_name })
      if (c.action === 'customer-confirm') {
        const { data: own } = await admin.from('booking_payment_methods').select('id').eq('id', c.attemptId).eq('card_link_id', link.id).maybeSingle()
        if (!own) return json({ error: 'Card-saving request not found' }, 404)
        return await confirmCardAttempt(admin, c.attemptId, c.result)
      }
      if (!allowedStaffCardReturnOrigin(c.returnOrigin)) return json({ error: 'Return address is not allowed' }, 400)
      const customerId = await ensureCustomer(admin, reservation)
      const returnUrl = new URL(`${c.returnOrigin}/card-vault`)
      returnUrl.searchParams.set('t', c.token)
      return await startWindcave(admin, url, reservation, { createdBy: link.created_by, customerId, returnUrl, linkId: link.id, onPending: id => { pendingAttempt = id } })
    }

    const userId = await staffUser(req, admin, url, anonKey)
    if (!userId) return json({ error: 'Office staff access required' }, 403)
    let body: z.infer<typeof RequestSchema>
    try { body = RequestSchema.parse(raw) } catch (error) {
      return json({ error: 'Choose a provider, saved booking and confirmed customer consent, or supply a valid card attempt', details: error instanceof z.ZodError ? error.flatten() : undefined }, 400)
    }

    if (body.action === 'check-windcave') {
      const { data: companyAdmin } = await admin.rpc('has_role', { _user_id: userId, _role: 'admin' });
      if (companyAdmin !== true) return json({ error: 'Company administrator required' }, 403)
      const response = await windcavePxPayRequest(windcavePxPayGenerateRequest({
        ...pxPayCredentials(), merchantReference: 'JB-PXPAY-CONNECTION-CHECK', txnId: bookingCardTxnId(crypto.randomUUID()),
        returnUrl: 'https://www.jamesblond.co.nz/admin/card-save-return',
      }))
      const hosted = windcavePxPayHostedUrl(response)
      if ('error' in hosted) throw new ProviderError('Windcave did not accept the PxPay credentials', 502, hosted.error)
      return json({ ready: true })
    }

    if (body.action === 'send-link') {
      await staffBookingCheck(admin, userId, body.reservationId, 'view_cards')
      await staffBookingCheck(admin, userId, body.reservationId, 'documents')
      if (!allowedStaffCardReturnOrigin(body.origin)) return json({ error: 'Link address is not allowed' }, 400)
      const { data: r } = await admin.from('booking_reservations').select('id,reservation_no,status,customer_email,customer_first_name,customer_last_name').eq('id', body.reservationId).single()
      if (!r) return json({ error: 'Reservation not found' }, 404)
      if (r.status === 'cancelled') return json({ error: 'A card cannot be added to a cancelled booking' }, 400)
      const recipient = body.to || r.customer_email
      if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) return json({ error: 'Enter a valid email address' }, 400)
      const resend = Deno.env.get('RESEND_API_KEY')
      if (!resend) return json({ error: 'Email sending is not configured' }, 503)
      const bytes = crypto.getRandomValues(new Uint8Array(32))
      const token = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
      const { data: link, error: linkError } = await admin.from('booking_card_links').insert({ reservation_id: r.id, token_hash: await sha256(token), sent_to: recipient, created_by: userId }).select('id').single()
      if (linkError || !link) return json({ error: 'Could not create the card link' }, 500)
      const { data: co } = await admin.from('booking_company_settings').select('trading_name,company_name,address,suburb,city,region,postcode,country,phone,email').eq('id', 'main').maybeSingle()
      const brand = co?.trading_name || co?.company_name || 'James Blond'
      const href = `${body.origin.replace(/\/$/, '')}/card-vault?t=${token}`
      const sig = [brand, co?.address, [co?.suburb, co?.city, co?.region, co?.postcode].filter(Boolean).join(' '), co?.country, co?.phone ? `Phone: ${co.phone}` : ''].filter(Boolean).map(escHtml).join('<br>')
      const number = customerBookingNumber(r.reservation_no)
      const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#111"><p>Booking # ${escHtml(number)}</p><p>Dear ${escHtml(`${r.customer_first_name} ${r.customer_last_name}`.trim())}</p>${body.message.trim() ? `<p style="white-space:pre-wrap">${escHtml(body.message.trim())}</p>` : ''}<p>PLEASE <a href="${escHtml(href)}">CLICK HERE</a> to enter your credit card details into the secure vault.</p><p style="font-size:12px;color:#555">This link is for your booking only and expires in 7 days. Your card is saved securely by Windcave and is not charged when you save it.</p><p>Kind regards<br>${sig}</p></div>`
      const subject = `Credit Card Authorisation - Vehicle Rental Agreement #${number}`
      const sent = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${resend}`, 'Content-Type': 'application/json', 'Idempotency-Key': `jb-card-link-${link.id}` },
        body: JSON.stringify({ from: 'James Blond Rentals <info@jamesblond.co.nz>', to: [recipient], ...(body.cc.length ? { cc: body.cc } : {}), reply_to: co?.email || 'info@jamesblond.co.nz', subject, html }), signal: AbortSignal.timeout(15000) })
      if (!sent.ok) { await admin.from('booking_card_links').delete().eq('id', link.id); return json({ error: 'The card link email could not be sent. Please try again.' }, 502) }
      await admin.from('booking_reservation_history').insert({ reservation_id: r.id, changed_by: userId, action: 'card_link_emailed', detail: { to: recipient, cc: body.cc } })
      return json({ sent: true, to: recipient })
    }

    if (body.action === 'confirm') {
      const { data: attempt } = await admin.from('booking_payment_methods').select('reservation_id').eq('id', body.attemptId).single()
      if (!attempt?.reservation_id) return json({ error: 'Card attempt not found' }, 404)
      await staffBookingCheck(admin, userId, attempt.reservation_id, 'view_cards')
      return await confirmCardAttempt(admin, body.attemptId, body.result)
    }
    await staffBookingCheck(admin, userId, body.reservationId, 'view_cards')

    if (!allowedStaffCardReturnOrigin(body.returnOrigin)) return json({ error: 'Return address is not allowed' }, 400)
    const { data: reservation, error: reservationError } = await admin.from('booking_reservations').select('id,reservation_no,status,customer_id,customer_email,customer_phone,customer_mobile').eq('id', body.reservationId).single()
    if (reservationError || !reservation) return json({ error: 'Reservation not found' }, 404)
    if (reservation.status === 'cancelled') return json({ error: 'A card cannot be added to a cancelled booking' }, 400)
    return await startWindcave(admin, url, reservation, { createdBy: userId, customerId: reservation.customer_id ?? null, returnUrl: new URL(`${body.returnOrigin}/admin/card-save-return`), onPending: id => { pendingAttempt = id } })
  } catch (error) {
    if (pendingAttempt) await admin.from('booking_payment_methods').update({ status: 'failed', failure_reason: error instanceof Error ? error.message.slice(0, 300) : 'Card setup failed' }).eq('id', pendingAttempt).eq('status', 'pending')
    if (isCallback) {
      console.error('Windcave card callback failed', error instanceof Error ? error.message : 'Unknown error')
      return json({ error: 'Card result could not be processed' }, 500)
    }
    if (error instanceof ProviderError) return json({ error: error.message, providerStatus: error.status, details: error.details }, error.status === 503 ? 503 : 502)
    console.error('booking-save-card failed', error)
    return json({ error: error instanceof Error ? error.message : 'Card setup failed' }, 500)
  }
})
