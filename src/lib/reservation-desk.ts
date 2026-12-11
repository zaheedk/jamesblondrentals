import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { z } from 'zod';
import type { Tables } from '@/integrations/supabase/types';
import { rememberBookingWindowSize, resolveBookingWindowSize, saveBookingWindowSize } from './booking-window-size';

export { rememberBookingWindowSize };

export type DeskReservation = Tables<'booking_reservations'>;
export type DeskVehicle = Tables<'vehicles'>;
export type DeskCategory = Tables<'vehicle_categories'>;
export type DeskLocation = Tables<'branches'>;
export const deskStatuses = { quotation: 'Quotation draft', reservation: 'Reservation draft', cancelled: 'Cancelled', on_hire: 'Hired · RCM', returned: 'Returned · RCM' };
export const isReadOnlyReservation = (_r: Partial<DeskReservation> | null) => false;
// Booking forms open in their own browser window, so a save in one window has to
// tell every other open window (sheet, enquiry list) to reload its drafts.
export const DESK_SYNC_KEY = 'booking-desk-changed';
export const notifyDeskChanged = () => { try { localStorage.setItem(DESK_SYNC_KEY, String(Date.now())); } catch { /* storage unavailable */ } };

// Booking forms open in their own browser window, so the form's address has to
// carry the booking it edits (or the preset for a new one) across the round trip.
export type DeskFormQuery = { form: string; kind?: 'reservation' | 'quotation'; vehicle?: string; category?: string; location?: string; pickup?: string; back?: string };
export function deskFormUrl(base: string, q: DeskFormQuery) {
  const p = new URLSearchParams({ view: 'reservations', 'desk-form': q.form });
  if (q.kind) p.set('kind', q.kind);
  if (q.vehicle) p.set('vehicle', q.vehicle);
  if (q.category) p.set('category', q.category);
  if (q.location) p.set('location', q.location);
  if (q.pickup) p.set('pickup', q.pickup);
  if (q.back) p.set('return', q.back);
  return `${base}?${p.toString()}`;
}
export function openDeskFormWindow(base: string, query: DeskFormQuery, userId: string) {
  const size = resolveBookingWindowSize(userId, window.screen.availWidth, window.screen.availHeight);
  try { saveBookingWindowSize(userId, size, window.localStorage); } catch { /* storage unavailable */ }
  window.open(deskFormUrl(base, query), '_blank', `popup=yes,noopener,resizable=yes,scrollbars=yes,width=${size.width},height=${size.height}`);
}
export function deskFormPreset(q: URLSearchParams): Partial<DeskReservation> {
  const preset: Partial<DeskReservation> = { status: q.get('kind') === 'quotation' ? 'quotation' : 'reservation' };
  const vehicle = q.get('vehicle'); if (vehicle) preset.vehicle_id = vehicle;
  const cat = q.get('category'); if (cat) preset.category_id = cat;
  const loc = q.get('location'); if (loc) { preset.pickup_location_id = loc; preset.return_location_id = loc; }
  const pickup = q.get('pickup'); if (pickup) preset.pickup_at = pickup;
  const back = q.get('return'); if (back) preset.return_at = back;
  return preset;
}
export const localTime = (value: string, zone = 'Pacific/Auckland') => formatInTimeZone(value, zone, "yyyy-MM-dd'T'HH:mm");
export function instant(value: string, zone = 'Pacific/Auckland') {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) throw new Error('Enter both date and time');
  const date = fromZonedTime(value, zone);
  if (Number.isNaN(date.getTime()) || localTime(date.toISOString(), zone) !== value) throw new Error('This local time does not exist; choose another time');
  return date.toISOString();
}
export const deskDate = (value: string, zone = 'Pacific/Auckland') => formatInTimeZone(value, zone, 'dd MMM yyyy, HH:mm');

const optionalEmail = z.union([z.literal(''), z.string().email('Enter a valid email')]);
const optionalDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date').nullable();
export const licenceClasses = ['Full Class-1', 'Restricted Class-1', 'Learner Class-1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'International / overseas'];
export const fuelLevels = ['Empty', '1/8', '1/4', '3/8', '1/2', '5/8', '3/4', '7/8', 'Full'];
const optionalSetupId = z.string().uuid().nullable();
export const pricingSelectionSchema = z.object({
  discount_id: optionalSetupId.default(null),
  insurance_id: optionalSetupId.default(null),
  mileage_id: optionalSetupId.default(null),
  extra_fees: z.array(z.object({ id: z.string().uuid(), quantity: z.number().int().min(1).max(99), unit_price: z.number().finite().min(-100000).max(100000).optional() })).max(30).default([]),
  // Automatic fees staff removed from this booking (e.g. an optional security bond).
  skipped_fees: z.array(z.string().uuid()).max(10).optional(),
  agent_collects: z.array(z.enum(['rental', 'insurance', 'after_hours', 'extras'])).max(4).default([]),
}).strict().refine(value => new Set(value.extra_fees.map(fee => fee.id)).size === value.extra_fees.length, 'Selected extra fees must be unique');
export type PricingSelection = z.infer<typeof pricingSelectionSchema>;
export const pricingSelectionDefaults: PricingSelection = { discount_id: null, insurance_id: null, mileage_id: null, extra_fees: [], agent_collects: [] };
export const formDataSchema = z.object({
  customer_company: z.string().max(120), customer_fax: z.string().max(30), customer_local_address: z.string().max(200), customer_occupation: z.string().max(80), customer_mailing_list: z.boolean(),
  payment_type: z.string().max(60), invoicing_method: z.string().max(60), licence_class: z.string().max(40), licence_lifetime: z.boolean(),
  do_not_move: z.boolean(), reverse_booking: z.boolean(), brand: z.string().max(120), departure_flight_number: z.string().max(20), collection_point: z.string().max(200), return_point: z.string().max(200),
  campaign_code: z.string().max(60), agency: z.string().max(120), agent_email: optionalEmail, rental_source: z.string().max(80), transmission: z.string().max(30), travellers: z.number().int().min(1).max(30).nullable(),
  current_location_id: z.string().uuid().nullable(), kms_out: z.number().int().min(0).max(10000000).nullable(), kms_in: z.number().int().min(0).max(10000000).nullable(), fuel_out: z.string().max(30), fuel_in: z.string().max(30),
  pricing_selection: pricingSelectionSchema.default(pricingSelectionDefaults),
});
export type ReservationFormData = z.infer<typeof formDataSchema>;
export const formDataDefaults: ReservationFormData = {
  customer_company: '', customer_fax: '', customer_local_address: '', customer_occupation: '', customer_mailing_list: false,
  payment_type: '', invoicing_method: '', licence_class: '', licence_lifetime: false,
  do_not_move: false, reverse_booking: false, brand: 'James Blond Rentals', departure_flight_number: '', collection_point: '', return_point: '',
  campaign_code: '', agency: '', agent_email: '', rental_source: '', transmission: '', travellers: 1,
  current_location_id: null, kms_out: null, kms_in: null, fuel_out: '', fuel_in: '', pricing_selection: pricingSelectionDefaults,
};
export const additionalDriverSchema = z.object({
  id: z.string().uuid(), last_name: z.string().trim().min(1, 'Enter the additional driver surname').max(80), first_name: z.string().max(80), email: optionalEmail,
  dob: optionalDate, licence_number: z.string().max(40), licence_issued_in: z.string().max(60), licence_expiry: optionalDate, licence_lifetime: z.boolean(), licence_class: z.string().max(40),
  local_address: z.string().max(200), address: z.string().max(200), city: z.string().max(80), state: z.string().max(80), postcode: z.string().max(12), country: z.string().max(60),
  phone: z.string().max(30), mobile: z.string().max(30), fax: z.string().max(30), occupation: z.string().max(80), mailing_list: z.boolean(),
});
export type AdditionalDriver = z.infer<typeof additionalDriverSchema>;
export const emptyAdditionalDriver = (): AdditionalDriver => ({ id: crypto.randomUUID(), last_name: '', first_name: '', email: '', dob: null, licence_number: '', licence_issued_in: '', licence_expiry: null, licence_lifetime: false, licence_class: '', local_address: '', address: '', city: '', state: '', postcode: '', country: 'New Zealand', phone: '', mobile: '', fax: '', occupation: '', mailing_list: false });
export function additionalDriverFromCustomer(draft: AdditionalDriver, customer: {
  last_name: string | null; first_name: string | null; email: string | null; phone: string | null; mobile: string | null;
  dob: string | null; address: string | null; city: string | null; suburb: string | null; state_province: string | null;
  postcode: string | null; country: string | null; license_number: string | null; license_country: string | null; license_expiry: string | null;
}): AdditionalDriver {
  return { ...emptyAdditionalDriver(), id: draft.id,
    last_name: customer.last_name || '', first_name: customer.first_name || '', email: (customer.email || '').trim().toLowerCase(),
    phone: customer.phone || '', mobile: customer.mobile || '', dob: customer.dob || null,
    address: customer.address || '', city: customer.city || customer.suburb || '', state: customer.state_province || '',
    postcode: customer.postcode || '', country: customer.country || 'New Zealand',
    licence_number: customer.license_number || '', licence_issued_in: customer.license_country || '', licence_expiry: customer.license_expiry || null,
  };
}
export function savedFormData(value: unknown): ReservationFormData {
  const parsed = formDataSchema.safeParse({ ...formDataDefaults, ...(value && typeof value === 'object' && !Array.isArray(value) ? value : {}) });
  return parsed.success ? parsed.data : { ...formDataDefaults };
}
export function savedAdditionalDrivers(value: unknown): AdditionalDriver[] {
  const parsed = z.array(additionalDriverSchema).max(8).safeParse(value || []);
  return parsed.success ? parsed.data : [];
}

export const draftSchema = z.object({
  status: z.enum(['reservation', 'quotation', 'cancelled', 'on_hire', 'returned', 'maintenance']),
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
  form_data: formDataSchema.default(formDataDefaults), additional_drivers: z.array(additionalDriverSchema).max(8, 'A booking can have up to eight additional drivers').default([]),
  notes: z.string().max(4000), cancel_reason: z.string().max(500), request_id: z.string().uuid(), revision: z.number().int().positive(),
}).superRefine((v, ctx) => {
  if (Date.parse(v.return_at) <= Date.parse(v.pickup_at)) ctx.addIssue({ code: 'custom', message: 'Return must be after pickup', path: ['return_at'] });
  if (Date.parse(v.return_at) - Date.parse(v.pickup_at) > 366 * 86400000) ctx.addIssue({ code: 'custom', message: 'Draft hire cannot exceed 366 days', path: ['return_at'] });
  if (v.status === 'cancelled' && !v.cancel_reason.trim()) ctx.addIssue({ code: 'custom', message: 'Enter a cancellation reason', path: ['cancel_reason'] });
  if (v.status === 'quotation' && v.vehicle_id) ctx.addIssue({ code: 'custom', message: 'Quotation drafts do not allocate vehicles', path: ['vehicle_id'] });
});

// Allocation is a complete draft save, not a patch. Use the form's whitelist
// so driver fields survive while server-managed metadata stays out of writes.
export function draftAllocationPayload(reservation: DeskReservation, vehicleId: string, categoryId: string) {
  return draftSchema.parse({
    ...reservation,
    // Older bookings saved before the full form store form_data as {}; normalise like the editor does.
    form_data: savedFormData(reservation.form_data),
    additional_drivers: savedAdditionalDrivers(reservation.additional_drivers),
    vehicle_id: vehicleId,
    category_id: categoryId,
    request_id: reservation.request_id || crypto.randomUUID(),
  });
}

// Mouse and pen movement starts a vehicle drag immediately; touch retains the
// press-and-hold gesture so a vertical page scroll is not mistaken for a move.
export function shouldStartSheetDrag(pointerType: string, deltaY: number) {
  return (pointerType === 'mouse' || pointerType === 'pen') && Math.abs(deltaY) >= 4;
}

export function draftConflict(vehicleId: string, start: string, end: string, reservations: DeskReservation[], skipId?: string, turnaroundHours = 0) {
  const padding = turnaroundHours * 3600000;
  return reservations.some(r => r.id !== skipId && ['reservation', 'on_hire', 'maintenance'].includes(r.status) && r.vehicle_id === vehicleId && Date.parse(r.pickup_at) < Date.parse(end) + padding && Date.parse(r.return_at) > Date.parse(start) - padding);
}
export function categoryMatches(vehicle: DeskVehicle, category: DeskCategory) {
  const key = vehicle.category?.trim().toLowerCase();
  return key === category.code.trim().toLowerCase() || key === category.name.trim().toLowerCase();
}
export function draftVehicles(vehicles: DeskVehicle[], reservations: DeskReservation[], category: DeskCategory, pickup: DeskLocation, returnId: string, start: string, end: string, skipId?: string, turnaroundHours = 0) {
  return vehicles.filter(v => {
    if (!v.active || !categoryMatches(v, category) || draftConflict(v.id, start, end, reservations, skipId, turnaroundHours)) return false;
    const holds = reservations.filter(r => ['reservation', 'on_hire', 'maintenance'].includes(r.status) && r.vehicle_id === v.id && r.id !== skipId);
    const prior = holds.filter(r => Date.parse(r.return_at) <= Date.parse(start)).sort((a,b) => Date.parse(b.return_at)-Date.parse(a.return_at))[0];
    const next = holds.filter(r => Date.parse(r.pickup_at) >= Date.parse(end)).sort((a,b) => Date.parse(a.pickup_at)-Date.parse(b.pickup_at))[0];
    return (prior ? prior.return_location_id === pickup.id : v.branch === pickup.code) && (!next || next.pickup_location_id === returnId);
  });
}
// Where a vehicle will be at pickup: the drop-off of its latest earlier booking, else its fleet location.
export function vehicleCurrentLocation(vehicle: DeskVehicle | undefined, reservations: DeskReservation[], locations: DeskLocation[], pickupAt: string | null | undefined, skipId?: string | null) {
  if (!vehicle) return null;
  const before = pickupAt ? Date.parse(pickupAt) : Infinity;
  const prior = reservations.filter(r => r.vehicle_id === vehicle.id && r.id !== skipId && !['quotation', 'cancelled'].includes(r.status) && Date.parse(r.return_at) <= before).sort((a, b) => Date.parse(b.return_at) - Date.parse(a.return_at))[0];
  return prior?.return_location_id || locations.find(l => l.code === vehicle.branch)?.id || null;
}
export const vehicleOdometer = (vehicle: DeskVehicle | undefined) => (vehicle as (DeskVehicle & { details?: { odometer?: number | null } }) | undefined)?.details?.odometer ?? null;

/** Website copies already entered in RCM (same customer) stay hidden behind the RCM booking on the sheet. */
export const hiddenBehindRcm = (r: { form_data?: unknown }) => Boolean((r.form_data as Record<string, unknown> | null | undefined)?.merged_into);
