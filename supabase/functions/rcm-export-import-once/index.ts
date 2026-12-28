import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

// Temporary importer for the owner's approved file. No other payload is accepted.
const EXPECTED_SHA256 = '27556ab4f2dddbfb99c0130d73a9aead100c5d833c359579ea3d494357d46e09';
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);
  const secret = Deno.env.get('RCM_IMPORT_TOKEN');
  if (!secret || req.headers.get('x-rcm-import-key') !== secret) return reply({ error: 'Import authorization required' }, 401);
  const bytes = await req.arrayBuffer();
  if (bytes.byteLength > 500000) return reply({ error: 'Import too large' }, 400);
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map((b) => b.toString(16).padStart(2, '0')).join('');
  if (hash !== EXPECTED_SHA256) return reply({ error: 'This is not the approved export' }, 400);
  const payload = JSON.parse(new TextDecoder().decode(bytes));
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  const { data, error } = await db.rpc('booking_import_rcm_20261228', { _payload: payload });
  if (error) return reply({ error: 'Import not applied; compare the saved records again', detail: error.message }, 409);
  return reply(data);
});