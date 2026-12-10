import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { contactChallenge } from '../_shared/contact-captcha.ts';
import { publicEnquiry } from '../_shared/public-enquiry-policy.ts';
import { AccessError } from '../_shared/customer-access.ts';

Deno.serve(async req => {
  const headers = { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers });
  try {
    const text = await req.text();
    if (text.length > 20000) throw new AccessError('Enquiry too large', 400);
    const raw = JSON.parse(text);
    if (!publicEnquiry(raw)) throw new AccessError('Check your enquiry details before verifying.', 400);
    return new Response(JSON.stringify(await contactChallenge(raw)), { headers });
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof AccessError ? error.message : 'Check your enquiry details before verifying.' }),
      { status: error instanceof AccessError ? error.status : 400, headers });
  }
});