import { customerBookingNumber } from './customer-booking-number.ts';
import { companyFromSettings, invoiceHtml, type CompanyDetails, type InvoiceData } from './booking-document.ts';
import type { PaymentDb } from './interim-payment-service.ts';

export interface ConfirmationRecord {
  id: string; reference: string; booking_number: string; status: string; payment_status: string; amount_paid: number;
  customer_name: string; customer_email: string; branch: string; starts_at: string; ends_at: string;
  quote: { rcm_after_payment?: boolean; rcm_booking?: {reservationref?:string}; rcm_booking_failure?: unknown; category: string; days: number; rental: number; estimated_total: number; bond: number;
    selected_insurance: { name: string; total: number }; selected_extras?: { name: string; qty: number; total: number }[];
    after_hours_total?: number; mileage?: { allowance: string; per_km: number } };
  customer_email_status: string; customer_email_id: string | null;
  customer_email_first_attempt_at: string | null; customer_email_attempted_at: string | null;
}
export function confirmationEligible(r: ConfirmationRecord) {
  return (!r.quote.rcm_after_payment || Boolean(r.quote.rcm_booking?.reservationref)) && !r.quote.rcm_booking_failure && r.status === 'accepted' && ['deposit_paid', 'paid'].includes(r.payment_status) && Number(r.amount_paid) > 0;
}
const nzDate = (v: string) => new Date(v).toLocaleString('en-NZ', { timeZone: 'Pacific/Auckland', dateStyle: 'medium', timeStyle: 'short' });
export function customerConfirmation(r: ConfirmationRecord, co: CompanyDetails, branch: string, includesGst = true) {
  const q = r.quote;
  const number = customerBookingNumber(r.booking_number);
  if (!number) throw new Error("A customer booking number is required.");
  const total = Math.round(Number(q.estimated_total) * (includesGst ? 1 : 1.15) * 100) / 100;
  const data: InvoiceData = {
    invoiceNo: number, date: nzDate(r.starts_at).split(',')[0], to: r.customer_name, reference: number,
    renterName: r.customer_name, address: '', pickup: `${nzDate(r.starts_at)} — ${branch}`, dropoff: `${nzDate(r.ends_at)} — ${branch}`,
    vehicle: q.category, kmsOut: null, kmsIn: null, fuelOut: '', fuelIn: '',
    lines: [{ name: 'Rental', detail: `${q.days} days`, total: Number(q.rental) },
      { name: q.selected_insurance.name, total: Number(q.selected_insurance.total) },
      ...(q.selected_extras || []).map(e => ({ name: e.name, detail: `${e.qty} ×`, total: Number(e.total) })),
      ...(Number(q.after_hours_total) > 0 ? [{ name: 'After-hours fees', total: Number(q.after_hours_total) }] : []),
      ...(Number((q as any).one_way_fee) > 0 ? [{ name: 'One-way fee', total: Number((q as any).one_way_fee) }] : []),
      ...(!includesGst ? [{ name: 'GST', total: Math.round((total - Number(q.estimated_total)) * 100) / 100 }] : [])],
    total, payments: [{ label: 'Payment received', date: '', amount: Number(r.amount_paid) }], balance: Math.max(0, Math.round((total - Number(r.amount_paid)) * 100) / 100),
    logoUrl: 'https://www.jamesblond.co.nz/__l5e/assets-v1/2abe235b-6a7f-49b6-a990-980583635bce/jb-invoice-logo.png',
    notes: `Pickup bond: $${Number(q.bond).toFixed(2)} — separate, collected at the desk.${q.mileage ? ` Kilometres: ${q.mileage.allowance}.` : ''}`,
  };
  return { from: 'James Blond Rentals <info@jamesblond.co.nz>', to: [r.customer_email], reply_to: co.email || 'info@jamesblond.co.nz',
    subject: `${co.name || 'James Blond Rentals'} Vehicle Booking Confirmation #${number}`, html: invoiceHtml(data, co, 'confirmation') };
}
export interface ConfirmationStore {
  load: () => Promise<ConfirmationRecord>; claim: (r: ConfirmationRecord, at: string) => Promise<boolean>;
  mark: (patch: Record<string, unknown>) => Promise<void>;
  details: () => Promise<{ company: CompanyDetails; branch: string; includesGst: boolean }>;
}
export async function notifyCustomer(store: ConfirmationStore, key: string | undefined, send: typeof fetch = fetch, now = Date.now()): Promise<string> {
  const r = await store.load();
  if (r.customer_email_id || r.customer_email_status === 'sent') return 'sent';
  if (!confirmationEligible(r)) return 'not_required';
  if (r.customer_email_status === 'manual_review') return 'manual_review';
  if (r.customer_email_first_attempt_at && now - Date.parse(r.customer_email_first_attempt_at) > 23 * 3600000) {
    await store.mark({ customer_email_status: 'manual_review', customer_email_error: 'Check provider delivery before resending outside the safe idempotency window.' });
    return 'manual_review';
  }
  if (r.customer_email_status === 'sending' && r.customer_email_attempted_at && now - Date.parse(r.customer_email_attempted_at) < 60000) return 'sending';
  const at = new Date(now).toISOString();
  if (!await store.claim(r, at)) return 'sending';
  try {
    if (!key) throw new Error('Customer confirmation email service is not configured.');
    const details = await store.details();
    const response = await send('https://api.resend.com/emails', { method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': `jb-customer-confirmation-${r.id}-${customerBookingNumber(r.booking_number)}` },
      body: JSON.stringify(customerConfirmation(r, details.company, details.branch, details.includesGst)), signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error(`Confirmation email provider returned HTTP ${response.status}.`);
    const result = await response.json();
    if (typeof result.id !== 'string' || !result.id) throw new Error('Email provider returned no message reference.');
    await store.mark({ customer_email_status: 'sent', customer_email_id: result.id, customer_email_sent_at: at, customer_email_error: null });
    return 'sent';
  } catch (e) {
    await store.mark({ customer_email_status: 'failed', customer_email_error: e instanceof Error ? e.message : 'Confirmation email failed.' });
    return 'failed';
  }
}
/** Shared by payment return, Windcave callback and Klarna webhook; errors never undo a verified payment. */
export async function sendBookingConfirmation(db: PaymentDb, id: string): Promise<string> {
  try {
    let record: ConfirmationRecord;
    const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message); };
    return await notifyCustomer({
      load: async () => { const r = await db.from('interim_reservations').select('*').eq('id', id).single(); fail(r.error); record = r.data; return record; },
      claim: async (r, at) => {
        let query = db.from('interim_reservations').update({ customer_email_status: 'sending', customer_email_attempted_at: at, customer_email_first_attempt_at: r.customer_email_first_attempt_at || at, customer_email_error: null })
          .eq('id', id).eq('customer_email_status', r.customer_email_status).eq('status', 'accepted').in('payment_status', ['deposit_paid', 'paid']).is('customer_email_id', null);
        if(r.quote.rcm_after_payment) query=query.eq('quote->rcm_booking->>reservationref',r.quote.rcm_booking?.reservationref);
        query = r.customer_email_attempted_at ? query.eq('customer_email_attempted_at', r.customer_email_attempted_at) : query.is('customer_email_attempted_at', null);
        const result = await query.select('id'); fail(result.error); return result.data?.length === 1;
      },
      mark: async patch => { fail((await db.from('interim_reservations').update(patch).eq('id', id)).error); },
      details: async () => {
        const [co, branch, settings] = await Promise.all([
          db.from('booking_company_settings').select('*').eq('id', 'main').single(),
          db.from('branches').select('name').eq('code', record.branch).maybeSingle(),
          db.from('interim_settings').select('rates_include_gst').eq('id', 'main').single(),
        ]);
        fail(co.error); fail(branch.error); fail(settings.error);
        if (settings.data.rates_include_gst === null) throw new Error('GST settings require review.');
        return { company: companyFromSettings(co.data), branch: branch.data?.name || record.branch, includesGst: settings.data.rates_include_gst !== false };
      },
    }, Deno.env.get('RESEND_API_KEY'));
  } catch (e) {
    console.error('Customer booking confirmation failed', id, e instanceof Error ? e.message : 'Unknown error');
    return 'failed';
  }
}
