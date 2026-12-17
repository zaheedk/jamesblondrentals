import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { shouldTryAgentFallback } from './agent-fallback.ts';
import { accessForMethod, ownsBooking, parseProxyBody } from './access-policy.ts';
import { officeRole } from '../_shared/customer-access-policy.ts';
import { applyJbRates } from '../_shared/jb-hire-rate.ts';

const RCM_API_BASE = 'https://apis.rentalcarmanager.com/booking/v3.2';
const RCM_AGENT_API_BASE = 'https://apis.rentalcarmanager.com/agent/booking/v3.2/';
const STEP1_FRESH_MS = 5 * 60 * 1000;
const STEP1_STALE_MS = 60 * 60 * 1000;
let step1Cache: { at: number; result: unknown } | null = null;
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
});
const fail = (error: string, status: number) => json({ status: 'ERR', error }, status);

async function hmacHex(secret: string, body: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(body));
  return Array.from(new Uint8Array(signature)).map(byte => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return fail('POST required', 405);
  try {
    const raw = await req.text();
    if (raw.length > 32768) return fail('Request too large', 413);
    let input: unknown;
    try { input = JSON.parse(raw); } catch { return fail('Invalid JSON', 400); }
    let body = parseProxyBody(input);
    if (!body) return fail('Invalid request; browser credentials are not accepted', 400);
    const method = String(body.method);
    const access = accessForMethod(method);
    if (access === 'denied') return fail('Operation not permitted', 403);
    // Public RCM operations accept scalar parameters only, never embedded commands.
    if (Object.values(body).some(value => value !== null && !['string', 'number', 'boolean'].includes(typeof value))) return fail('Invalid parameters', 400);
    if (method === 'step1' || method === 'officetimes') body = { method };

    let verifiedEmail: string | null = null;
    let isOffice = false;
    if (access === 'customer') {
      const authorization = req.headers.get('Authorization');
      if (!authorization?.startsWith('Bearer ')) return fail('Please sign in to view your booking', 401);
      const url = Deno.env.get('SUPABASE_URL');
      const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
      if (!url || !serviceKey) return fail('Service not configured', 503);
      const admin = createClient(url, serviceKey);
      const { data, error } = await admin.auth.getUser(authorization.slice(7));
      const user = data.user;
      if (error || !user) return fail('Please sign in to view your booking', 401);
      const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY') || '', {
        auth: { persistSession: false }, global: { headers: { Authorization: authorization } },
      });
      const { data: roles, error: roleError } = await caller.from('user_roles').select('role').eq('user_id', user.id);
      if (roleError) return fail('Could not verify permissions', 503);
      isOffice = officeRole((roles ?? []).map(role => role.role));
      verifiedEmail = user.email_confirmed_at && user.email ? user.email.trim().toLowerCase() : null;
      if (method === 'findbooking') {
        if (!verifiedEmail) return fail('Verified email required', 403);
        // Never allow a signed-in user to search another email or add RCM filters.
        body = { method, email: verifiedEmail };
      } else {
        const ref = typeof body.reservationref === 'string' ? body.reservationref.trim() : '';
        const number = typeof body.reservationno === 'string' || typeof body.reservationno === 'number' ? String(body.reservationno).trim() : '';
        if ((!ref && !number) || ref.length > 100 || number.length > 30 || (ref && number)) return fail('Invalid booking reference', 400);
        if (!isOffice) {
          const columns = 'user_id,customer_email,reservation_reference';
          let query = admin.from('bookings').select(columns);
          query = ref ? query.eq('reservation_reference', ref) : query.eq('booking_reference', number);
          const { data: bookings, error: lookupError } = await query.limit(50);
          if (lookupError || !bookings?.some(booking => ownsBooking(booking, { id: user.id, email: user.email, emailConfirmed: Boolean(user.email_confirmed_at) }))) return fail('Booking access denied', 403);
          // A live email check below also prevents a forged local booking granting access.
          if (!verifiedEmail) return fail('Verified email required', 403);
        }
        // Use genuine saved RCM references, not CSV importer placeholders
        // that store the booking number in both reference columns.
        let savedRef = '';
        if (isOffice && number) {
          const { data: saved, error: savedError } = await admin.from('bookings')
            .select('reservation_reference').eq('booking_reference', number).limit(2);
          if (savedError) return fail('Could not resolve booking reference. Please try again.', 503);
          if (saved?.length === 1) {
            const candidate = saved[0].reservation_reference?.trim() || '';
            if (candidate !== number) savedRef = candidate;
          }
        }
        const lastName = typeof body.lastname === 'string' ? body.lastname.trim() : '';
        if (lastName.length > 100) return fail('Last name is too long', 400);
        body = ref || savedRef ? { method, reservationref: ref || savedRef }
          : { method, reservationno: number, ...(lastName ? { lastname: lastName } : {}) };
      }
    }

    const apiKey = Deno.env.get('RCM_API_KEY');
    const apiSecret = Deno.env.get('RCM_API_SECRET');
    if (!apiKey || !apiSecret) return fail('Booking service not configured', 503);
    const requestBody = JSON.stringify(body);
    // Branch setup is public and rarely changes; a short cache keeps page loads off RCM's rate limit.
    const cacheable = method === 'step1';
    if (cacheable && step1Cache && Date.now() - step1Cache.at < STEP1_FRESH_MS) return json(step1Cache.result);
    const call = async (base: string, key: string, secret: string) => fetch(`${base}?apikey=${encodeURIComponent(key.trim())}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', signature: await hmacHex(secret.trim(), requestBody) },
      body: requestBody, signal: AbortSignal.timeout(25000),
    });
    let response = await call(`${RCM_API_BASE}/${encodeURIComponent(apiKey.trim())}`, apiKey, apiSecret);
    let text = await response.text();
    if (shouldTryAgentFallback(method, response.status, response.headers.get('content-type') || '', text)) {
      const agentKey = Deno.env.get('RCM_AGENT_API_KEY') || apiKey;
      const agentSecret = Deno.env.get('RCM_AGENT_SHARED_SECRET') || apiSecret;
      try {
        const fallback = await call(RCM_AGENT_API_BASE, agentKey, agentSecret);
        const fallbackText = await fallback.text();
        if (fallback.ok) { response = fallback; text = fallbackText; }
      } catch { /* Return the original safe service error. */ }
    }
    const stale = cacheable && step1Cache && Date.now() - step1Cache.at < STEP1_STALE_MS ? step1Cache.result : null;
    if (!response.ok) return stale ? json(stale) : fail('Booking service temporarily unavailable', response.status === 429 ? 429 : 502);
    let result: any;
    try { result = JSON.parse(text); } catch { return stale ? json(stale) : fail('Invalid booking service response', 502); }
    if (cacheable && result?.status === 'OK') step1Cache = { at: Date.now(), result };
    // Owner rule (18 Dec 2026): search and vehicle prices show our hire rate; everything else is RCM's reply untouched.
    if ((method === 'step2' || method === 'step3') && result?.status === 'OK' && result.results && typeof result.results === 'object') {
      try {
        const url = Deno.env.get('SUPABASE_URL'), serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
        if (url && serviceKey) result = { ...result, results: (await applyJbRates(createClient(url, serviceKey, { auth: { persistSession: false } }), result.results, body.pickupdate)).results };
      } catch (e) { console.error('rcm-proxy rate overlay failed', e instanceof Error ? e.message.slice(0, 120) : 'error'); }
    }
    if (method === 'bookinginfo' && !isOffice && result.status === 'OK') {
      const customers = result.results?.customerinfo;
      if (!Array.isArray(customers) || customers.length !== 1 || typeof customers[0]?.email !== 'string' || customers[0].email.trim().toLowerCase() !== verifiedEmail) return fail('Booking access denied', 403);
    }
    return json(result);
  } catch {
    // Never log request payloads, signed URLs, credentials or upstream errors.
    return fail('Booking service request failed', 502);
  }
});
