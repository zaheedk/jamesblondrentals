import { createClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@3.23.8'
import { airwallexRequest, corsHeaders, getAirwallexEnv, json } from '../_shared/airwallex.ts'
import { allowedStaffCardReturnOrigin, bookingCardMerchantReference, windcaveCardOutcome, type WindcaveSession } from '../_shared/booking-card-policy.ts'

const RequestSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('start'), provider: z.enum(['windcave', 'airwallex']), reservationId: z.string().uuid(), consent: z.literal(true), returnOrigin: z.string().max(300) }),
  z.object({ action: z.literal('confirm'), attemptId: z.string().uuid() }),
])
interface Customer { id: string }
interface Card { brand?: string; last4?: string; expiry_month?: string; expiry_year?: string }
interface Consent { id: string; status: string; created_at?: string; payment_method?: { id?: string; card?: Card } }

class ProviderError extends Error {
  constructor(message: string, readonly status: number, readonly details: string) { super(message) }
}

async function staffUser(req: Request, admin: ReturnType<typeof createClient>, url: string, anonKey: string) {
  const authHeader = req.headers.get('Authorization') || ''
  if (!authHeader.startsWith('Bearer ')) return null
  const userClient = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } } })
  const { data, error } = await userClient.auth.getClaims(authHeader.replace(/^Bearer\s+/i, ''))
  if (error || !data?.claims?.sub) return null
  const { data: roles, error: roleError } = await admin.from('user_roles').select('role').eq('user_id', data.claims.sub).in('role', ['admin', 'moderator']).limit(1)
  if (roleError || !roles?.length) return null
  return data.claims.sub
}

async function windcaveRequest<T>(method: 'GET' | 'POST', path: string, payload?: unknown): Promise<T> {
  const lovableKey = Deno.env.get('LOVABLE_API_KEY')
  const connectionKey = Deno.env.get('WINDCAVE_API_KEY')
  if (!lovableKey || !connectionKey) throw new ProviderError('Windcave is not connected yet', 503, 'Complete the secure Windcave connection before saving cards.')
  const response = await fetch(`https://connector-gateway.lovable.dev/windcave${path}`, {
    method, headers: { Authorization: `Bearer ${lovableKey}`, 'X-Connection-Api-Key': connectionKey, 'Content-Type': 'application/json' },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  })
  const text = await response.text()
  if (!response.ok) {
    console.error('Windcave request failed', method, path, response.status, text.slice(0, 1000))
    throw new ProviderError('Windcave request failed', response.status, text.slice(0, 1000))
  }
  try { return JSON.parse(text) as T } catch { throw new ProviderError('Windcave returned an unreadable response', 502, text.slice(0, 300)) }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  const url = Deno.env.get('SUPABASE_URL'), serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'), anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  if (!url || !serviceKey || !anonKey) return json({ error: 'Card service unavailable' }, 503)
  const admin = createClient(url, serviceKey)
  const userId = await staffUser(req, admin, url, anonKey)
  if (!userId) return json({ error: 'Office staff access required' }, 403)

  let body: z.infer<typeof RequestSchema>
  try { body = RequestSchema.parse(await req.json()) } catch (error) {
    return json({ error: 'Choose a provider, saved booking and confirmed customer consent, or supply a valid card attempt', details: error instanceof z.ZodError ? error.flatten() : undefined }, 400)
  }
  let pendingAttempt: string | null = null
  try {
    if (body.action === 'start') {
      if (!allowedStaffCardReturnOrigin(body.returnOrigin)) return json({ error: 'Return address is not allowed' }, 400)
      const { data: reservation, error: reservationError } = await admin.from('booking_reservations').select('id,reservation_no,status,customer_email').eq('id', body.reservationId).single()
      if (reservationError || !reservation) return json({ error: 'Reservation not found' }, 404)
      if (reservation.status === 'cancelled') return json({ error: 'A card cannot be added to a cancelled booking' }, 400)
      const { data: attempt, error: attemptError } = await admin.from('booking_payment_methods').insert({ reservation_id: reservation.id, provider: body.provider, status: 'pending', consent_confirmed_at: new Date().toISOString(), created_by: userId }).select('id').single()
      if (attemptError || !attempt) return json({ error: 'Could not create the card-saving request' }, 500)
      pendingAttempt = attempt.id
      const returnUrl = new URL(`${body.returnOrigin}/admin/card-save-return`)
      returnUrl.searchParams.set('attempt', attempt.id)
      const merchantReference = bookingCardMerchantReference(reservation.reservation_no, attempt.id)
      let checkoutUrl: string
      let customerId: string | null = null
      let sessionId: string | null = null

      if (body.provider === 'windcave') {
        const session = await windcaveRequest<WindcaveSession & { links?: { rel?: string; href?: string }[] }>('POST', '/api/v1/sessions', {
          type: 'validate', amount: '0.00', currency: 'NZD', merchantReference,
          callbackUrls: { approved: returnUrl.toString(), declined: returnUrl.toString(), cancelled: returnUrl.toString() },
          storeCard: true, storedCardIndicator: 'unscheduledcredentialonfileinitial', methods: ['card'],
        })
        const hpp = session.links?.find(link => link.rel === 'hpp')?.href
        if (!session.id || !hpp) throw new ProviderError('Windcave did not return a hosted card form', 502, 'Missing session or hosted-page link')
        const hosted = new URL(hpp)
        if (hosted.protocol !== 'https:' || hosted.hostname !== 'sec.windcave.com') throw new ProviderError('Windcave returned an unsafe hosted-page address', 502, 'Unexpected hosted-page host')
        checkoutUrl = hosted.toString(); sessionId = session.id
      } else {
        const customer = await airwallexRequest<Customer>('POST', '/api/v1/pa/customers/create', {
          request_id: `booking-card-${attempt.id}-customer`, merchant_customer_id: attempt.id,
          ...(reservation.customer_email ? { email: reservation.customer_email } : {}),
        })
        customerId = customer.id; sessionId = customer.id
        const secret = await airwallexRequest<{ client_secret: string }>('GET', `/api/v1/pa/customers/${customerId}/generate_client_secret`)
        const { checkoutBase } = getAirwallexEnv()
        checkoutUrl = `${checkoutBase}/#/standalone/checkout?` + new URLSearchParams({
          mode: 'recurring', client_secret: secret.client_secret, customer_id: customerId, currency: 'NZD', country_code: 'NZ', methods: 'card',
          recurringOptions: JSON.stringify({ card: { next_triggered_by: 'merchant', merchant_trigger_reason: 'unscheduled', requires_cvc: false } }),
          successUrl: returnUrl.toString(), failUrl: returnUrl.toString(), cancelUrl: returnUrl.toString(),
        }).toString()
      }
      const { error: secretError } = await admin.from('booking_payment_method_secrets').upsert({ payment_method_id: attempt.id, provider: body.provider, provider_customer_id: customerId, provider_session_id: sessionId }, { onConflict: 'payment_method_id' })
      if (secretError) throw new Error('Could not retain the provider session for verification')
      return json({ attemptId: attempt.id, checkoutUrl })
    }

    const { data: attempt, error: attemptError } = await admin.from('booking_payment_methods').select('*').eq('id', body.attemptId).single()
    if (attemptError || !attempt) return json({ error: 'Card-saving request not found' }, 404)
    if (attempt.status === 'active') return json({ status: 'active', card: { brand: attempt.card_brand, last4: attempt.card_last4, expiryMonth: attempt.card_expiry_month, expiryYear: attempt.card_expiry_year } })
    if (attempt.status !== 'pending') return json({ status: attempt.status, error: attempt.failure_reason || 'This card-saving request is no longer active' })
    const { data: secrets, error: secretsError } = await admin.from('booking_payment_method_secrets').select('*').eq('payment_method_id', attempt.id).single()
    if (secretsError || !secrets) return json({ status: 'pending' })
    const { data: reservation } = await admin.from('booking_reservations').select('reservation_no').eq('id', attempt.reservation_id).single()
    if (!reservation) return json({ error: 'Reservation not found' }, 404)

    let result: { status: 'pending' } | { status: 'failed'; reason: string } | { status: 'active'; token: string; transactionId: string | null; brand: string | null; last4: string | null; expiryMonth: number | null; expiryYear: number | null }
    if (attempt.provider === 'windcave') {
      if (!secrets.provider_session_id) return json({ status: 'pending' })
      const session = await windcaveRequest<WindcaveSession>('GET', `/api/v1/sessions/${encodeURIComponent(secrets.provider_session_id)}`)
      result = windcaveCardOutcome(session, { sessionId: secrets.provider_session_id, merchantReference: bookingCardMerchantReference(reservation.reservation_no, attempt.id) })
    } else {
      if (!secrets.provider_customer_id) return json({ status: 'pending' })
      const list = await airwallexRequest<{ items: Consent[] }>('GET', `/api/v1/pa/payment_consents?customer_id=${encodeURIComponent(secrets.provider_customer_id)}&status=VERIFIED`)
      const consent = (list.items || []).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))[0]
      if (!consent) result = { status: 'pending' }
      else {
        let card = consent.payment_method?.card
        if (!card && consent.payment_method?.id) {
          const method = await airwallexRequest<{ card?: Card }>('GET', `/api/v1/pa/payment_methods/${encodeURIComponent(consent.payment_method.id)}`)
          card = method.card
        }
        result = { status: 'active', token: consent.id, transactionId: consent.payment_method?.id || null, brand: card?.brand || null, last4: card?.last4 || null,
          expiryMonth: Number(card?.expiry_month) || null, expiryYear: card?.expiry_year ? (String(card.expiry_year).length === 2 ? 2000 + Number(card.expiry_year) : Number(card.expiry_year)) : null }
      }
    }

    if (result.status === 'pending') return json({ status: 'pending' })
    if (result.status === 'failed') {
      await admin.from('booking_payment_methods').update({ status: 'failed', failure_reason: result.reason }).eq('id', attempt.id).eq('status', 'pending')
      return json({ status: 'failed', error: result.reason })
    }
    if (!/^[0-9]{4}$/.test(result.last4 || '0000')) result.last4 = null
    await admin.from('booking_payment_methods').update({ status: 'replaced' }).eq('reservation_id', attempt.reservation_id).eq('provider', attempt.provider).eq('status', 'active').neq('id', attempt.id)
    const { error: secretUpdateError } = await admin.from('booking_payment_method_secrets').update({ provider_consent_id: result.token, provider_reference: result.transactionId }).eq('payment_method_id', attempt.id)
    if (secretUpdateError) throw new Error('Could not retain the verified card token')
    const { error: activeError } = await admin.from('booking_payment_methods').update({ status: 'active', card_brand: result.brand, card_last4: result.last4, card_expiry_month: result.expiryMonth, card_expiry_year: result.expiryYear, failure_reason: null, verified_at: new Date().toISOString() }).eq('id', attempt.id).eq('status', 'pending')
    if (activeError) throw new Error('The card was verified, but its booking record could not be updated. Check card status before retrying.')
    return json({ status: 'active', card: { brand: result.brand, last4: result.last4, expiryMonth: result.expiryMonth, expiryYear: result.expiryYear } })
  } catch (error) {
    if (pendingAttempt) await admin.from('booking_payment_methods').update({ status: 'failed', failure_reason: error instanceof Error ? error.message.slice(0, 300) : 'Card setup failed' }).eq('id', pendingAttempt).eq('status', 'pending')
    if (error instanceof ProviderError) return json({ error: error.message, providerStatus: error.status, details: error.details }, error.status === 503 ? 503 : 502)
    console.error('booking-save-card failed', error)
    return json({ error: error instanceof Error ? error.message : 'Card setup failed' }, 500)
  }
})
