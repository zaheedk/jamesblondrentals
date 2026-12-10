import { supabase } from '@/integrations/supabase/client';
import type { RCMBookingInfoResponse } from '@/lib/api/rcm-api-types';
import { localTime, savedFormData, savedAdditionalDrivers, type DeskReservation } from './reservation-desk';
import { actualFeeLines, actualPayments, addedExtraFees, calculateDraftPrice, agentCollectedAmount, type RcmFinancial, type DraftPriceContext } from './reservation-pricing';
import type { SetupConfigRecord } from './booking-system-setup';
import { customerBookingNumber } from '../../supabase/functions/_shared/customer-booking-number';

/** Adapt a JB record to the existing agreement presentation, not an RCM API request. */
export function agreementBookingData(r: DeskReservation, financial: RcmFinancial | null, records: SetupConfigRecord[], context: DraftPriceContext, labels: { pickup: string; dropoff: string; category: string; rego: string; make: string; model: string }, desk: { kind: string; amount: number; created_at: string }[]): NonNullable<RCMBookingInfoResponse['results']> {
  const form = savedFormData(r.form_data);
  const fees = financial ? actualFeeLines(financial.extra_fees) : [];
  const payments = financial ? actualPayments(financial.payments).map(p => ({ paidamount: p.amount, paymentdate: p.date || '', paymenttype: p.type, paymentdetails: p.reference })) : [];
  const added = financial ? addedExtraFees(records, context, form.pricing_selection, financial.days || 1, Number(financial.total_rates || 0)) : null;
  const estimate = financial ? null : calculateDraftPrice(records, context, form.pricing_selection);
  const total = financial ? Number(financial.booking_total || 0) + (added?.total || 0) : estimate?.grandTotal;
  if (total == null) throw new Error('Choose rates and dates before opening the agreement.');
  const rental = financial ? Number(financial.total_rates || 0) : (estimate?.rental?.total || 0) - (estimate?.discountTotal || 0);
  if (added) fees.push(...added.lines.map(l => ({ name: l.name, amount: l.total })));
  if (estimate) {
    if (estimate.insurance) fees.push({ name: estimate.insurance.name, amount: estimate.insuranceTotal });
    if (estimate.mileageTotal) fees.push({ name: estimate.mileage?.name || 'Mileage', amount: estimate.mileageTotal });
    fees.push(...estimate.fees.map(l => ({ name: l.name, amount: l.total })));
    const agentPaid = agentCollectedAmount(estimate, form.pricing_selection.agent_collects);
    if (agentPaid) payments.push({ paidamount: agentPaid, paymentdate: '', paymenttype: 'Collected by agent', paymentdetails: r.agent_name });
  }
  payments.push(...desk.map(p => ({ paidamount: (p.kind === 'refund' ? -1 : 1) * Number(p.amount), paymentdate: localTime(p.created_at).replace('T', ' '), paymenttype: p.kind === 'refund' ? 'Windcave refund' : 'Windcave payment', paymentdetails: '' })));
  const pickup = localTime(r.pickup_at), dropoff = localTime(r.return_at);
  return {
    bookinginfo: [{ reservationref: r.id, reservationno: customerBookingNumber(r.reservation_no), vehiclecategory: labels.category, vehiclerego: labels.rego, vehicle_registrationnumber: labels.rego, vehiclemake: labels.make, vehiclemodel: labels.model, pickupdate: pickup.slice(0, 10), pickuptime: pickup.slice(11), dropoffdate: dropoff.slice(0, 10), dropofftime: dropoff.slice(11), pickuplocationname: labels.pickup, dropofflocationname: labels.dropoff, totalcost: total, totalrateafterdiscount: rental, numberofdays: financial?.days || estimate?.days || 1, dailyrate: financial?.daily_rates || estimate?.rental?.dailyRate || 0, balancedue: Math.round((total - payments.reduce((s, p) => s + Number(p.paidamount), 0)) * 100) / 100, kmsout: form.kms_out ?? '', kmsin: form.kms_in ?? '', fuelout: form.fuel_out, fuelin: form.fuel_in }],
    customerinfo: [{ firstname: r.customer_first_name, lastname: r.customer_last_name, email: r.customer_email, phone: r.customer_phone, mobile: r.customer_mobile, dateofbirth: r.customer_dob || '', address: r.customer_address, city: r.customer_city, state: r.customer_state, postcode: r.customer_postcode, country: r.customer_country, licenseno: r.licence_number, licenseissued: r.licence_issued_in, licenseexpires: r.licence_expiry || '' }],
    extrafees: fees.map(f => ({ name: f.name, fees: f.amount, qty: 1, isoptionalfee: true })), paymentinfo: payments,
    additionaldrivers: savedAdditionalDrivers(r.additional_drivers).map(d => ({ firstname: d.first_name, lastname: d.last_name, email: d.email, phone: d.mobile || d.phone, dateofbirth: d.dob || '', licenseno: d.licence_number, licenseissued: d.licence_issued_in, licenseexpires: d.licence_expiry || '' })),
    rateinfo: [{ season: financial ? 'Saved booking rate' : 'Rental rate', numberofdays: financial?.days || estimate?.days || 1, ratesubtotal: rental }],
  };
}

export async function loadDeskAgreement(id: string, current = false) {
  const r = await supabase.from('booking_reservations').select('*').eq('id', id).single();
  if (r.error) throw r.error;
  const row = r.data;
  const [signed, financial, locations, category, types, vehicle, paid] = await Promise.all([
    supabase.from('booking_agreements').select('*').eq('reservation_id', id).maybeSingle(),
    supabase.from('booking_rcm_financials').select('*').eq('reservation_no', row.reservation_no).maybeSingle(),
    supabase.from('branches').select('*'),
    supabase.from('vehicle_categories').select('*').eq('id', row.category_id).single(),
    supabase.from('booking_category_settings').select('category_id,type_id').eq('category_id', row.category_id).maybeSingle(),
    row.vehicle_id ? supabase.from('vehicles').select('*').eq('id', row.vehicle_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
    supabase.from('booking_payment_operations').select('kind,amount,created_at').eq('reservation_id', id).eq('status', 'succeeded'),
  ]);
  for (const result of [signed, financial, locations, category, types, vehicle, paid]) if (result.error) throw result.error;
  if (signed.data && !current) return { row, signed: signed.data, data: signed.data.snapshot as NonNullable<RCMBookingInfoResponse['results']> };
  const records: SetupConfigRecord[] = [];
  for (let offset = 0; ; offset += 1000) {
    const setup = await supabase.from('booking_system_setup').select('*').in('kind', ['season', 'rate_band', 'rate', 'extra_fee', 'mileage', 'insurance', 'rate_discount']).order('id').range(offset, offset + 999);
    if (setup.error) throw setup.error;
    records.push(...setup.data.map(s => ({ ...s, data: s.data as Record<string, unknown> })));
    if (setup.data.length < 1000) break;
  }
  const pickup = locations.data?.find(l => l.id === row.pickup_location_id), dropoff = locations.data?.find(l => l.id === row.return_location_id);
  const context: DraftPriceContext = { pickup: localTime(row.pickup_at), end: localTime(row.return_at), pickupLocationId: row.pickup_location_id, returnLocationId: row.return_location_id, rateLocationId: pickup?.code === 'WLGAP' ? locations.data?.find(l => l.code === 'WLG')?.id || row.pickup_location_id : row.pickup_location_id, categoryId: row.category_id, categoryTypeId: types.data?.type_id || null, categoryName: category.data?.name || '', pickupCode: pickup?.code || '', returnCode: dropoff?.code || '', driverAge: row.driver_age };
  return { row, signed: null, data: agreementBookingData(row, financial.data, records, context, { pickup: pickup?.name || '', dropoff: dropoff?.name || '', category: category.data?.name || '', rego: vehicle.data?.rego || '', make: vehicle.data?.make || '', model: vehicle.data?.model || '' }, paid.data || []) };
}