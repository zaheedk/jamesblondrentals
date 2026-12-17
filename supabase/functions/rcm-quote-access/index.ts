import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3.23.8';
import { issueQuoteLink, quoteAdmin, quoteHash, verifiedQuote } from '../_shared/rcm-quote-access.ts';
import { publicQuoteSummary } from '../_shared/rcm-quote-policy.ts';
import { REFERENCE, signToken } from '../_shared/rcm-checkout-policy.ts';

const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('request_link'), reference: z.string().regex(/^[A-Za-z0-9_-]{1,120}$/) }).strict(),
  z.object({ action: z.literal('view'), reference: z.string().regex(/^[A-Za-z0-9_-]{1,120}$/), token: z.string().regex(/^[a-f0-9]{64}$/) }).strict(),
]);
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'POST required' }, 405);
  const raw = await req.text();
  if (raw.length > 2000) return json({ error: 'Request too large' }, 413);
  let input: unknown;
  try { input = JSON.parse(raw); } catch { return json({ error: 'Invalid request' }, 400); }
  const parsed = schema.safeParse(input);
  if (!parsed.success) return json({ error: 'Invalid request' }, 400);
  try {
    const admin = quoteAdmin(), body = parsed.data;
    if (body.action === 'view') {
      const results = await verifiedQuote(admin, body.reference, body.token);
      // The emailed link already proved the customer's email, so it may pay this one reservation through RCM.
      const ref = String(results.bookinginfo[0].reservationref || ''), secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
      const checkout = secret && REFERENCE.test(ref) ? { checkout_reference: ref, checkout_token: await signToken(secret, ref) } : {};
      return json({ status: 'OK', results: publicQuoteSummary(results), checkoutAvailable: 'checkout_token' in checkout, ...checkout });
    }
    const generic = { success: true, message: 'If the reference matches a booking with an email address, a secure link will be sent to that address.' };
    // Limit both the reference and caller; never accept a destination email.
    const ip = req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    for (const scope of [`quote-ref:${body.reference}`, `quote-ip:${ip}`]) {
      const limit = await admin.rpc('rcm_quote_allow_request', { _key: await quoteHash(scope) });
      if (limit.error || limit.data !== true) return json(generic);
    }
    // Uniform response even for missing bookings, invalid emails or unavailable RCM.
    try {
      const key = Deno.env.get('RESEND_API_KEY');
      if (!key) return json(generic);
      const link = await issueQuoteLink(admin, body.reference);
      await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: 'James Blond Rentals <info@jamesblond.co.nz>', to: [link.email], subject: 'Your secure James Blond Rentals quote link', text: `Open your quote securely:\n\n${link.url}\n\nThis link expires in seven days. If you did not request it, ignore this email.\n\nJames Blond Rentals\n0800 525 663` }) });
    } catch { /* No booking existence, email or provider details disclosed. */ }
    return json(generic);
  } catch { return json({ error: 'This quote link cannot be opened. Request a new link or call 0800 525 663.' }, 403); }
});