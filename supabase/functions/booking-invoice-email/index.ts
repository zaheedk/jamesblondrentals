import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { z } from 'npm:zod@3.23.8'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const Body = z.object({ reservationId: z.string().uuid(), html: z.string().min(200).max(200000), requestId: z.string().uuid(), kind: z.enum(['invoice', 'receipt', 'confirmation']).default('invoice') })
const FROM = 'James Blond Rentals <info@jamesblond.co.nz>'

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  const url = Deno.env.get('SUPABASE_URL')!, anon = Deno.env.get('SUPABASE_ANON_KEY')!
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const header = req.headers.get('Authorization') || ''
  if (!header.startsWith('Bearer ')) return json({ error: 'Staff sign-in required' }, 403)
  const caller = createClient(url, anon, { global: { headers: { Authorization: header } } })
  const { data: claims } = await caller.auth.getClaims(header.slice(7))
  const userId = claims?.claims?.sub
  if (!userId) return json({ error: 'Staff sign-in required' }, 403)
  const { data: roles } = await admin.from('user_roles').select('role').eq('user_id', userId).in('role', ['admin', 'moderator']).limit(1)
  if (!roles?.length) return json({ error: 'Staff sign-in required' }, 403)
  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400)
  const { reservationId, html, requestId, kind } = parsed.data
  // The recipient always comes from the saved booking, never from the browser.
  const { data: r } = await admin.from('booking_reservations').select('id,reservation_no,customer_email,customer_first_name,customer_last_name').eq('id', reservationId).single()
  if (!r) return json({ error: 'Booking not found' }, 404)
  if (!r.customer_email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.customer_email)) return json({ error: 'This booking has no valid customer email' }, 400)
  const key = Deno.env.get('RESEND_API_KEY')
  if (!key) return json({ error: 'Email sending is not configured' }, 503)
  const number = r.reservation_no || 'booking'
  const { data: co } = await admin.from('booking_company_settings').select('trading_name,company_name,email').eq('id', 'main').maybeSingle()
  const brand = co?.trading_name || co?.company_name || 'James Blond Rentals'
  const replyTo = co?.email || 'info@jamesblond.co.nz'
  const subject = kind === 'receipt' ? `Receipt ${number} — ${brand}` : kind === 'confirmation' ? `${brand} Vehicle Booking Confirmation #${number}` : `Tax invoice ${number} — ${brand}`
  const response = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': `jb-${kind}-${requestId}` },
    body: JSON.stringify({ from: FROM, to: [r.customer_email], reply_to: replyTo, subject, html }), signal: AbortSignal.timeout(15000) })
  if (!response.ok) return json({ error: `The ${kind} email could not be sent. Please try again.` }, 502)
  await admin.from('booking_reservation_history').insert({ reservation_id: r.id, changed_by: userId, action: `${kind}_emailed`, detail: { to: r.customer_email, request_id: requestId } })
  return json({ sent: true, to: r.customer_email })
})
