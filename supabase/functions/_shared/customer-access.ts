import { createClient } from 'npm:@supabase/supabase-js@2';
import { bookingOwner, officeRole } from './customer-access-policy.ts';

export class AccessError extends Error {
  constructor(message: string, public status: number) { super(message); }
}
export async function customerAccess(req: Request) {
  const header = req.headers.get('Authorization');
  if (!header?.startsWith('Bearer ')) throw new AccessError('Please sign in', 401);
  const url = Deno.env.get('SUPABASE_URL'), anon = Deno.env.get('SUPABASE_ANON_KEY'), key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anon || !key) throw new AccessError('Access service unavailable', 503);
  const caller = createClient(url, anon, { auth: { persistSession: false }, global: { headers: { Authorization: header } } });
  const { data, error } = await caller.auth.getUser(header.slice(7));
  if (error || !data.user) throw new AccessError('Please sign in', 401);
  const admin = createClient(url, key, { auth: { persistSession: false } });
  const roles = await admin.from('user_roles').select('role').eq('user_id', data.user.id);
  if (roles.error) throw new AccessError('Could not verify permissions', 503);
  return { admin, caller, user: data.user, staff: officeRole((roles.data ?? []).map(r => r.role)) };
}
export async function authorisedBooking(access: Awaited<ReturnType<typeof customerAccess>>, reference: string) {
  if (!/^[A-Za-z0-9_-]{1,120}$/.test(reference)) throw new AccessError('Invalid booking reference', 400);
  const { data, error } = await access.admin.from('bookings').select('*')
    .or(`booking_reference.eq.${reference},reservation_reference.eq.${reference}`).limit(2);
  if (error) throw new AccessError('Booking lookup unavailable', 503);
  if (!data?.length) throw new AccessError('Booking needs staff review', 404);
  if (data.length !== 1) throw new AccessError('Booking needs staff review', 403);
  const booking = data[0];
  if (!access.staff && !bookingOwner(booking, { id: access.user.id, email: access.user.email, emailConfirmed: Boolean(access.user.email_confirmed_at) })) {
    throw new AccessError('Booking access denied', 403);
  }
  return booking;
}