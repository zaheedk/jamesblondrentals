import { staffBookingCheck } from '../_shared/booking-staff-access.ts'
import { customerBookingNumber } from '../_shared/customer-booking-number.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { z } from 'npm:zod@3.23.8'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const Body = z.object({ reservationId: z.string().uuid(), html: z.string().min(200).max(200000), requestId: z.string().uuid(), kind: z.enum(['invoice', 'receipt', 'confirmation']).default('invoice'), to: z.string().trim().email().max(254).optional(), cc: z.array(z.string().trim().email().max(254)).max(10).default([]), message: z.string().max(2000).default('') })
const esc = (v: string) => v.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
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

  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400)
  const { reservationId, html, requestId, kind, to, cc, message } = parsed.data
  try { await staffBookingCheck(admin, userId, reservationId, 'documents'); await staffBookingCheck(admin, userId, reservationId, 'view_financials'); } catch { return json({ error: 'Document access denied' }, 403) }
  // The recipient always comes from the saved booking, never from the browser.
  const { data: r } = await admin.from('booking_reservations').select('id,reservation_no,customer_email,customer_first_name,customer_last_name').eq('id', reservationId).single()
  if (!r) return json({ error: 'Booking not found' }, 404)
  const recipient = to || r.customer_email
  if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) return json({ error: 'Enter a valid email address' }, 400)
  const note = message.trim() ? `<div style="font-family:Arial,sans-serif;font-size:14px;max-width:760px;margin:16px auto;white-space:pre-wrap">${esc(message.trim())}</div>` : ''
  const numberedHtml = html.replaceAll(r.reservation_no, customerBookingNumber(r.reservation_no))
  const body = note ? numberedHtml.replace(/<body([^>]*)>/i, m => m + note) : numberedHtml
  const key = Deno.env.get('RESEND_API_KEY')
  if (!key) return json({ error: 'Email sending is not configured' }, 503)
  const number = customerBookingNumber(r.reservation_no)
  if (!number) return json({ error: 'A customer booking number is required' }, 400)
  const { data: co } = await admin.from('booking_company_settings').select('trading_name,company_name,email').eq('id', 'main').maybeSingle()
  const brand = co?.trading_name || co?.company_name || 'James Blond Rentals'
  const replyTo = co?.email || 'info@jamesblond.co.nz'
  const subject = kind === 'receipt' ? `Receipt ${number} — ${brand}` : kind === 'confirmation' ? `${brand} Vehicle Booking Confirmation #${number}` : `Tax invoice ${number} — ${brand}`
  const response = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': `jb-${kind}-${requestId}` },
    body: JSON.stringify({ from: FROM, to: [recipient], ...(cc.length ? { cc } : {}), reply_to: replyTo, subject, html: body }), signal: AbortSignal.timeout(15000) })
  if (!response.ok) return json({ error: `The ${kind} email could not be sent. Please try again.` }, 502)
  await admin.from('booking_reservation_history').insert({ reservation_id: r.id, changed_by: userId, action: `${kind}_emailed`, detail: { to: recipient, cc, request_id: requestId, message: message.trim() || undefined } })
  return json({ sent: true, to: recipient })
})
