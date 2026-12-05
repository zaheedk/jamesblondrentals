// Creates an Airwallex payment intent and returns a hosted-checkout URL.
// Used for the Klarna (buy now, pay later) option at James Blond checkout.
import { customerAccess, authorisedBooking, AccessError } from '../_shared/customer-access.ts'
import {
  airwallexRequest,
  corsHeaders,
  getAirwallexEnv,
  json,
  str,
} from '../_shared/airwallex.ts'


const ALLOWED_CURRENCIES = ['NZD', 'AUD', 'USD', 'GBP', 'EUR']
const MAX_AMOUNT = 20000

interface IntentResponse {
  id: string
  client_secret: string
  status?: string
  currency?: string
  amount?: number
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }
  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405)
  }

  let access: Awaited<ReturnType<typeof customerAccess>>;
  try { access = await customerAccess(req) } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Please sign in' }, error instanceof AccessError ? error.status : 503);
  }
  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid JSON in request body' }, 400)
  }

  const reservationRef = str(body.reservationRef, 64).trim()
  if (!reservationRef) {
    return json({ error: 'reservationRef is required' }, 400)
  }

  const amount = Number(body.amount)
  if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT) {
    return json({ error: 'A valid amount is required' }, 400)
  }

  const currency = (str(body.currency, 3) || 'NZD').toUpperCase()
  if (!ALLOWED_CURRENCIES.includes(currency)) {
    return json({ error: 'Unsupported currency' }, 400)
  }

  const returnUrlRaw = str(body.returnUrl, 500).trim()
  let returnUrl: URL
  try {
    returnUrl = new URL(returnUrlRaw)
  } catch {
    return json({ error: 'A valid returnUrl is required' }, 400)
  }
  const allowedHosts = ['jamesblond.co.nz', 'www.jamesblond.co.nz', 'localhost']
  const isAllowedHost =
    allowedHosts.includes(returnUrl.hostname) || returnUrl.hostname.endsWith('.lovable.app')
  if (!isAllowedHost) {
    return json({ error: 'returnUrl host is not allowed' }, 400)
  }

  const paymentMethod = (str(body.paymentMethod, 32) || 'klarna').toLowerCase()

  const customerEmail = str(body.customerEmail, 320).trim()
  const customerFirstName = str(body.customerFirstName, 100).trim()
  const customerLastName = str(body.customerLastName, 100).trim()
  const customerCountry = (str(body.customerCountry, 2) || 'NZ').toUpperCase()
  const vehicleName = str(body.vehicleName, 160).trim()

  try {
    const booking = await authorisedBooking(access, reservationRef)
    const total = Number(booking.total_amount)
    if (!Number.isFinite(total) || total <= 0 || total > MAX_AMOUNT || currency !== 'NZD' || ![total, Math.min(50,total)].includes(amount)) throw new AccessError('Payment amount needs staff review',409)
    if (['paid','refunded'].includes(booking.payment_status ?? '') || booking.date_closed || ['closed','returned','completed','cancelled'].includes(booking.booking_status ?? '')) throw new AccessError('This booking cannot accept a new payment',409)
    const canonicalRef = booking.reservation_reference || booking.booking_reference
    if (!canonicalRef) throw new AccessError('Booking needs staff review',409)
    const { checkoutBase } = getAirwallexEnv()
    const requestId = `legacy-${booking.id}-${amount === total ? 'full' : 'deposit'}`
    const merchantOrderId = requestId

    const intent = await airwallexRequest<IntentResponse>(
      'POST',
      '/api/v1/pa/payment_intents/create',
      {
        request_id: requestId,
        amount: Number(amount.toFixed(2)),
        currency,
        merchant_order_id: merchantOrderId,
        descriptor: 'James Blond Rentals',
        return_url: returnUrl.toString(),
        metadata: {
          reservation_ref: canonicalRef,
          payment_method: paymentMethod,
          vehicle: vehicleName,
        },
        order: {
          products: [
            {
              name: vehicleName || 'Vehicle rental',
              desc: `James Blond Rentals booking ${reservationRef}`,
              quantity: 1,
              unit_price: Number(amount.toFixed(2)),
              currency,
              type: 'rental',
            },
          ],
          type: 'rental',
        },
        ...(customerEmail
          ? {
              customer: {
                email: booking.customer_email,
                first_name: booking.customer_first_name || undefined,
                last_name: booking.customer_last_name || undefined,
                merchant_customer_id: reservationRef,
              },
            }
          : {}),
      },
    )

    // Record the attempt so the webhook and staff have an audit trail.
    {
      const admin = access.admin
      const { error: insertError } = await admin.from('payment_transactions').upsert(
        {
          provider: 'airwallex',
          provider_intent_id: intent.id,
          provider_payment_method: paymentMethod,
          reservation_reference: canonicalRef,
          amount: Number(amount.toFixed(2)),
          currency,
          status: 'pending',
          customer_email: booking.customer_email || null,
          raw_payload: { merchant_order_id: merchantOrderId, request_id: requestId },
        },
        { onConflict: 'provider,provider_intent_id', ignoreDuplicates: true },
      )
      if (insertError) {
        throw new AccessError('Payment record unavailable; contact staff before retrying', 503)
      }
    }

    const successUrl = new URL(returnUrl.toString())
    successUrl.searchParams.set('provider', 'airwallex')
    successUrl.searchParams.set('intent_id', intent.id)
    successUrl.searchParams.set('awx_result', 'success')

    const failUrl = new URL(returnUrl.toString())
    failUrl.searchParams.set('provider', 'airwallex')
    failUrl.searchParams.set('intent_id', intent.id)
    failUrl.searchParams.set('awx_result', 'failed')

    const checkoutUrl =
      `${checkoutBase}/#/standalone/checkout?` +
      new URLSearchParams({
        intent_id: intent.id,
        client_secret: intent.client_secret,
        currency,
        country_code: customerCountry,
        methods: paymentMethod,
        successUrl: successUrl.toString(),
        failUrl: failUrl.toString(),
        cancelUrl: failUrl.toString(),
      }).toString()

    return json({
      status: 'OK',
      intentId: intent.id,
      merchantOrderId,
      checkoutUrl,
    })
  } catch (error) {
    console.error('Airwallex create payment failed:', error)
    return json(
      { error: error instanceof AccessError ? error.message : 'Failed to create Airwallex payment' },
      error instanceof AccessError ? error.status : 502,
    )
  }
})
