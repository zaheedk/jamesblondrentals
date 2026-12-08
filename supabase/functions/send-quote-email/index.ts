import { customerAccess, authorisedBooking, AccessError } from "../_shared/customer-access.ts";
import { issueQuoteLink } from '../_shared/rcm-quote-access.ts';
import * as React from 'npm:react@18.3.1'
import { renderAsync } from 'npm:@react-email/components@0.0.22'
import { TEMPLATES } from '../_shared/transactional-email-templates/registry.ts'

const FROM_EMAIL = 'James Blond Rentals <info@jamesblond.co.nz>'
const TEMPLATE_NAME = 'quote-follow-up'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

const str = (v: unknown, max = 200) =>
  typeof v === 'string' ? v.slice(0, max) : ''

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  let access: Awaited<ReturnType<typeof customerAccess>>;
  try { access = await customerAccess(req) } catch (error) { return json({ error: 'Please sign in' }, error instanceof AccessError ? error.status : 503) }
  const resendApiKey = Deno.env.get('RESEND_API_KEY')
  if (!resendApiKey) {
    console.error('RESEND_API_KEY not configured')
    return json({ error: 'Email service not configured' }, 500)
  }

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid JSON in request body' }, 400)
  }

  let booking;
  try { booking = await authorisedBooking(access, str(body.reservationRef, 120).trim()) }
  catch(error) { return json({ error: 'Booking access denied' }, error instanceof AccessError ? error.status : 503) }
  const recipientEmail = booking.customer_email;
  if (!recipientEmail) return json({ error: 'Booking has no email' },409);
  const reservationRef = booking.reservation_reference || booking.booking_reference;
  let completeUrl: string;
  try { completeUrl = (await issueQuoteLink(access.admin, reservationRef || '', recipientEmail)).url; }
  catch { return json({ error: 'Quote link could not be verified. Please ask staff to check the booking.' }, 503); }
  const templateData = {
    customerName: [booking.customer_first_name,booking.customer_last_name].filter(Boolean).join(' '),
    reservationRef, reservationNo: booking.booking_reference || '', vehicleName: booking.vehicle_name || '',
    pickupDate: booking.pickup_date, pickupTime: booking.pickup_time, dropoffDate: booking.dropoff_date, dropoffTime: booking.dropoff_time,
    pickupLocation: booking.pickup_location_name || '', dropoffLocation: booking.dropoff_location_name || '',
    totalCost: String(booking.total_amount ?? ''), completeUrl,
  };

  const template = TEMPLATES[TEMPLATE_NAME]
  const html = await renderAsync(React.createElement(template.component, templateData))
  const subject =
    typeof template.subject === 'function' ? template.subject(templateData) : template.subject

  const resendRes = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${resendApiKey}`,
    },
    body: JSON.stringify({
      from: FROM_EMAIL,
      to: [recipientEmail],
      bcc: ['info@jamesblond.co.nz'],
      subject,
      html,
    }),
  })

  const resendData = await resendRes.json()
  if (!resendRes.ok) {
    console.error('Resend API error:', resendData)
    return json({ error: 'Failed to send email', details: resendData }, 500)
  }

  console.log('Quote follow-up email sent', { reservationRef, emailId: resendData.id })
  return json({ success: true, emailId: resendData.id })
})