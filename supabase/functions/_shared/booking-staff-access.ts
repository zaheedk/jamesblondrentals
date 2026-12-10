import type { createClient } from 'npm:@supabase/supabase-js@2';
import { AccessError } from './customer-access.ts';
type Db = ReturnType<typeof createClient>;
export async function staffBookingCheck(admin: Db, user: string, reservation: string, permission: string) {
 const { data, error } = await admin.rpc('booking_staff_booking', { _user: user, _booking: reservation, _permission: permission });
 if (error || data !== true) throw new AccessError('Booking or action is outside your staff access', 403);
}
export async function staffPermissionCheck(admin: Db, user: string, permission: string) {
 const { data, error } = await admin.rpc('booking_staff_permission', { _user: user, _key: permission });
 if (error || data !== true) throw new AccessError('This action is outside your staff access', 403);
}
