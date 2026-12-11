import { test, expect } from 'bun:test';
import { actualBalance, actualFeeLines, actualPaymentTotal, actualPayments, calculateDraftPrice, findRentalRate, type DraftPriceContext, type RcmFinancial } from '../src/lib/reservation-pricing';
import { pricingSelectionSchema, pricingSelectionDefaults } from '../src/lib/reservation-desk';
import type { SetupConfigRecord } from '../src/lib/booking-system-setup';

const financial: RcmFinancial = {
  reservation_no: '#34391', status: 'reservation', pickup_location: 'AKL', pickup_date: '2026-12-20', return_date: '2026-12-27', customer_name: 'Synthetic Example',
  booking_total: 2730, total_rates: 2100, payments: [], source_file: 'RCM test export', created_at: '2026-12-08T00:00:00Z', updated_at: '2026-12-08T00:00:00Z',
  days: 7, daily_rates: 300, extra_fees: [{ name: 'One Way Fee Auckland <-> Wellington', amount: 600 }, { name: 'After hours Pickup / Dropoff', amount: 30 }],
  insurance_total: 0, extras_total: 630, state_tax: 0, sales_tax: 356.09, agent_commission: 0, agent_collected: null,
};
test('saved RCM charges remain exact rather than being recalculated', () => {
  expect(financial.total_rates).toBe(2100);
  expect(actualFeeLines(financial.extra_fees).map(line => line.amount)).toEqual([600, 30]);
  expect(financial.booking_total).toBe(2730);
  expect(financial.sales_tax).toBe(356.09);
  expect(actualBalance(financial)).toBe(2730);
});
test('all supplied payment groups contribute signed amounts to balance', () => {
  const payments = actualPayments([
    { date: '2026-11-29', type: 'Windcave', reference: 'A', amount: 322.5, merchant_fee: 0 },
    { date: '2026-12-01', type: 'Visa', reference: 'B', amount: 300, merchant_fee: 0 },
    { date: '2026-12-04', type: 'Transfer', reference: 'C', amount: 140, merchant_fee: 0 },
    { date: '2026-12-04', type: 'Visa', reference: 'D', amount: -216, merchant_fee: 0 },
    { date: '2026-12-05', type: 'Visa', reference: 'E', amount: 32.56, merchant_fee: 0 },
  ]);
  expect(payments).toHaveLength(5);
  expect(actualPaymentTotal(payments)).toBe(579.06);
});
test('pricing selections contain option IDs and quantities, never arbitrary financial totals', () => {
  const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  expect(pricingSelectionSchema.parse({ ...pricingSelectionDefaults, extra_fees: [{ id, quantity: 2 }] }).extra_fees[0].quantity).toBe(2);
  expect(() => pricingSelectionSchema.parse({ ...pricingSelectionDefaults, extra_fees: [{ id, quantity: 0 }] })).toThrow();
  expect(() => pricingSelectionSchema.parse({ ...pricingSelectionDefaults, grand_total: 999 })).toThrow();
  expect(() => pricingSelectionSchema.parse({ ...pricingSelectionDefaults, extra_fees: [{ id, quantity: 1 }, { id, quantity: 2 }] })).toThrow('unique');
});

const locationId = '11111111-1111-4111-8111-111111111111';
const categoryId = '22222222-2222-4222-8222-222222222222';
const typeId = '33333333-3333-4333-8333-333333333333';
const seasonId = '44444444-4444-4444-8444-444444444444';
const bandId = '55555555-5555-4555-8555-555555555555';
const rateId = '66666666-6666-4666-8666-666666666666';
const feeId = '77777777-7777-4777-8777-777777777777';
const insuranceId = '88888888-8888-4888-8888-888888888888';
const mileageId = '99999999-9999-4999-8999-999999999999';
const record = (id: string, kind: string, name: string, data: Record<string, unknown>): SetupConfigRecord => ({ id, kind, name, code: '', rcm_id: null, active: true, revision: 1, notes: '', data });
const records = [
  record(bandId, 'rate_band', '7-14 Days', { from_day: 7, to_day: 14 }),
  record(seasonId, 'season', 'Christmas 2026', { location_id: locationId, source_location: 'West Auckland - Kelston', start_date: '2026-12-19', end_date: '2027-01-10' }),
  record(rateId, 'rate', '300 rate', { location_id: locationId, source_location: 'West Auckland - Kelston', category_id: categoryId, season_id: seasonId, band_id: bandId, daily_rate: 300, currency: 'NZD' }),
  record(feeId, 'extra_fee', 'After hours', { location_id: null, category_id: null, type_id: null, fee_type: 'Fixed', rate: 30, mandatory: false }),
  record(insuranceId, 'insurance', 'Care Free', { location_id: null, category_id: null, type_id: typeId, fee_type: 'Daily', rate: 30, max_price: null, age_from: 25, age_to: 99 }),
  record(mileageId, 'mileage', 'Commercial kilometres', { location_id: null, category_id: categoryId, daily_rate: 0, included_km: 0, unlimited: false, additional_per_km: 0.44, from_day: 1, to_day: 0, date_range: false }),
];
const context: DraftPriceContext = {
  pickup: '2026-12-20T09:00', end: '2026-12-27T09:00', pickupLocationId: locationId, returnLocationId: locationId, rateLocationId: locationId,
  categoryId, categoryTypeId: typeId, driverAge: 30, pickupCode: 'AKL', returnCode: 'AKL', categoryName: 'Test category', today: '2026-12-08',
};
test('office estimate uses the supplied seven-day seasonal rate and GST-inclusive options without adding GST again', () => {
  const found = findRentalRate(records, context);
  expect(found.error).toBe('');
  expect(found.rate?.total).toBe(2100);
  const selection = pricingSelectionSchema.parse({ discount_id: null, insurance_id: insuranceId, mileage_id: mileageId, extra_fees: [{ id: feeId, quantity: 1 }] });
  const price = calculateDraftPrice(records, context, selection);
  expect(price.insuranceTotal).toBe(210);
  expect(price.mileageTotal).toBe(0);
  expect(price.mileage?.data.unlimited).toBe(false);
  expect(price.fees[0].total).toBe(30);
  expect(price.grandTotal).toBe(2340);
});
test('missing or cross-season rates remain explicit rather than substituting another season', () => {
  expect(findRentalRate(records, { ...context, pickup: '2026-12-01T09:00', end: '2026-12-08T09:00' }).error).toContain('No supplied seasonal rate');
  // A hire running past the last supplied season has no rate for the uncovered days.
  expect(findRentalRate(records, { ...context, pickup: '2027-01-03T09:00', end: '2027-01-12T09:00' }).error).toContain('No supplied seasonal rate covers 2027-01-10');
});

test('a hire across seasons is priced day by day at each season\'s rate, with the band from the whole hire', () => {
  const summerId = '55555555-5555-4555-8555-555555555555';
  const extra = [
    record(summerId, 'season', 'Summer 2027', { location_id: locationId, start_date: '2027-01-10', end_date: '2027-03-01' }),
    record('66666666-6666-4666-8666-666666666666', 'rate', '200 rate', { location_id: locationId, category_id: categoryId, season_id: summerId, band_id: bandId, daily_rate: 200, currency: 'NZD' }),
  ];
  const found = findRentalRate([...records, ...extra], { ...context, pickup: '2027-01-05T09:00', end: '2027-01-12T09:00' });
  expect(found.rate?.segments.map(s => [s.season.name, s.days, s.total])).toEqual([['Christmas 2026', 5, 1500], ['Summer 2027', 2, 400]]);
  expect(found.rate?.total).toBe(1900);
});
test('age-specific insurance is unavailable until the driver qualifies', () => {
  const price = calculateDraftPrice(records, { ...context, driverAge: 21 }, pricingSelectionDefaults);
  expect(price.insuranceOptions).toHaveLength(0);
  expect(price.insuranceTotal).toBe(0);
});
test('insurance options still show when the driver age is not entered yet', () => {
  const price = calculateDraftPrice(records, { ...context, driverAge: null }, pricingSelectionDefaults);
  expect(price.insuranceOptions.length).toBeGreaterThan(0);
});
test('security bond applies automatically but staff can remove it', () => {
  const bondId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const withBond = [...records, record(bondId, 'extra_fee', 'Security Bond', { location_id: null, category_id: null, type_id: null, fee_type: 'Fixed', rate: 200, mandatory: true, bond: true })];
  expect(calculateDraftPrice(withBond, context, pricingSelectionDefaults).fees.some(f => f.id === bondId)).toBe(true);
  expect(calculateDraftPrice(withBond, context, { ...pricingSelectionDefaults, skipped_fees: [bondId] }).fees.some(f => f.id === bondId)).toBe(false);
});
