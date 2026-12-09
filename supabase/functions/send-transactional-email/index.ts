import { createClient } from 'npm:@supabase/supabase-js@2'
import { resolveCustomerBookingNumber } from '../_shared/resolve-customer-booking-number.ts'
import { privilegedAccess } from "../_shared/privileged-access.ts";
import { AccessError } from "../_shared/customer-access.ts";
import * as React from 'npm:react@18.3.1'
import { renderAsync } from 'npm:@react-email/components@0.0.22'
import { TEMPLATES } from '../_shared/transactional-email-templates/registry.ts'

const SITE_NAME = "James Blond Rentals"
const FROM_EMAIL = "James Blond Rentals <info@jamesblond.co.nz>"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  try { await privilegedAccess(req) } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Access denied' }), { status: error instanceof AccessError ? error.status : 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
  const resendApiKey = Deno.env.get('RESEND_API_KEY')
  if (!resendApiKey) {
    console.error('RESEND_API_KEY not configured')
    return new Response(
      JSON.stringify({ error: 'Email service not configured' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }

  // Parse request body
  let templateName: string
  let recipientEmail: string
  let templateData: Record<string, any> = {}
  try {
    const body = await req.json()
    templateName = body.templateName || body.template_name
    recipientEmail = body.recipientEmail || body.recipient_email
    if (body.templateData && typeof body.templateData === 'object') {
      templateData = body.templateData
    }
  } catch {
    return new Response(
      JSON.stringify({ error: 'Invalid JSON in request body' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }

  if (!templateName) {
    return new Response(
      JSON.stringify({ error: 'templateName is required' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }

  // Look up template
  const template = TEMPLATES[templateName]
  if (!template) {
    console.error('Template not found', { templateName })
    return new Response(
      JSON.stringify({
        error: `Template '${templateName}' not found. Available: ${Object.keys(TEMPLATES).join(', ')}`,
      }),
      { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }

  // Resolve recipient: template-level `to` takes precedence
  const effectiveRecipient = template.to || recipientEmail
  if (!effectiveRecipient) {
    return new Response(
      JSON.stringify({ error: 'recipientEmail is required' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }

  // Resolve a customer number without changing the secure URL supplied by staff.
  if (['rental-agreement-link', 'quote-follow-up', 'quote-reminder', 'quote-final-reminder', 'quote-alternatives'].includes(templateName)) {
    try {
      const db = createClient(Deno.env.get('SUPABASE_URL') || '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '')
      const number = await resolveCustomerBookingNumber(db, templateData.reservationNo || templateData.reservationRef)
      templateData = { ...templateData, reservationNo: number, reservationRef: number }
    } catch {
      return new Response(JSON.stringify({ error: 'The five-digit booking number could not be verified. No email was sent.' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }
  }

  // Render template
  const html = await renderAsync(
    React.createElement(template.component, templateData)
  )

  // Resolve subject
  const resolvedSubject =
    typeof template.subject === 'function'
      ? template.subject(templateData)
      : template.subject

  // Send via Resend
  const resendRes = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${resendApiKey}`,
    },
    body: JSON.stringify({
      from: FROM_EMAIL,
      to: [effectiveRecipient],
      subject: resolvedSubject,
      html,
    }),
  })

  const resendData = await resendRes.json()

  if (!resendRes.ok) {
    console.error('Resend API error:', resendData)
    return new Response(
      JSON.stringify({ error: 'Failed to send email', details: resendData }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }

  console.log('Email sent via Resend', {
    templateName,
    emailId: resendData.id,
  })

  return new Response(
    JSON.stringify({ success: true, emailId: resendData.id }),
    { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
  )
})
