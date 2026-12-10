import { expect, test } from 'bun:test';
import { closedMaintenance, maintenanceDetails, maintenanceSource } from '../supabase/functions/_shared/booking-maintenance-policy';
import { agreementBookingData } from '../src/lib/desk-agreement';
import { isReadOnlyReservation, formDataDefaults, type DeskReservation } from '../src/lib/reservation-desk';
import type { DraftPriceContext, RcmFinancial } from '../src/lib/reservation-pricing';

const id = '00000000-0000-4000-8000-000000000001';
test('staff maintenance includes booking dates and vehicles but excludes payment state', () => {
  expect(maintenanceDetails({ customer_last_name: 'Hirer', pickup_at: '2026-12-12T09:00:00Z', vehicle_id: id, status: 'reservation', amount_paid: 500, hirer_signature: 'forged' })).toEqual({ customer_last_name: 'Hirer', pickup_at: '2026-12-12T09:00:00Z', vehicle_id: id, status: 'reservation' });
});
test('staff maintenance includes both pickup and return location and time', () => {
  const details = { pickup_location_id: id, return_location_id: id, pickup_at: '2026-12-12T09:00:00Z', return_at: '2026-12-15T10:00:00Z' };
  expect(maintenanceDetails(details)).toEqual(details);
});
test('customer maintenance recognises imports and linked new bookings', () => {
  expect(maintenanceSource({ source: 'rcm-import-export' })).toBe(true);
  expect(maintenanceSource({ source: 'agent_api', interim_id: id })).toBe(true);
  expect(maintenanceSource({ source: 'office' })).toBe(false);
});
test('staff can edit historical and active booking details', () => {
  expect(closedMaintenance('cancelled')).toBe(false);
  expect(closedMaintenance('returned')).toBe(false);
  expect(closedMaintenance('on_hire')).toBe(false);
});
test('imported and live bookings are eligible for staff vehicle moves', () => {
  expect(isReadOnlyReservation({ source: 'rcm-import-export', status: 'reservation' })).toBe(false);
  expect(isReadOnlyReservation({ source: 'jb-live', interim_id: id, status: 'reservation' })).toBe(false);
  expect(isReadOnlyReservation({ source: 'office', status: 'reservation' })).toBe(false);
});
const row = { id, reservation_no: 'JB-04072', pickup_at: '2026-12-10T03:00:00Z', return_at: '2026-12-11T03:00:00Z', customer_first_name: 'Test', customer_last_name: 'Hirer', form_data: formDataDefaults, additional_drivers: [], customer_email: 'test@example.com' } as unknown as DeskReservation;
const financial = { days: 1, daily_rates: 130, total_rates: 130, booking_total: 185, extra_fees: [{ name: 'Insurance', amount: 55 }], payments: [{ date: '', type: 'Collected by agent', reference: '04072', amount: 185, merchant_fee: 0 }] } as unknown as RcmFinancial;
const context = { pickup: '2026-12-10T16:00', end: '2026-12-11T16:00', pickupLocationId: id, returnLocationId: id, rateLocationId: id, categoryId: id, categoryTypeId: null, pickupCode: 'CHC', returnCode: 'CHC', categoryName: 'Truck', driverAge: 37 } satisfies DraftPriceContext;
const labels = { pickup: 'Christchurch', dropoff: 'Christchurch', category: 'Truck', rego: 'TEST123', make: 'Test', model: 'Truck' };
test('agreements bind the internal identity but display only the five-digit number', () => {
  const data = agreementBookingData(row, financial, [], context, labels, []);
  expect(data.bookinginfo?.[0]?.reservationref).toBe(id);
  expect(data.bookinginfo?.[0]?.reservationno).toBe('04072');
});
test('agent-collected rental and insurance leave a zero agreement balance', () => {
  const data = agreementBookingData(row, financial, [], context, labels, []);
  expect(data.bookinginfo?.[0]?.totalcost).toBe(185);
  expect(data.bookinginfo?.[0]?.balancedue).toBe(0);
});
test('agreements include verified desk charges and refunds once', () => {
  const data = agreementBookingData(row, { ...financial, payments: [] }, [], context, labels, [{ kind: 'charge', amount: 100, created_at: '2026-12-10T03:00:00Z' }, { kind: 'refund', amount: 20, created_at: '2026-12-10T03:10:00Z' }]);
  expect(data.bookinginfo?.[0]?.balancedue).toBe(105);
  expect(data.paymentinfo?.map(p => p.paidamount)).toEqual([100, -20]);
});