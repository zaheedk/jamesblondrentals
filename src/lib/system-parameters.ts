import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export type ParamValue = boolean | number | string;
export type SystemParam = { key: string; label: string; default: ParamValue; help?: string; options?: string[]; max?: number; active?: true };
export type ParamGroup = { title: string; params: SystemParam[] };

const b = (key: string, label: string, def: boolean, help?: string, active?: true): SystemParam => ({ key, label, default: def, help, active });
const n = (key: string, label: string, def: number, max: number, help?: string): SystemParam => ({ key, label, default: def, max, help });
const s = (key: string, label: string, def: string, options?: string[], help?: string, active?: true): SystemParam => ({ key, label, default: def, options, help, active });

/** Mirrors RCM's System Parameters; defaults are the values from the owner's RCM screens. `active` marks settings the system already follows. */
export const SYSTEM_PARAM_GROUPS: ParamGroup[] = [
  { title: 'Document and Email Parameters', params: [
    b('invoice_payment_link', 'If Yes, a link will be displayed on invoices to pay using a payment gateway', false),
    b('third_party_gateway', 'Third-party payment gateway (DPS | EWAY | STRIPE)', false),
    b('agreement_pdf_attached', 'When emailing a Rental Agreement, a PDF version is attached', false),
    b('location_address_documents', 'Use Location address for Documents', true),
    b('full_address_confirmations', 'Show the full address for pickup/dropoff locations on email confirmations.', true, 'Showing the full address can help devices automatically link to the correct address for your locations.'),
    b('agent_api_brand_by_category', 'Save Brand by Category automatically in Agent API', true, 'If this is set to Yes, please make sure all categories have a Brand assigned to them in the Brand Categories screen.'),
    b('remittance_advice', 'Print Remittance Advice on Account Invoice', true),
    b('always_tax_invoice', 'Always print Invoice as Tax Invoice', false),
    s('invoice_date', 'Preferred Invoice Date (Today, Pickup, Dropoff)', 'Dropoff Date', ['Today', 'Pickup Date', 'Dropoff Date'], undefined, true),
    b('high_priority_notes_invoice', 'Print high priority notes on invoices', false),
    b('wholesale_payments_invoice', 'Show payments on invoices for wholesale agents', false),
    b('notes_on_invoice', 'Print booking notes on Quotation and Invoice', false, undefined, true),
    b('times_on_confirmation', 'Display Pickup and Dropoff Time on Quotes and Email Confirmations', true, undefined, true),
    b('vehicle_image_confirmation', 'Include vehicle image in Email Confirmation', false),
    b('fee_descriptions_confirmation', 'Include Extra Fee Descriptions in Confirmations', false),
    b('location_email_confirmation', 'Use Location email address for Confirmation', false),
    b('vehicle_details_confirmation', 'Include vehicle details and colour on confirmation by default', false),
    b('notes_on_confirmation', 'Print booking notes on confirmation', false, undefined, true),
    b('operator_name_confirmation', 'Operators Name in Email Confirmation', true),
    b('cancel_reason_decline', 'Display Cancellation reason on decline emails', false),
    b('infringements_letter', 'Include all Infringement records to Customer Letter', false),
    b('infringements_statutory', 'Include all Infringement records to STATUTORY DECLARATIONS', true),
  ] },
  { title: 'Rate Parameters', params: [
    n('grace_minutes', 'Grace period (Maximum 300 min)', 60, 300),
    b('seasonal_total_days', 'Calculate Seasonal Rates using total rental days', true),
    b('average_rate', 'Using average rate', false, 'If this is set to Yes and multiple seasonal rates are in use the system will calculate an average daily rate for a booking that crosses multiple seasons.'),
    s('utilisation_method', 'Rate Utilisation calculation method', 'Average Utilisation', ['Average Utilisation', 'Utilisation at Pick Up', 'Utilisation by Vehicles Available'], 'Utilisation percentage for Rates (if used) is based on: Utilisation Averaged Across Booking Period (default), Utilisation at time of Pick Up (by day or hour), or Utilisation by Vehicles Available (AE Only)'),
    b('extend_hire_rate', 'Use extend hire Rate', false, 'Apply to hired bookings only when extend the hire. If this is set to Yes other Rate Parameters will be ignored.'),
    b('extended_total_days', 'Calculate Extended Rate Structure using total rental days', false),
    b('weekend_rate', 'Use Weekend Rate', true),
    b('hold_prices', 'Hold Prices unless Season or Category Changes', true),
    b('hold_quoted_rates', 'Hold Quoted and Unallocated Rates at time of release', false, 'When set to Yes, the rates will not be recalculated when allocating a vehicle to a booking.'),
    b('never_change_original', 'Never change an original rate', true),
    b('pickup_date_rate_office', 'Use Pickup Date rate for Bookings entered in the booking system', false),
    b('agent_retail_fallback', 'If no agent rate set up, use retail rate', true),
    b('utilisation_by_region', 'Rate Utilisation By Region', false),
    b('part_day_rate', 'Use Part Day Rate for less 1 day booking if no Hourly Rate set up', false),
  ] },
  { title: 'Booking Validation Parameters', params: [
    s('passport_number', 'Display Passport Number Optional/Mandatory', 'No', ['Yes', 'Optional', 'No'], '(Yes = Display and mandatory, Optional = Display only, No = Don`t display)'),
    b('area_of_use_required', 'Area of Use required', false),
    b('youngest_age_required', 'Youngest Driver age required', true),
    n('max_driver_age', 'Maximum driver age', 90, 120),
    b('phone_country_required', 'Phone or mobile number, country compulsory when enter a booking or quote', true),
    b('validate_contact_hire', 'Validate Drivers contact details when hire vehicle out, convert quote to booking', true, 'When set to Yes, the following fields must be entered before the vehicle can be hired out or when customer convert quote to a booking: Last and First name, DOB, License #, License Issued, Exp. Date, address, Suburb/Town, Country, phone or mobile #, email.'),
    b('email_required_hire', 'Email required when hire vehicle out', true),
    b('phone_required_hire', 'Phone or Mobile Number required when Hire vehicle out', true),
    b('insurance_mandatory_hire', 'Insurance Mandatory when Hire vehicle out', false),
    b('card_valid_pickup', 'Validate Customer Credit Card Number when hire out - use pickup date', false),
    b('card_valid_dropoff', 'Validate Customer Credit Card Number when hire out - use dropoff date', false),
    b('licence_class_hire', 'Validate Driver License Class when hire out', true),
    b('licence_expiry_stop', 'Stop hire if Drivers License expires during the booking period', true, 'Yes will stop Hire if Licence expires before Dropoff date. No will stop Hire if licence expires before pickup date with warning if expires before Drop off Date.'),
    b('hire_rego_expired', 'Hire vehicle out if registration expired?', false),
    b('extend_rego_expired', 'Allow extending a booking if Registration expired?', true),
    b('hire_wof_expired', 'Hire vehicle out if RWC/COF expired', false),
    b('hire_electrical_expired', 'Hire vehicle out if Electrical Date expired?', true),
    b('hire_over_ruc', 'Hire vehicle out if Mileage is more than RUC', true),
    b('hire_containment_expired', 'Hire vehicle out if Containment Date expired?', true),
    b('hire_gas_expired', 'Hire vehicle out if Gas Inspection Date expired?', true),
    b('warn_incomplete_inspection', 'Warn on hire for incomplete Vehicle Inspections', false),
    b('warn_service_due_return', 'Warning service Due By Units when vehicle returned', true),
    b('stop_service_due', 'Stop hire if Service Due By Units', false),
    b('validate_office_hours', 'Validate Location Office Hours', true),
    b('validate_relocation_min_days', 'Validate Web Relocation records minimum hire days', false),
    b('validate_turnaround', 'Validate Vehicle Turn Around Hours', true),
    b('turnaround_public_holidays', 'Include Public Holidays to Vehicle Turnaround Hours Calculation', false),
    n('turnaround_office_hours_at', 'Include Office Hours for Vehicle Turnaround Hours Calculation when Turnaround Hours are at or under this value', 0, 168, 'E.g. Set to 8 to only count office hours in turnarounds at or under 8 hours, ignore office hours for turnarounds > 8. 0 to ignore all office hours.'),
    b('turnaround_override_today', 'Override Turnaround Hours for Bookings with Pickup Date of Today', false),
    b('turnaround_override_office', 'Override Turnaround Hours when update bookings in the booking system', false),
    b('first_time_renters', 'Validate first time renters', false),
    b('pickup_within_48h', 'Validate pickup date is within 48 hours of booking date', false),
    s('id_check_category_types', 'Comma list of Category Types where ID Check should be performed.', '', undefined, 'Note that the System Parameters "Validate first time renters" and "Validate pickup date is within 48 hours of booking date" will be ignored if you are using this.'),
    b('mobile_format', 'Flag to validate if Mobile number entered/changed has correct format, will enforce the correct format', false),
  ] },
  { title: 'Booking Process Parameters', params: [
    b('merchant_fee_optional', 'Merchant fees on payments are optional', true),
    b('confirm_after_signature', 'Send a confirmation email to the customer once signature completed online', true),
    s('distance_unit', 'Miles or Kms', 'Kms', ['Kms', 'Miles']),
    b('borrowers_insurance', 'Use Borrowers Agent or Customers Insurance Company', false),
    b('collection_points', 'Use Collection and Return Points', true),
    b('local_address', 'Record Renters Local Address', true),
    b('mailing_list_default', 'Customer Mailing List default', true),
    b('kms_tracking', 'Kms Tracking', true),
    b('fuel_tracking', 'Fuel Tracking', false),
    b('fuel_full_default', 'Default fuel to FULL for pick ups', true),
    b('fuel_price_pickup', 'Fuel price is calculated on pick-up locations', true, 'If this is set to No, Fuel price will be calculated on drop-off locations'),
    b('track_cleaned', 'Track cleaned vehicles', true),
    b('insurance_by_category', 'Restrict Insurance options to Category', true),
    b('recalc_commission', 'Recalculate Agent Commission on update', false),
    s('recalc_agent_collected', 'Recalculate Agent Payment Collected on update', 'No', ['Yes', 'No'], 'No affect unless "Recalculate Agent Commission on update" = "Yes"'),
    b('commission_on_kms', 'Charge of commission on Kms/Mileage Fees', false, 'Apply agent commission on Kms/Mileage Daily Rate'),
    b('operator_billing_location', 'Operator Location as Billing Location', true),
    b('check_actual_pickup', 'Check Actual Pickup Time when hire vehicle out', false),
    b('confirm_actual_dropoff', 'Warning and confirm vehicle return Actual Dropoff time', true, 'When booking updating to returned.'),
    b('hired_back_to_reservation', 'Allow Operator to change Hired bookings back to Reservation Status', true),
    b('allocate_region_only', 'Allocate vehicle with last dropoff in the pickup Region only', false),
    b('allocate_location_only', 'Allocate vehicle with last drop-off in the pickup location only', false),
    b('allocate_rules_on_change', 'Apply above Allocate Vehicle Rules to Booking Vehicle Changes', false),
    b('web_availability_office', 'Apply Web Category Availability for Unallocated Bookings and Quotes entered in the booking system', false),
    b('notes_subject_required', 'Notes Subject compulsory', true),
    b('notes_in_form', 'Allow notes entered in Booking Form', true),
    b('notes_editable', 'Allow Notes to be deleted or updated', true),
    s('agent_receipt_tender', 'Tender type used for automatic agent receipts', 'Eftpos', ['Eftpos', 'Cash', 'Credit Card', 'Direct Credit', 'Agent']),
    b('multiple_relocation_fees', 'Allow multiple Relocation Fees', false),
    b('maintenance_customer_only', 'Restrict search results to Maintenance customer only on the Maintenance Booking form', false),
    b('youngest_age_from_dob', "Overwrite the youngest driver age with the primary driver's age based on DOB.", true, "The primary driver's age is calculated using their DOB at the time of pickup."),
    b('skip_existing_customer_confirm', 'Skip confirmation message when selecting existing customer', false),
    n('dropoff_offset_hours', 'Offset in hours for adding to dropoff date/time, when user changes pickup date/time', 0, 720, 'Only applied when user has checkbox checked'),
    b('agent_insurance_only', 'Only display Agent insurance options on Agent bookings', false),
    b('agent_fees_only', 'Only display Agent extra fees on Agent bookings', false),
  ] },
  { title: 'Online Booking Parameters', params: [
    b('web_customer_email', 'Send customer email from Web API', true),
    b('agent_cancel_notify', 'Send company email notification when an agent cancels a booking via API', true),
    b('agent_email_cc', 'Agent API email notification cc back', true),
    b('web_pickup_rate', 'Use Pickup Date rate for Web API', false),
    b('agent_pickup_rate', 'Use Pickup Date rate for Agent API', false),
    b('agent_web_availability', 'Use Web Category Availability for Agent API', true),
    b('agent_web_discount', 'Apply Web Rate Discount to Agent API', true),
    b('agent_free_day', 'Apply Free Day Special to Agent API', false),
    b('web_after_hours_request', 'Save After Hours bookings as On Request for Web API', true),
    b('agent_after_hours_request', 'Save After Hours bookings as On Request for Agent API', true),
    b('request_if_no_payment', 'Save as On request bookings if no payment details entered', false),
    b('request_stays_after_payment', 'API On Request booking remains as On Request after payment received during booking process', false, 'If No (default), convert On Request booking to Confirmed when payment is received'),
    b('quotes_paid_online', 'Allow emailed Quotations to be confirmed and paid online', true),
    b('save_card_on_convert', 'Save credit card when convert quote to booking', true),
    b('agent_quote_convert_link', 'Include Convert quote to booking link in Agent Quotation Emails', false),
    b('converted_quote_request', 'Save booking as on Request when convert from Quote by customer', true),
    b('online_payments', 'Collect credit card or process payments for online bookings', true),
    b('authorisation_as_payment', 'Save Authorization as payment', true),
    s('online_billing_location', 'Online Payment Billing Location', 'West Auckland - Kelston'),
    b('online_licence_expiry', 'Validate Drivers License Expiry Date for online Booking', true),
    n('agent_cancel_min_days', 'Minimum days prior to pickup date to allow Agent API cancel bookings', 3, 365),
    n('web_cancel_min_days', 'Minimum days prior to pickup date to allow Non Agent API cancel bookings', 1, 365),
    b('web_stop_sale', 'Apply Stop Sale (Count available vehicles) in Web API', true),
    b('agent_stop_sale', 'Apply Stop Sale (Count available vehicles) in Agent API', true),
    b('stop_sale_next_pickup', 'Stop sale - available vehicles excluded if next pickup not at dropoff location', false),
    n('stop_sale_days', 'Stop Sale - number of days before next pickup to exclude vehicle if not at dropoff location', 0, 365),
    b('virtual_unallocated', 'Stop Sale/Availability Engine - Count any bookings against virtual vehicles as unallocated', true),
    b('weekly_monthly_step2', 'Return Weekly and/or Monthly Rates in step 2 of WebAPI3', false, 'This is in addition to the standard Daily Rates'),
    s('agent_updates', 'Allow agents to update bookings via the API', 'No', ['Yes', 'No']),
  ] },
  { title: 'Vehicle Parameters', params: [
    b('gas_inspection_field', 'Gas Inspection Date in Vehicle Record', false),
    b('containment_wof', 'Use Containment WOF in Vehicle update', false),
    b('vin_mandatory', 'Vehicle VIN field mandatory', false),
    b('service_name_default', 'Manual Service Name defaults to the Service Type', true),
    b('generated_po', 'Use generated Purchase Order No. for service records', true),
    b('delete_damage', 'Allow Operator to Delete Damage Records', true),
  ] },
];

export const SYSTEM_PARAM_DEFAULTS: Record<string, ParamValue> = Object.fromEntries(SYSTEM_PARAM_GROUPS.flatMap(g => g.params.map(p => [p.key, p.default])));

/** Saved values over RCM defaults; unknown keys and wrong types are ignored. */
export function resolveParams(saved: unknown): Record<string, ParamValue> {
  const out = { ...SYSTEM_PARAM_DEFAULTS };
  if (saved && typeof saved === 'object') for (const [k, v] of Object.entries(saved as Record<string, unknown>)) if (k in out && typeof v === typeof out[k]) out[k] = v as ParamValue;
  return out;
}

export function useSystemParams() {
  return useQuery({ queryKey: ['booking-system-parameters'], queryFn: async () => {
    const r = await supabase.from('booking_system_parameters' as never).select('params').eq('id', 'main').maybeSingle();
    if (r.error) throw r.error;
    return resolveParams((r.data as { params?: unknown } | null)?.params);
  } });
}
