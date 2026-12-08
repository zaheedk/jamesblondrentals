import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { privilegedAccess } from '../_shared/privileged-access.ts';
import { AccessError } from '../_shared/customer-access.ts';

const GATEWAY_URL = 'https://connector-gateway.lovable.dev/google_maps';
const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('suggest'), input: z.string().trim().min(3).max(120), session: z.string().uuid() }),
  z.object({ action: z.literal('details'), placeId: z.string().regex(/^[A-Za-z0-9_-]{10,300}$/), session: z.string().uuid() }),
]);
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    await privilegedAccess(req);
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: 'Invalid request', fields: parsed.error.flatten().fieldErrors }, 400);
    const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY'); const GOOGLE_MAPS_API_KEY = Deno.env.get('GOOGLE_MAPS_API_KEY_1');
    if (!LOVABLE_API_KEY || !GOOGLE_MAPS_API_KEY) return json({ error: 'Address lookup is not configured' }, 503);
    const headers = { Authorization: `Bearer ${LOVABLE_API_KEY}`, 'X-Connection-Api-Key': GOOGLE_MAPS_API_KEY, 'Content-Type': 'application/json' };
    const b = parsed.data;
    const res = b.action === 'suggest'
      ? await fetch(`${GATEWAY_URL}/places/v1/places:autocomplete`, { method: 'POST', headers: { ...headers, 'X-Goog-FieldMask': 'suggestions.placePrediction.placeId,suggestions.placePrediction.text.text' }, body: JSON.stringify({ input: b.input, sessionToken: b.session, includedRegionCodes: ['nz', 'au'], locationBias: { circle: { center: { latitude: -40.9, longitude: 174.9 }, radius: 50000 } } }) })
      : await fetch(`${GATEWAY_URL}/places/v1/places/${b.placeId}?sessionToken=${b.session}`, { headers: { ...headers, 'X-Goog-FieldMask': 'formattedAddress,addressComponents' } });
    if (!res.ok) { const t = await res.text(); console.error(`Maps ${res.status}: ${t}`); return json({ error: 'Address lookup failed', status: res.status }, 502); }
    const data = await res.json();
    if (b.action === 'suggest') return json({ suggestions: (data.suggestions || []).map((s: any) => s.placePrediction).filter(Boolean).slice(0, 6).map((p: any) => ({ placeId: p.placeId, text: p.text?.text || '' })) });
    const parts: any[] = data.addressComponents || []; const get = (t: string) => parts.find(c => c.types?.includes(t))?.longText || '';
    return json({ address: [get('subpremise') && get('subpremise') + '/', get('street_number'), get('route')].filter(Boolean).join(' ').replace('/ ', '/') || (data.formattedAddress || '').split(',')[0], suburb: get('sublocality_level_1') || get('sublocality'), city: get('locality') || get('postal_town'), state: get('administrative_area_level_1'), postcode: get('postal_code'), country: get('country') });
  } catch (e) {
    if (e instanceof AccessError) return json({ error: e.message }, (e as any).status || 401);
    console.error(e); return json({ error: 'Address lookup failed' }, 500);
  }
});
