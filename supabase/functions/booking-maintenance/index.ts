import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3.23.8';
import { customerAccess, AccessError } from '../_shared/customer-access.ts';
import { staffBookingCheck } from '../_shared/booking-staff-access.ts';
import { maintenanceFields } from '../_shared/booking-maintenance-policy.ts';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('save'), id: z.string().uuid(), revision: z.number().int().positive(), details: z.record(z.unknown()).refine(d => Object.keys(d).every(k => maintenanceFields.some(f => f === k)), 'Unsupported booking details') }).strict(),
  z.object({ action: z.literal('sign'), id: z.string().uuid(), revision: z.number().int().positive(), snapshot: z.record(z.unknown()), hirer: z.string().startsWith('data:image/png;base64,').max(2000000), additional: z.string().startsWith('data:image/png;base64,').max(2000000).nullable() }).strict(),
]);
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const access = await customerAccess(req);
    const text = await req.text();
    if (text.length > 4500000) return json({ error: 'Request is too large' }, 413);
    const parsed = Body.safeParse(JSON.parse(text));
    if (!parsed.success) return json({ error: 'Check the booking details' }, 400);
    const b = parsed.data;
    await staffBookingCheck(access.admin, access.user.id, b.id, b.action === 'save' ? 'edit_bookings' : 'documents');
    const result = b.action === 'save'
      ? await access.admin.rpc('booking_maintenance_save', { _id: b.id, _revision: b.revision, _data: b.details, _staff: access.user.id })
      : await access.admin.rpc('booking_agreement_save', { _id: b.id, _revision: b.revision, _snapshot: b.snapshot, _hirer: b.hirer, _additional: b.additional, _staff: access.user.id });
    if (result.error) return json({ error: result.error.message }, 409);
    return json(b.action === 'save' ? { revision: result.data } : { signed_at: result.data });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Booking maintenance unavailable' }, error instanceof AccessError ? error.status : 400);
  }
});