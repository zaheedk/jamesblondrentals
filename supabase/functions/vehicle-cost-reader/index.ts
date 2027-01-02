import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { GatewayError } from 'npm:@lovable.dev/ai-gateway@0.4.1';
import { extractInvoice } from '../_shared/vehicle-invoices/reader.ts';
import { fileExtension, invoiceReading, readableLimit, readableTypes } from './reading.ts';

const Body = z.object({
  name: z.string().min(1).max(255),
  content: z.string().min(1).max(Math.ceil(readableLimit / 3) * 4 + 4).regex(/^[A-Za-z0-9+/]+={0,2}$/, 'Invalid file content'),
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const nzToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Pacific/Auckland' }).format(new Date());

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  try {
    const auth = req.headers.get('Authorization');
    if (!auth?.startsWith('Bearer ')) return json({ error: 'Sign in to the booking system' }, 401);
    const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
    const { data: { user }, error } = await client.auth.getUser();
    if (error || !user) return json({ error: 'Sign in to the booking system' }, 401);
    const staff = await client.rpc('booking_staff_active', { _user: user.id });
    if (staff.error || staff.data !== true) return json({ error: 'Only booking system staff can read invoices' }, 403);
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: 'Invalid request', fields: parsed.error.flatten().fieldErrors }, 400);
    const { name, content } = parsed.data;
    const mime = readableTypes[fileExtension(name)];
    if (!mime) return json({ error: 'Only PDFs and photos can be read automatically. Enter the details yourself.' }, 400);
    const start = atob(content.slice(0, 16));
    const looksRight = mime === 'application/pdf' ? start.startsWith('%PDF') : mime === 'image/jpeg' ? start.startsWith('\xff\xd8') : mime === 'image/png' ? start.startsWith('\x89PNG') : start.startsWith('RIFF');
    if (!looksRight) return json({ error: 'That file is not a readable PDF or photo. Enter the details yourself.' }, 400);
    const raw = await extractInvoice(mime, content);
    return json({ reading: invoiceReading(raw, nzToday()), isInvoice: raw.is_invoice !== false });
  } catch (e) {
    if (e instanceof GatewayError) {
      console.error('Invoice reading failed', JSON.stringify({ code: e.code, status: e.httpStatus, outcome: e.outcome, ids: e.ids, remote: e.remote }));
      const message = e.code === 'payment_required' ? 'Invoice reading is paused because the workspace has run out of AI credit. Enter the details yourself.'
        : e.code === 'rate_limited' ? 'Invoice reading is busy. Enter the details yourself or try again shortly.'
        : 'The invoice could not be read. Enter the details yourself.';
      return json({ error: message }, e.httpStatus && e.httpStatus >= 400 && e.httpStatus < 500 ? e.httpStatus : 502);
    }
    console.error('Invoice reading failed', e instanceof Error ? e.message : String(e));
    return json({ error: 'The invoice could not be read. Enter the details yourself.' }, 500);
  }
});
