import { z } from 'zod';

export type ConfigField = { key: string; label: string; type: 'text' | 'textarea' | 'number' | 'date' | 'boolean' | 'select' | 'location' | 'category' | 'categoryType' | 'season' | 'band' | 'fee' | 'feeGroup'; required?: boolean; nullable?: boolean; min?: number; max?: number; integer?: boolean; options?: string[]; default?: unknown };
export type ConfigModule = { key: string; label: string; group: 'Pricing' | 'Payments' | 'Reference lists'; source: string; fields: ConfigField[]; codeRequired?: boolean };
const field = (key: string, label: string, type: ConfigField['type'] = 'text', extra: Partial<ConfigField> = {}): ConfigField => ({ key, label, type, ...extra });
const location = field('location_id', 'Location', 'location');
const category = field('category_id', 'Vehicle category', 'category');
const flag = (key: string, label: string) => field(key, label, 'boolean', { default: false });
const optionalFlag = (key: string, label: string) => field(key, label, 'boolean', { default: null, nullable: true });
const amount = (key: string, label: string, required = false) => field(key, label, 'number', { min: 0, max: 1000000, required });
const contactFields: ConfigField[] = [field('contact_person', 'Contact person'),field('address', 'Address'),field('suburb', 'Suburb'),field('city', 'City'),field('state', 'State / province'),field('postcode', 'Postcode'),field('phone', 'Phone'),field('email', 'Email'),field('fax', 'Fax')];
export const systemSetupModules: ConfigModule[] = [
 { key: 'rate_discount', label: 'Rate discounts', group: 'Pricing', source: 'rate-discounts', fields: [field('pickup_location', 'Pickup location', 'text', { required: true, default: 'All' }),field('dropoff_location', 'Dropoff location', 'text', { required: true, default: 'All' }),field('category_name', 'Category', 'text', { required: true }),field('rate', 'Discount rate %', 'number', { required: true, min: 0, max: 100 }),optionalFlag('web_discount', 'Web rate discount'),field('min_days', 'Apply over or at (days)', 'number', { min: 1, max: 36500, integer: true }),field('max_days', 'Apply under or at (days)', 'number', { min: 1, max: 36500, integer: true }),field('booking_from', 'Booking date from', 'date'),field('booking_to', 'Booking date to', 'date'),field('pickup_from', 'Pickup date from', 'date'),field('dropoff_to', 'Dropoff date to', 'date'),field('campaign_code', 'Campaign code'),field('min_hours', 'Minimum hire hours', 'number', { min: 0, max: 876000 }),field('hire_weekdays', 'Hire weekdays', 'select', { options: ['Monday to Thursday'] }),field('discount_basis', 'Discount applies to', 'select', { options: ['Hire rates only'] }),field('source_row', 'Imported row number', 'number', { min: 1, max: 1000000, integer: true }),field('source_year', 'Imported pickup year', 'number', { min: 1900, max: 9999, integer: true })] },
 { key: 'season', label: 'Seasons', group: 'Pricing', source: 'seasons', fields: [location,field('source_location', 'RCM source location'),field('start_date', 'Start date (inclusive)', 'date', { required: true }),field('end_date', 'End date (exclusive)', 'date', { required: true })] },
 { key: 'rate_band', label: 'Rate structure', group: 'Pricing', source: 'rate-structure', fields: [field('from_day', 'From day', 'number', { required: true, min: 1, max: 36500, integer: true }),field('to_day', 'To day (0 = or more)', 'number', { required: true, min: 0, max: 36500, integer: true })] },
 { key: 'rate', label: 'Rental rates', group: 'Pricing', source: 'rates-by-season', fields: [location,field('source_location', 'RCM source location'),field('season_id', 'Season', 'season'),{ ...category, required: true },field('band_id', 'Rate structure', 'band', { required: true }),amount('daily_rate', 'Daily rental rate (GST included)', true),field('currency', 'Currency', 'text', { required: true, default: 'NZD' })] },
 { key: 'extra_fee_group', label: 'Extra fee groups', group: 'Pricing', source: 'extra-fee-groups', fields: [field('order_number', 'Order number', 'number', { min: 0, max: 1000000, integer: true })] },
 { key: 'extra_fee', label: 'Extra fees', group: 'Pricing', source: 'extra-fees', fields: [location,field('type_id', 'Category type', 'categoryType'),category,field('fee_type', 'Type', 'select', { required: true, options: ['Daily','Fixed','Percentage'] }),field('rate', 'Rate / percentage', 'number', { required: true, min: -1000000, max: 1000000 }),amount('max_price', 'Max price'),field('gl_code', 'GL code'),field('fee_group', 'Extra fee group', 'feeGroup'),flag('bond', 'Bond'),flag('cancellation_fee', 'Cancellation fee'),optionalFlag('prepaid_fuel', 'Pre-paid fuel'),flag('mandatory', 'Mandatory'),flag('recovered_expense', 'Recovered expense'),optionalFlag('agency_commission', 'Apply agency commission'),optionalFlag('referral_commission', 'Apply referral commission'),optionalFlag('operator_commission', 'Pay operator commission'),flag('apply_gst', 'Apply sales tax (or GST)'),optionalFlag('apply_state_tax', 'Apply state tax'),optionalFlag('percentage_on_total', 'Percentage fee on total'),optionalFlag('merchant_service_fee', 'Merchant service fee'),flag('item_supplied', 'Item supplied'),optionalFlag('trackable_item', 'Track individual item'),field('trackable_group', 'Trackable item', 'select', { options: ['Baby Seats','Car Transporter Heavy Duty Strops','GPS','Hand Trolley','Ratchet Straps'] }),optionalFlag('allow_edit_name', 'Allow edit fee name'),field('description', 'Description', 'textarea'),field('source_type', 'Imported category type'),field('source_category', 'Imported vehicle category')] },
 { key: 'mileage', label: 'Free kilometres per day', group: 'Pricing', source: 'free-kms-per-day', fields: [location,category,amount('daily_rate', 'Daily option charge', true),flag('unlimited', 'Unlimited kilometres'),field('included_km', 'Included km per day (0 = none or unlimited)', 'number', { required: true, min: 0, max: 1000000, integer: true }),amount('additional_per_km', 'Additional charge per km', true),amount('max_charge', 'Maximum charge'),field('from_day', 'Rental days from', 'number', { required: true, min: 1, max: 36500, integer: true }),field('to_day', 'Rental days to (0 = or more)', 'number', { required: true, min: 0, max: 36500, integer: true }),flag('is_default', 'Default option'),field('online', 'Available online', 'boolean', { default: true }),flag('date_range', 'Apply date eligibility'),field('pickup_from', 'Pickup date from', 'date'),field('dropoff_to', 'Drop-off date to', 'date'),field('booking_from', 'Booking date from', 'date'),field('booking_to', 'Booking date to', 'date')] },
 { key: 'insurance', label: 'Insurance rates', group: 'Pricing', source: 'insurance', fields: [location,field('source_location', 'RCM source location'),field('type_id', 'Category type', 'categoryType'),category,field('fee_type', 'Type', 'select', { required: true, options: ['Daily','Fixed'] }),amount('rate', 'Rate (GST included)', true),amount('max_price', 'Maximum price'),amount('excess_fee', 'Excess fee'),field('age_from', 'Driver age from', 'number', { min: 0, max: 100, integer: true }),field('age_to', 'Driver age to', 'number', { min: 0, max: 100, integer: true }),field('from_day', 'Rental days from', 'number', { min: 1, max: 36500, integer: true }),field('to_day', 'Rental days to (0 = or more)', 'number', { min: 0, max: 36500, integer: true }),flag('is_default', 'Display as default'),flag('apply_gst', 'GST included / applied in RCM'),field('source_category_type', 'RCM source category type'),field('source_category', 'RCM source category'),field('source_age', 'RCM source driver age'),field('source_rental_days', 'RCM source rental days')] },
 { key: 'relocation_fee', label: 'One-way relocation fees', group: 'Pricing', source: 'one-way-fees', fields: [field('pickup_location_id', 'Pickup location', 'location'),field('dropoff_location_id', 'Drop-off location', 'location'),field('source_pickup_location', 'RCM source pickup'),field('source_dropoff_location', 'RCM source drop-off'),category,field('source_category', 'RCM source category'),field('minimum_days', 'Minimum booking days', 'number', { min: 0, max: 36500, integer: true }),amount('rate', 'One-way fee', true),field('free_from_days', 'Free at or over days (0 = never)', 'number', { min: 0, max: 36500, integer: true }),field('online', 'Available online', 'boolean', { default: true }),field('pickup_from', 'Pickup date from', 'date'),field('pickup_to', 'Pickup date to', 'date')] },
 { key: 'tender', label: 'Tender types', group: 'Payments', source: 'tender-type', fields: [flag('bond', 'Bond tender'),flag('on_account', 'On account'),flag('apply_merchant_fee', 'Apply merchant fee'),field('merchant_fee_id', 'Merchant extra fee', 'fee'),flag('online_default', 'Online payment default')] },
 { key: 'card_type', label: 'Payment card types', group: 'Payments', source: 'payment-card-type', fields: [field('digits', 'Card digit length', 'number', { required: true, min: 12, max: 19, integer: true }),field('online', 'Available online', 'boolean', { default: true })] },
 { key: 'country', label: 'Countries', group: 'Reference lists', source: 'country-list', fields: [field('tax_name', 'Sales tax name'),field('tax_rate', 'Sales tax rate %', 'number', { required: true, min: 0, max: 100, default: 0 }),field('documents_culture', 'Documents culture'),field('system_culture', 'System culture'),flag('is_default', 'Default country')] },
 { key: 'state', label: 'States / provinces', group: 'Reference lists', source: 'states-provinces', codeRequired: true, fields: [field('country', 'Country code', 'text', { required: true, default: 'NZ' }),field('tax_name', 'State tax name'),field('tax_rate', 'State tax percentage', 'number', { min: 0, max: 100 })] },
 { key: 'rental_source', label: 'Rental sources', group: 'Reference lists', source: 'rental-source', fields: [] },
 { key: 'referral', label: 'Referrals', group: 'Reference lists', source: 'referrals', codeRequired: true, fields: [location,field('commission', 'Referral commission %', 'number', { min: 0, max: 100 }),...contactFields] },
 { key: 'area', label: 'Areas of use', group: 'Reference lists', source: 'area-of-use', fields: [] },
 { key: 'cancellation_reason', label: 'Cancellation reasons', group: 'Reference lists', source: 'reservation-cancellation-reason', fields: [] },
 { key: 'note_subject', label: 'Note subjects', group: 'Reference lists', source: 'working-with-notes', fields: [] },
 { key: 'quote_status', label: 'Quote statuses', group: 'Reference lists', source: 'quote-statuses', fields: [] },
];
export type SystemSetupKind = typeof systemSetupModules[number]['key'];
export type SetupConfigRecord = { id: string; kind: string; name: string; code: string; rcm_id: number | null; active: boolean; revision: number; data: Record<string, unknown>; notes: string };
export const setupModule = (kind: string) => systemSetupModules.find(m => m.key === kind);
export function configDefaults(kind: string): Record<string, unknown> {
 return Object.fromEntries((setupModule(kind)?.fields || []).map(f => [f.key, f.default !== undefined ? f.default : (f.type === 'boolean' ? false : f.type === 'number' || ['location','category','categoryType','season','band','fee','feeGroup'].includes(f.type) ? null : '')]));
}
export function validateConfig(kind: string, value: { name: string; code: string; rcm_id: number | null; active: boolean; notes: string; data: Record<string, unknown> }) {
 const module = setupModule(kind); if (!module) throw new Error('Unknown setup module');
 z.object({name: z.string().trim().min(1).max(120),code: z.string().trim().max(30),rcm_id: z.number().int().positive().max(2147483647).nullable(),active: z.boolean(),notes: z.string().max(4000)}).parse(value);
 if (module.codeRequired && !value.code.trim()) throw new Error('A code is required');
 const allowed = new Set(module.fields.map(f => f.key));
 for (const key of Object.keys(value.data)) if (!allowed.has(key)) throw new Error('Unsupported setup field: ' + key);
 for (const f of module.fields) {
  const v = value.data[f.key];
  if (v == null || v === '') { if (f.required || (f.type === 'boolean' && !f.nullable)) throw new Error(f.label + ' is required'); continue; }
  if (f.type === 'boolean') { if (typeof v !== 'boolean') throw new Error('Check ' + f.label); }
  else if (f.type === 'number') { let s = z.number().finite().min(f.min ?? 0).max(f.max ?? 1000000); if (f.integer) s = s.int(); if (!s.safeParse(v).success) throw new Error('Check ' + f.label); }
  else if (['location','category','categoryType','season','band','fee'].includes(f.type)) { if (!z.string().uuid().safeParse(v).success) throw new Error('Choose ' + f.label); }
  else if (typeof v !== 'string' || v.length > (f.type === 'textarea' ? 4000 : 500)) throw new Error('Check ' + f.label);
  if (f.type === 'select' && !f.options?.includes(String(v))) throw new Error('Choose ' + f.label);
  if (f.type === 'date' && !validDate(String(v))) throw new Error('Check ' + f.label);
 }
 const d = value.data;
 if (kind === 'rate_discount') {
  if (d.campaign_code === 'earlyweekcommercial50') {
   if (d.rate !== 50) throw new Error('EarlyWeek50 must remain a 50% discount');
   if (d.min_hours !== 4) throw new Error('EarlyWeek50 requires a minimum hire of 4 hours');
   if (d.hire_weekdays !== 'Monday to Thursday') throw new Error('EarlyWeek50 is Monday to Thursday only');
   if (d.discount_basis !== 'Hire rates only') throw new Error('EarlyWeek50 applies to hire rates only');
  }
  if (['pickup_location','dropoff_location','category_name'].some(k=>!String(d[k] || '').trim())) throw new Error('Discount location and category are required');
  if (d.min_days != null && d.max_days != null && Number(d.max_days) < Number(d.min_days)) throw new Error('Maximum days must be at least minimum days');
  for (const [from,to] of [['booking_from','booking_to'],['pickup_from','dropoff_to']]) {
   if (!!d[from] !== !!d[to]) throw new Error('Complete both dates or leave both blank');
   if (d[from] && String(d[to]) < String(d[from])) throw new Error('Date ranges must end on or after their start');
  }
 }
 if (kind === 'country') {
  if (Number(d.tax_rate) > 0 && !String(d.tax_name || '').trim()) throw new Error('Set a sales tax name for a non-zero tax rate');
  if (d.is_default && !value.active) throw new Error('The default country must be active');
 }
 if (['season','rate'].includes(kind) && !d.location_id && !String(d.source_location || '').trim()) throw new Error('Choose a location or preserve its RCM source name');
 if (kind === 'season' && (String(d.end_date) <= String(d.start_date) || value.name.trim().toLowerCase() === 'default')) throw new Error('Use a named season with an end date after its start date');
 if (['rate_band','mileage'].includes(kind) && Number(d.to_day) !== 0 && Number(d.to_day) < Number(d.from_day)) throw new Error('To day must be 0 or at least From day');
 if (kind === 'rate' && d.currency !== 'NZD') throw new Error('Rental rate currency must be NZD');
 if (kind === 'state' && (!/^[A-Z]{2}$/.test(String(d.country)) || (!!d.tax_name !== (d.tax_rate != null)))) throw new Error('Use a two-letter country code and set both tax name and percentage, or neither');
 if (kind === 'referral' && d.email && !z.string().email().safeParse(d.email).success) throw new Error('Check the referral email');
 if (kind === 'extra_fee') {
  if (d.fee_type === 'Percentage' && Math.abs(Number(d.rate)) > 100) throw new Error('Percentage must be between -100 and 100');
  if ((d.trackable_item || d.trackable_group) && !d.item_supplied) throw new Error('Tracked items must be physical items');
  if (d.bond && (d.cancellation_fee || d.recovered_expense)) throw new Error('Keep bonds separate from cancellation fees and recovered expenses');
 }
 if (kind === 'insurance') {
  if (d.age_from != null && d.age_to != null && Number(d.age_to) < Number(d.age_from)) throw new Error('Insurance age range must end after it starts');
  if (d.from_day != null && d.to_day != null && Number(d.to_day) !== 0 && Number(d.to_day) < Number(d.from_day)) throw new Error('Insurance rental-day range must end after it starts');
 }
 if (kind === 'relocation_fee' && ((!!d.pickup_from !== !!d.pickup_to) || (d.pickup_from && d.pickup_to < d.pickup_from))) throw new Error('Complete a valid relocation date range');
 if (kind === 'tender' && (!!d.apply_merchant_fee !== !!d.merchant_fee_id)) throw new Error('Select a merchant extra fee only when applying a merchant fee');
 if (kind === 'mileage') {
  if (d.unlimited === true && d.additional_per_km !== 0) throw new Error('Unlimited kilometres must have zero excess charge');
  if (d.unlimited === true && d.included_km !== 0) throw new Error('Unlimited kilometres must not have a numeric allowance');
  const dates = ['pickup_from','dropoff_to','booking_from','booking_to'];
  if (d.date_range && dates.some(k => !d[k])) throw new Error('Complete both pickup/drop-off and booking date ranges');
  if (!d.date_range && dates.some(k => !!d[k])) throw new Error('Enable date eligibility or clear the date ranges');
  if (d.date_range && (String(d.dropoff_to) < String(d.pickup_from) || String(d.booking_to) < String(d.booking_from))) throw new Error('Date ranges must end on or after their start');
 }
 return value;
}
function validDate(value: string) { if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false; const date = new Date(value + 'T00:00:00Z'); return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value; }
export function rateCoverage(records: SetupConfigRecord[]): string[] {
 const bands = records.filter(r => r.kind === 'rate_band' && r.active).sort((a,b) => Number(a.data.from_day) - Number(b.data.from_day));
 if (!bands.length) return ['No rate structures recorded'];
 let next = 1;
 const problems: string[] = [];
 for (const b of bands) { if (Number(b.data.from_day) !== next) problems.push(`Duration coverage gap before day ${b.data.from_day}`); next = Number(b.data.to_day) === 0 ? Infinity : Number(b.data.to_day) + 1; }
 if (next !== Infinity) problems.push('No open-ended rate structure');
 return problems;
}
