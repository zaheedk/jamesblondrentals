import { z } from 'zod';
import type { Tables } from '@/integrations/supabase/types';
import type { SetupConfigRecord } from './booking-system-setup';
import type { PricingSelection } from './reservation-desk';

export type RcmFinancial = Tables<'booking_rcm_financials'>;
export const nzd = (value: number | null | undefined) => value == null || !Number.isFinite(Number(value)) ? '—' : new Intl.NumberFormat('en-NZ', { style: 'currency', currency: 'NZD' }).format(Number(value));
const cents = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export const feeLineSchema = z.object({ name: z.string().max(500), amount: z.number().finite() });
export const paymentLineSchema = z.object({ date: z.string().nullable(), type: z.string().max(120), reference: z.string().max(500), amount: z.number().finite(), merchant_fee: z.number().finite().default(0) });
export type RcmFeeLine = z.infer<typeof feeLineSchema>;
export type RcmPayment = z.infer<typeof paymentLineSchema>;
export const actualFeeLines = (value: unknown): RcmFeeLine[] => z.array(feeLineSchema).catch([]).parse(value);
export const actualPayments = (value: unknown): RcmPayment[] => z.array(paymentLineSchema).catch([]).parse(value);
export const actualPaymentTotal = (payments: RcmPayment[]) => cents(payments.reduce((sum, payment) => sum + payment.amount, 0));
export const actualBalance = (financial: RcmFinancial) => cents(Number(financial.booking_total || 0) - actualPaymentTotal(actualPayments(financial.payments)));
export const isInsuranceLine = (line: RcmFeeLine) => /excess|care free|peace of mind|easy rider/i.test(line.name);
export const isMileageLine = (line: RcmFeeLine) => /\bkms?\b|kilometre|mileage/i.test(line.name);

export type DraftPriceContext = {
  pickup: string;
  end: string;
  pickupLocationId: string;
  returnLocationId: string;
  rateLocationId: string;
  categoryId: string;
  categoryTypeId: string | null;
  driverAge: number | null;
  pickupCode: string;
  returnCode: string;
  categoryName: string;
  today?: string;
  /** Kms In − Kms Out once the vehicle is back; excess kms are charged from it. */
  kmsDriven?: number | null;
};
export type RentalSegment = { season: SetupConfigRecord; days: number; dailyRate: number; total: number };
/** segments: one line per season the hire touches (RCM style); the band comes from the whole hire length. */
export type RentalRate = { days: number; dailyRate: number; total: number; season: SetupConfigRecord; band: SetupConfigRecord; record: SetupConfigRecord; segments: RentalSegment[] };
export type DraftFeeLine = { id: string; name: string; quantity: number; rate: number; unitPrice: number; total: number; type: string; mandatory: boolean };
export type DraftPrice = {
  days: number;
  rental: RentalRate | null;
  rentalError: string;
  discounts: SetupConfigRecord[];
  discount: SetupConfigRecord | null;
  discountTotal: number;
  insuranceOptions: SetupConfigRecord[];
  insurance: SetupConfigRecord | null;
  insuranceTotal: number;
  mileageOptions: SetupConfigRecord[];
  mileage: SetupConfigRecord | null;
  mileageTotal: number;
  /** Kms over the allowance × per-km charge (capped by max charge); null until Kms In is recorded. */
  excessKm: { driven: number; allowance: number; excess: number; rate: number; total: number } | null;
  feeOptions: SetupConfigRecord[];
  fees: DraftFeeLine[];
  extrasTotal: number;
  grandTotal: number | null;
};

export const rentalDuration = (pickup: string, end: string) => pickup && end ? Math.max(1, Math.ceil((Date.parse(end) - Date.parse(pickup)) / 86400000)) : 0;
const data = (record: SetupConfigRecord) => record.data;
const number = (value: unknown, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const text = (value: unknown) => String(value || '');
const active = (records: SetupConfigRecord[], kind: string) => records.filter(record => record.kind === kind && record.active);
const dayMatches = (from: unknown, to: unknown, days: number) => (from == null || number(from) <= days) && (to == null || number(to) === 0 || number(to) >= days);
const scopeMatches = (record: SetupConfigRecord, context: DraftPriceContext, locationKey = 'location_id') => {
  const d = data(record);
  return (!d[locationKey] || d[locationKey] === context.pickupLocationId || d[locationKey] === context.rateLocationId)
    && (!d.category_id || d.category_id === context.categoryId)
    && (!d.type_id || d.type_id === context.categoryTypeId);
};
const rangeTextMatches = (value: unknown, contextValue: string) => ['', 'All', 'All Locations', 'All Category'].includes(text(value)) || text(value).toLowerCase() === contextValue.toLowerCase();

export function findRentalRate(records: SetupConfigRecord[], context: DraftPriceContext): { rate: RentalRate | null; days: number; error: string } {
  const days = rentalDuration(context.pickup, context.end);
  if (!context.pickup || !context.end || !context.pickupLocationId || !context.categoryId) return { rate: null, days, error: 'Choose a category, location and both dates to calculate a rate.' };
  if (days < 1 || Date.parse(context.end) <= Date.parse(context.pickup)) return { rate: null, days, error: 'Return must be after pickup.' };
  const band = active(records, 'rate_band').find(record => number(data(record).from_day) <= days && (number(data(record).to_day) === 0 || number(data(record).to_day) >= days));
  if (!band) return { rate: null, days, error: `No supplied rate band covers ${days} days.` };
  const seasons = active(records, 'season').filter(record => data(record).location_id === context.rateLocationId);
  const rates = active(records, 'rate').filter(record => { const d = data(record); return d.category_id === context.categoryId && d.location_id === context.rateLocationId && d.band_id === band.id; });
  const start = Date.parse(`${context.pickup.slice(0, 10)}T00:00:00Z`);
  const segments: (RentalSegment & { record: SetupConfigRecord })[] = [];
  for (let i = 0; i < days; i++) {
    const day = new Date(start + i * 86400000).toISOString().slice(0, 10);
    const season = seasons.find(record => text(data(record).start_date) <= day && text(data(record).end_date) > day)
      // Days no season covers use RCM's "Default" rate for the location.
      || seasons.find(record => data(record).is_default === true);
    if (!season) return { rate: null, days, error: `No supplied seasonal rate covers ${day} at this location.` };
    const fallback = seasons.find(r => data(r).is_default === true);
    const record = rates.find(r => data(r).season_id === season.id) || (fallback ? rates.find(r => data(r).season_id === fallback.id) : undefined);
    if (!record) return { rate: null, days, error: `No supplied RCM rate covers this category for ${season.name || 'the season'} and duration.` };
    const last = segments[segments.length - 1];
    if (last && last.season.id === season.id) last.days += 1;
    else segments.push({ season, record, days: 1, dailyRate: number(data(record).daily_rate), total: 0 });
  }
  for (const segment of segments) segment.total = cents(segment.dailyRate * segment.days);
  const first = segments[0];
  const total = cents(segments.reduce((sum, segment) => sum + segment.total, 0));
  return { days, error: '', rate: { days, dailyRate: first.dailyRate, total, season: first.season, band, record: first.record, segments: segments.map(({ record: _r, ...segment }) => segment) } };
}

export function eligibleDiscounts(records: SetupConfigRecord[], context: DraftPriceContext, days: number): SetupConfigRecord[] {
  const pickupDate = context.pickup.slice(0, 10);
  const today = context.today || new Date().toISOString().slice(0, 10);
  return active(records, 'rate_discount').filter(record => {
    const d = data(record);
    if (!rangeTextMatches(d.pickup_location, context.pickupCode) && !rangeTextMatches(d.pickup_location, context.pickupLocationId)) return false;
    if (!rangeTextMatches(d.dropoff_location, context.returnCode) && !rangeTextMatches(d.dropoff_location, context.returnLocationId)) return false;
    if (!rangeTextMatches(d.category_name, context.categoryName)) return false;
    if (d.min_days != null && number(d.min_days) > days) return false;
    if (d.max_days != null && number(d.max_days) < days) return false;
    if (d.pickup_from && (pickupDate < text(d.pickup_from) || pickupDate > text(d.dropoff_to))) return false;
    if (d.booking_from && (today < text(d.booking_from) || today > text(d.booking_to))) return false;
    if (d.campaign_code === 'earlyweekcommercial50') {
      const hours = (Date.parse(context.end) - Date.parse(context.pickup)) / 3600000;
      const startDay = new Date(`${context.pickup.slice(0, 10)}T12:00:00Z`).getUTCDay();
      const final = new Date(Date.parse(context.end) - 1).toISOString().slice(0, 10);
      const endDay = new Date(`${final}T12:00:00Z`).getUTCDay();
      if (hours < 4 || startDay < 1 || startDay > 4 || endDay < 1 || endDay > 4) return false;
    }
    return true;
  }).sort((a, b) => a.name.localeCompare(b.name));
}

function eligibleInsurance(records: SetupConfigRecord[], context: DraftPriceContext, days: number) {
  return active(records, 'insurance').filter(record => {
    const d = data(record);
    if (!scopeMatches(record, context) || !dayMatches(d.from_day, d.to_day, days)) return false;
    // Unknown driver age shows every age band so staff can still choose cover.
    if (d.age_from != null && context.driverAge != null && context.driverAge < number(d.age_from)) return false;
    if (d.age_to != null && context.driverAge != null && context.driverAge > number(d.age_to)) return false;
    return true;
  }).sort((a, b) => a.name.localeCompare(b.name));
}

/** Like RCM: "All Location" / "All Category" kms options only apply when no location- / category-specific option exists. */
export function eligibleMileage(records: SetupConfigRecord[], context: DraftPriceContext, days: number) {
  let options = active(records, 'mileage').filter(record => {
    const d = data(record);
    return scopeMatches(record, context) && dayMatches(d.from_day, d.to_day, days) && !d.date_range;
  });
  if (options.some(r => r.data.category_id)) options = options.filter(r => r.data.category_id);
  if (options.some(r => r.data.location_id)) options = options.filter(r => r.data.location_id);
  return options.sort((a, b) => Number(b.data.is_default === true) - Number(a.data.is_default === true) || a.name.localeCompare(b.name));
}

/** Every active extra fee is offered so staff can choose any of them; only in-scope mandatory fees apply automatically. */
function eligibleFees(records: SetupConfigRecord[], context: DraftPriceContext) {
  return active(records, 'extra_fee').filter(record => record.data.mandatory !== true || scopeMatches(record, context)).sort((a, b) => Number(b.data.mandatory === true) - Number(a.data.mandatory === true) || a.name.localeCompare(b.name));
}

export function calculateDraftPrice(records: SetupConfigRecord[], context: DraftPriceContext, selection: PricingSelection): DraftPrice {
  const found = findRentalRate(records, context);
  const rental = found.rate;
  const days = found.days;
  const rentalTotal = rental?.total || 0;
  const discounts = eligibleDiscounts(records, context, days);
  const discount = discounts.find(record => record.id === selection.discount_id) || null;
  const discountTotal = discount ? cents(rentalTotal * number(data(discount).rate) / 100) : 0;
  const insuranceOptions = eligibleInsurance(records, context, days);
  const insurance = insuranceOptions.find(record => record.id === selection.insurance_id) || null;
  let insuranceTotal = 0;
  if (insurance) {
    const d = data(insurance);
    insuranceTotal = d.fee_type === 'Daily' ? number(d.rate) * days : number(d.rate);
    if (d.max_price != null && number(d.max_price) > 0) insuranceTotal = Math.min(insuranceTotal, number(d.max_price));
    insuranceTotal = cents(insuranceTotal);
  }
  const mileageOptions = eligibleMileage(records, context, days);
  // The category's default kms option applies automatically unless staff picked another.
  const mileage = mileageOptions.find(record => record.id === selection.mileage_id) || mileageOptions.find(record => record.data.is_default === true) || null;
  const excessKm = mileage ? excessKmCharge(mileage, days, context.kmsDriven) : null;
  const mileageTotal = mileage ? cents(number(data(mileage).daily_rate) * days + (excessKm?.total || 0)) : 0;
  const feeOptions = eligibleFees(records, context);
  const selected = new Map(selection.extra_fees.map(fee => [fee.id, fee]));
  const skipped = new Set(selection.skipped_fees || []);
  const fees = feeOptions.filter(fee => selected.has(fee.id) || (fee.data.mandatory === true && !skipped.has(fee.id))).map(fee => feeLine(fee, selected.get(fee.id)?.quantity || 1, days, rentalTotal - discountTotal, selected.get(fee.id)?.unit_price));
  const extrasTotal = cents(fees.reduce((sum, fee) => sum + fee.total, 0) + insuranceTotal + mileageTotal);
  return { days, rental, rentalError: found.error, discounts, discount, discountTotal, insuranceOptions, insurance, insuranceTotal, mileageOptions, mileage, mileageTotal, excessKm, feeOptions, fees, extrasTotal, grandTotal: rental ? cents(rentalTotal - discountTotal + extrasTotal) : null };
}

/** Excess kms: (driven − included per day × days) × per-km charge; unlimited options never charge; max charge > 0 caps it. */
export function excessKmCharge(option: SetupConfigRecord, days: number, driven: number | null | undefined) {
  const d = data(option);
  if (driven == null || !Number.isFinite(driven) || driven < 0 || d.unlimited === true) return null;
  const allowance = number(d.included_km) * days;
  const excess = Math.max(0, driven - allowance);
  const rate = number(d.additional_per_km);
  let total = cents(excess * rate);
  if (number(d.max_charge) > 0) total = Math.min(total, number(d.max_charge));
  return { driven, allowance, excess, rate, total };
}

/** Default single-unit amount for one booking: daily fees × days, percentage of the rental base, or the fixed rate; capped by max price. */
export function defaultUnitPrice(fee: SetupConfigRecord, days: number, base: number) {
  const d = data(fee); const rate = number(d.rate);
  let unit = d.fee_type === 'Daily' ? rate * days : d.fee_type === 'Percentage' ? base * rate / 100 : rate;
  if (d.max_price != null && number(d.max_price) > 0) unit = Math.sign(unit) * Math.min(Math.abs(unit), number(d.max_price));
  return cents(unit);
}

/** Line total is always quantity × single unit price; staff may override the unit price. */
function feeLine(fee: SetupConfigRecord, quantity: number, days: number, base: number, unitOverride?: number) {
  const d = data(fee);
  const unitPrice = unitOverride != null && Number.isFinite(unitOverride) ? cents(unitOverride) : defaultUnitPrice(fee, days, base);
  return { id: fee.id, name: fee.name, quantity, rate: number(d.rate), unitPrice, total: cents(unitPrice * quantity), type: text(d.fee_type), mandatory: d.mandatory === true };
}

/** Optional extra fees staff can add to a booking whose RCM charges are kept exactly; mandatory fees are already in the saved RCM charges. */
export function addedExtraFees(records: SetupConfigRecord[], context: DraftPriceContext, selection: PricingSelection, days: number, rentalTotal: number) {
  const options = eligibleFees(records, context).filter(fee => fee.data.mandatory !== true);
  const selected = new Map(selection.extra_fees.map(fee => [fee.id, fee]));
  const lines = options.filter(fee => selected.has(fee.id)).map(fee => feeLine(fee, selected.get(fee.id)?.quantity || 1, days, rentalTotal, selected.get(fee.id)?.unit_price));
  return { options, lines, total: cents(lines.reduce((sum, line) => sum + line.total, 0)) };
}

export type DeskPayment = { id: string; kind: 'charge' | 'refund' | 'checkout'; parent_id: string | null; amount: number; status: string; provider_reference: string | null; reason: string; failure_reason: string | null; created_at: string };
/** Balance owing after verified desk Windcave charges and refunds; pending or failed attempts never count. */
export function deskBalance(total: number | null, payments: DeskPayment[]) {
  if (total == null || !Number.isFinite(total)) return null;
  const net = payments.filter(p => p.status === 'succeeded').reduce((sum, p) => sum + (p.kind === 'refund' ? -1 : 1) * Number(p.amount), 0);
  return cents(total - net);
}
export function refundableAmount(original: DeskPayment, payments: DeskPayment[]) {
  if (original.status !== 'succeeded' || original.kind === 'refund') return 0;
  return cents(Number(original.amount) - payments.filter(p => p.parent_id === original.id && p.kind === 'refund' && p.status !== 'failed').reduce((s, p) => s + Number(p.amount), 0));
}

export const isAfterHoursFee = (name: string) => /after[\s-]*hours?/i.test(name);
/** Amount the agent has already collected from the customer. Security bonds are always collected by us at the desk. */
export function agentCollectedAmount(price: Pick<DraftPrice, 'rental' | 'discountTotal' | 'insuranceTotal' | 'mileageTotal' | 'fees' | 'feeOptions'>, collects: readonly string[]) {
  if (!collects.length) return 0;
  const bond = new Set(price.feeOptions.filter(fee => fee.data.bond === true).map(fee => fee.id));
  let total = 0;
  if (collects.includes('rental') && price.rental) total += price.rental.total - price.discountTotal + price.mileageTotal;
  if (collects.includes('insurance')) total += price.insuranceTotal;
  for (const fee of price.fees) {
    if (bond.has(fee.id)) continue;
    if (isAfterHoursFee(fee.name) ? collects.includes('after_hours') : collects.includes('extras')) total += fee.total;
  }
  return cents(total);
}
