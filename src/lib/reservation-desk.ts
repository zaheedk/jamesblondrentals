import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { z } from 'zod';
import type { Tables } from '@/integrations/supabase/types';

export type DeskReservation = Tables<'booking_reservations'>;
export type DeskVehicle = Tables<'vehicles'>;
export type DeskCategory = Tables<'vehicle_categories'>;
export type DeskLocation = Tables<'branches'>;
export const deskStatuses = { quotation: 'Quotation draft', reservation: 'Reservation draft', cancelled: 'Cancelled', on_hire: 'Hired · RCM', returned: 'Returned · RCM' };
export const isReadOnlyReservation = (r: Partial<DeskReservation> | null) => r?.status === 'cancelled' || r?.source?.startsWith('rcm-import-') === true;
export const localTime = (value: string, zone = 'Pacific/Auckland') => formatInTimeZone(value, zone, "yyyy-MM-dd'T'HH:mm");
export function instant(value: string, zone = 'Pacific/Auckland') {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) throw new Error('Enter both date and time');
  const date = fromZonedTime(value, zone);
  if (Number.isNaN(date.getTime()) || localTime(date.toISOString(), zone) !== value) throw new Error('This local time does not exist; choose another time');
  return date.toISOString();
}
export const deskDate = (value: string, zone = 'Pacific/Auckland') => formatInTimeZone(value, zone, 'dd MMM yyyy, HH:mm');
export const draftSchema = z.object({
  status: z.enum(['reservation', 'quotation', 'cancelled']),
  pickup_location_id: z.string().uuid('Choose a pickup location'), return_location_id: z.string().uuid('Choose a return location'),
  category_id: z.string().uuid('Choose a vehicle category'), vehicle_id: z.string().uuid().nullable(),
  pickup_at: z.string().datetime(), return_at: z.string().datetime(),
  customer_first_name: z.string().max(80), customer_last_name: z.string().trim().min(1, 'Enter the customer surname').max(80),
  customer_email: z.union([z.literal(''), z.string().email('Enter a valid email')]).transform(s => s.trim().toLowerCase()),
  customer_phone: z.string().max(30), driver_age: z.number().int().min(16).max(100).nullable(),
  agent_name: z.string().max(120), agent_reference: z.string().max(60), flight_number: z.string().max(20),
  customer_id: z.string().uuid().nullable(), customer_mobile: z.string().max(30), customer_dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date of birth').nullable(),
  customer_address: z.string().max(200), customer_city: z.string().max(80), customer_state: z.string().max(80), customer_postcode: z.string().max(12), customer_country: z.string().max(60),
  licence_number: z.string().max(40), licence_issued_in: z.string().max(60), licence_expiry: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid licence expiry').nullable(),
  notes: z.string().max(4000), cancel_reason: z.string().max(500), request_id: z.string().uuid(), revision: z.number().int().positive(),
}).superRefine((v, ctx) => {
  if (Date.parse(v.return_at) <= Date.parse(v.pickup_at)) ctx.addIssue({ code: 'custom', message: 'Return must be after pickup', path: ['return_at'] });
  if (Date.parse(v.return_at) - Date.parse(v.pickup_at) > 366 * 86400000) ctx.addIssue({ code: 'custom', message: 'Draft hire cannot exceed 366 days', path: ['return_at'] });
  if (v.status === 'cancelled' && !v.cancel_reason.trim()) ctx.addIssue({ code: 'custom', message: 'Enter a cancellation reason', path: ['cancel_reason'] });
  if (v.status === 'quotation' && v.vehicle_id) ctx.addIssue({ code: 'custom', message: 'Quotation drafts do not allocate vehicles', path: ['vehicle_id'] });
});

export function draftConflict(vehicleId: string, start: string, end: string, reservations: DeskReservation[], skipId?: string, turnaroundHours = 0) {
  const padding = turnaroundHours * 3600000;
  return reservations.some(r => r.id !== skipId && r.status === 'reservation' && r.vehicle_id === vehicleId && Date.parse(r.pickup_at) < Date.parse(end) + padding && Date.parse(r.return_at) > Date.parse(start) - padding);
}
export function categoryMatches(vehicle: DeskVehicle, category: DeskCategory) {
  const key = vehicle.category?.trim().toLowerCase();
  return key === category.code.trim().toLowerCase() || key === category.name.trim().toLowerCase();
}
export function draftVehicles(vehicles: DeskVehicle[], reservations: DeskReservation[], category: DeskCategory, pickup: DeskLocation, returnId: string, start: string, end: string, skipId?: string, turnaroundHours = 0) {
  return vehicles.filter(v => {
    if (!v.active || !categoryMatches(v, category) || draftConflict(v.id, start, end, reservations, skipId, turnaroundHours)) return false;
    const holds = reservations.filter(r => r.status === 'reservation' && r.vehicle_id === v.id && r.id !== skipId);
    const prior = holds.filter(r => Date.parse(r.return_at) <= Date.parse(start)).sort((a,b) => Date.parse(b.return_at)-Date.parse(a.return_at))[0];
    const next = holds.filter(r => Date.parse(r.pickup_at) >= Date.parse(end)).sort((a,b) => Date.parse(a.pickup_at)-Date.parse(b.pickup_at))[0];
    return (prior ? prior.return_location_id === pickup.id : v.branch === pickup.code) && (!next || next.pickup_location_id === returnId);
  });
}