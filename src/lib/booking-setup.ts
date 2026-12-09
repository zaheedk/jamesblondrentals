import { z } from 'zod';
export type SetupKind = 'location' | 'category' | 'type';
export type SetupField = { key: string; label: string; type?: 'number' | 'email' | 'time' | 'textarea' | 'boolean' | 'location' | 'categoryType' | 'select'; options?: { value: string; label: string }[]; max?: number };
export type SetupSection = { id: string; label: string; fields: SetupField[] };
export const locationDefaults = {
 address: '', city: '', region: '', postcode: '', country: 'NZ', email: '', phone: '', free_phone: '', mobile: '', company_name: '', reservation_prefix: '', business_registration: '', licence_number: '', airport_code: '', map_url: '', payment_details: '', timezone: 'Pacific/Auckland', currency: 'NZD', currency_symbol: '$', master_location_id: null, availability_location_id: null,
 allow_pickup: true, allow_dropoff: true, flight_required: false, minimum_age: null, notice_hours: 0, quote_valid_days: 0, same_day_cutoff: null, turnaround_hours: null, after_hours_pickup: false, unattended_return: false, after_hours_fee: null, unattended_return_fee: null, weekly_hours: [], date_exceptions: [], notes: '',
};
export const categoryDefaults = { type_id: null, renting: true, friendly_description: '', sort_order: '', minimum_age: null, adults: null, children: null, large_cases: null, small_cases: null, image_reference: '', emission_rate: null };
export const typeDefaults = { rate_basis: '24_hour', sort_order: '', plate_type: '', toll_vehicle_description: '' };
export const locationSections: SetupSection[] = [
 { id: 'details', label: 'Details', fields: [{key:'address',label:'Street address',max:500},{key:'city',label:'City'},{key:'region',label:'Suburb / region'},{key:'postcode',label:'Postcode'},{key:'country',label:'Country code'},{key:'email',label:'Location email',type:'email',max:254},{key:'phone',label:'Phone'},{key:'free_phone',label:'Freephone'},{key:'mobile',label:'Mobile'},{key:'airport_code',label:'Airport code'},{key:'map_url',label:'Map URL (https)',max:1000},{key:'timezone',label:'Time zone'},{key:'currency',label:'Currency code'},{key:'currency_symbol',label:'Currency symbol'}] },
 { id: 'rules', label: 'Booking rules', fields: [{key:'allow_pickup',label:'Allow pickups',type:'boolean'},{key:'allow_dropoff',label:'Allow returns',type:'boolean'},{key:'flight_required',label:'Flight number required',type:'boolean'},{key:'after_hours_pickup',label:'Allow after-hours pickups and returns',type:'boolean'},{key:'unattended_return',label:'Allow unattended airport returns',type:'boolean'},{key:'minimum_age',label:'Minimum driver age',type:'number'},{key:'notice_hours',label:'Booking notice (hours)',type:'number'},{key:'quote_valid_days',label:'Quote validity (days; 0 = no expiry)',type:'number'},{key:'same_day_cutoff',label:'Same-day booking cutoff',type:'time'},{key:'turnaround_hours',label:'Default turnaround (hours)',type:'number'},{key:'after_hours_fee',label:'After-hours fee (each pickup or return)',type:'number'},{key:'unattended_return_fee',label:'Unattended return fee',type:'number'},{key:'master_location_id',label:'Master location',type:'location'},{key:'availability_location_id',label:'Shared availability location',type:'location'}] },
 { id: 'hours', label: 'Hours & closures', fields: [] },
 { id: 'documents', label: 'Documents', fields: [{key:'company_name',label:'Company name override'},{key:'reservation_prefix',label:'Reservation prefix (3 characters)',max:3},{key:'business_registration',label:'Business registration number'},{key:'licence_number',label:'Operator licence number'},{key:'payment_details',label:'Invoice payment details',type:'textarea',max:2000},{key:'notes',label:'Internal notes',type:'textarea',max:4000}] },
];
export const categorySections: SetupSection[] = [
 {id:'details',label:'Category',fields:[{key:'type_id',label:'Category type *',type:'categoryType'},{key:'renting',label:'Available for rent',type:'boolean'},{key:'sort_order',label:'Display order',max:20},{key:'minimum_age',label:'Minimum driver age',type:'number'},{key:'friendly_description',label:'Customer description',type:'textarea',max:4000},{key:'image_reference',label:'Fleet image reference',max:500}]},
 {id:'capacity',label:'Capacity & emissions',fields:[{key:'adults',label:'Adults / seats',type:'number'},{key:'children',label:'Children',type:'number'},{key:'large_cases',label:'Large luggage cases',type:'number'},{key:'small_cases',label:'Small luggage cases',type:'number'},{key:'emission_rate',label:'Emission rate (g CO₂/km)',type:'number'}]},
];
export const typeSections: SetupSection[] = [{id:'details',label:'Category type',fields:[{key:'rate_basis',label:'Rate basis',type:'select',options:[{value:'24_hour',label:'24-hour periods'},{value:'calendar_day',label:'Calendar days (RCM 12-hour)'},{value:'per_night',label:'Per night (policy review required)'}]},{key:'sort_order',label:'Display order',max:20},{key:'plate_type',label:'Tolling plate type'},{key:'toll_vehicle_description',label:'Tolling vehicle description',max:120}]}];
const optionalAge = z.number().int().min(16).max(100).nullable();
const nonnegative = z.number().finite().min(0).nullable();
export const hourSchema = z.object({ day:z.number().int().min(0).max(6), closed:z.boolean(), open:z.string(), close:z.string(), turnaround_staff:z.boolean(), am_from:z.string().optional(), am_until:z.string().optional(), pm_from:z.string().optional(), pm_until:z.string().optional() }).refine(h => h.closed || (/^\d{2}:\d{2}$/.test(h.open) && /^\d{2}:\d{2}$/.test(h.close) && h.open < h.close), 'Opening time must be before closing time');
export const exceptionSchema = z.object({start:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),end:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),closed:z.boolean(),open:z.string(),close:z.string(),note:z.string().max(500)}).refine(h => h.end >= h.start && (h.closed || (h.open < h.close && /^\d{2}:\d{2}$/.test(h.open) && /^\d{2}:\d{2}$/.test(h.close))), 'Check exception dates and opening times');
export type WeeklyHour = z.infer<typeof hourSchema>;
export type DateException = z.infer<typeof exceptionSchema>;
export function validateSetup(kind: SetupKind, settings: Record<string, unknown>) {
 const common = { minimum_age: optionalAge };
 if (kind === 'location') {
  z.object({ ...common, email:z.union([z.literal(''),z.string().email().max(254)]), currency:z.string().regex(/^[A-Z]{3}$/), timezone:z.string().min(1), map_url:z.union([z.literal(''),z.string().url().startsWith('https://')]),notice_hours:z.number().int().min(0),quote_valid_days:z.number().int().min(0),turnaround_hours:nonnegative,after_hours_fee:nonnegative,unattended_return_fee:nonnegative,weekly_hours:z.array(hourSchema).max(7),date_exceptions:z.array(exceptionSchema).max(200) }).parse(settings);
  const hours = settings.weekly_hours as WeeklyHour[];
  if (new Set(hours.map(h=>h.day)).size !== hours.length) throw new Error('Each weekday can only be configured once');
  if (settings.unattended_return && !settings.airport_code) throw new Error('Unattended after-hours returns are only available at airport locations');
  try { new Intl.DateTimeFormat('en-NZ',{ timeZone:String(settings.timezone) }); } catch { throw new Error('Choose a valid time zone'); }
 } else if (kind === 'category') z.object({ ...common,type_id:z.string().uuid('Choose a category type'),adults:nonnegative,children:nonnegative,large_cases:nonnegative,small_cases:nonnegative,emission_rate:nonnegative }).parse(settings);
 else z.object({rate_basis:z.enum(['24_hour','calendar_day','per_night'])}).parse(settings);
 return settings;
}
