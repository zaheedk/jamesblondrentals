import { describe, it, expect, vi } from 'vitest';
import { confirmationEligible, customerConfirmation, notifyCustomer, type ConfirmationRecord, type ConfirmationStore } from '../supabase/functions/_shared/customer-booking-confirmation';
import { invoiceHtml, JB_COMPANY, type InvoiceData } from '@/lib/booking-invoice';
const base: ConfirmationRecord = {
  id: 'booking-id', booking_number: '04001', reference: 'JB-40E265872F08', status: 'accepted', payment_status: 'deposit_paid', amount_paid: 50,
  customer_name: 'Test Customer', customer_email: 'test@example.com', branch: 'AKL', starts_at: '2026-12-10T22:00:00Z', ends_at: '2026-12-13T22:00:00Z',
  quote: { category: 'Premium 7-Seater SUV', days: 3, rental: 640, estimated_total: 640, bond: 200, selected_insurance: { name: 'Standard cover', total: 0 } },
  customer_email_status: 'pending', customer_email_id: null, customer_email_first_attempt_at: null, customer_email_attempted_at: null,
};
function store(record = { ...base }) {
  const claims = vi.fn(async (_r: ConfirmationRecord, at: string) => { record.customer_email_status = 'sending'; record.customer_email_attempted_at = at; return true; });
  const s: ConfirmationStore = { load: async () => record, claim: claims, mark: async patch => { Object.assign(record, patch); }, details: async () => ({ company: JB_COMPANY, branch: 'West Auckland – Kelston', includesGst: true }) };
  return { s, record, claims };
}
describe('customer booking confirmation', () => {
  it('sends the paid booking to its saved customer email, without accepting a recipient override', async () => {
    const { s, record } = store(); const send = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify({ id: 'email-1' }), { status: 200 }));
    expect(await notifyCustomer(s, 'test-key', send)).toBe('sent');
    const payload = JSON.parse(String(send.mock.calls[0]?.[1]?.body));
    expect(payload.to).toEqual(['test@example.com']); expect(record.customer_email_id).toBe('email-1');
    expect(await notifyCustomer(s, 'test-key', send)).toBe('sent'); expect(send).toHaveBeenCalledTimes(1);
  });
  it('does not confirm unpaid or unaccepted requests', async () => {
    expect(confirmationEligible({ ...base, status: 'requested' })).toBe(false);
    expect(confirmationEligible({ ...base, payment_status: 'unpaid', amount_paid: 0 })).toBe(false);
    const { s } = store({ ...base, status: 'cancelled' }); const send = vi.fn();
    expect(await notifyCustomer(s, 'key', send)).toBe('not_required'); expect(send).not.toHaveBeenCalled();
  });
  it('requires RCM confirmation for new after-payment bookings, and excludes failed bookings', () => {
    expect(confirmationEligible({...base,quote:{...base.quote,rcm_after_payment:true}})).toBe(false);
    expect(confirmationEligible({...base,quote:{...base.quote,rcm_after_payment:true,rcm_booking:{reservationref:'R1'}}})).toBe(true);
    expect(confirmationEligible({...base,quote:{...base.quote,rcm_booking_failure:{reason:'timeout'}}})).toBe(false);
  });
  it('shows only the five-digit booking number in the subject and document', () => {
    const result = customerConfirmation(base, JB_COMPANY, 'West Auckland');
    expect(result.subject).toContain('#04001');
    expect(result.html).toContain('04001');
    expect(result.subject + result.html).not.toContain(base.reference);
  });
  it('retains $50 paid and $590 balance rather than inventing full payment', () => {
    const result = customerConfirmation(base, JB_COMPANY, 'West Auckland – Kelston');
    expect(result.html).toContain('$640.00'); expect(result.html).toContain('$50.00'); expect(result.html).toContain('$590.00');
  });
  it('never exposes car registration on staff-generated confirmation emails', () => {
    const d: InvoiceData = { invoiceNo: base.booking_number, date: '', to: '', reference: '', renterName: '', address: '', pickup: '', dropoff: '', vehicle: 'Premium SUV Toyota Rego.: NEF673', kmsOut: null, kmsIn: null, fuelOut: '', fuelIn: '', lines: [], total: 640, payments: [], balance: 590, logoUrl: '' };
    expect(invoiceHtml(d, JB_COMPANY, 'confirmation')).not.toContain('NEF673');
    expect(invoiceHtml(d, JB_COMPANY, 'invoice')).toContain('NEF673');
  });
  it('records sending failures and uses the same provider idempotency key on retry', async () => {
    const { s, record } = store(); const send = vi.fn().mockResolvedValueOnce(new Response('{}', { status: 503 })).mockResolvedValueOnce(new Response('{"id":"retry-1"}'));
    expect(await notifyCustomer(s, 'key', send)).toBe('failed'); expect(record.customer_email_status).toBe('failed');
    expect(await notifyCustomer(s, 'key', send)).toBe('sent');
    expect(send.mock.calls[0][1].headers['Idempotency-Key']).toBe(send.mock.calls[1][1].headers['Idempotency-Key']);
  });
  it('does not resend outside provider idempotency window', async () => {
    const { s, record } = store({ ...base, customer_email_first_attempt_at: '2026-12-08T00:00:00Z' }); const send = vi.fn();
    expect(await notifyCustomer(s, 'key', send, Date.parse('2026-12-10T00:00:00Z'))).toBe('manual_review');
    expect(send).not.toHaveBeenCalled(); expect(record.customer_email_status).toBe('manual_review');
  });
});
