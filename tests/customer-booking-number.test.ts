import { describe, expect, it } from 'vitest';
import { customerBookingNumber } from '../supabase/functions/_shared/customer-booking-number';
import { invoiceHtml, JB_COMPANY, type InvoiceData } from '@/lib/booking-invoice';
describe('five-digit customer email booking numbers', () => {
  it('removes the location prefix and preserves all five digits including leading zero', () => {
    expect(customerBookingNumber('AKL-04000')).toBe('04000');
    expect(customerBookingNumber('#34737')).toBe('34737');
    expect(customerBookingNumber('4000')).toBe('04000');
  });
  it('never truncates an internal reference or six-digit historic booking to make a fake number', () => {
    expect(() => customerBookingNumber('JB-40E265872F08')).toThrow();
    expect(() => customerBookingNumber('100001')).toThrow();
  });
  it.each(['invoice', 'receipt', 'confirmation'] as const)('%s uses the five-digit booking number', kind => {
    const d: InvoiceData = { invoiceNo: 'AKL-04000', date: '', to: '', reference: 'AKL-04000', renterName: '', address: '', pickup: '', dropoff: '', vehicle: '', kmsOut: null, kmsIn: null, fuelOut: '', fuelIn: '', lines: [], total: 0, payments: [], balance: 0, logoUrl: '' };
    const html = invoiceHtml(d, JB_COMPANY, kind);
    expect(html).toContain('04000'); expect(html).not.toContain('AKL-04000');
  });
});
