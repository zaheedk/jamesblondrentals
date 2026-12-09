import { describe, expect, it } from 'vitest';
import { companyFromSettings, gstIncluded, invoiceDate, invoiceHtml } from '@/lib/booking-invoice';

describe('booking invoice', () => {
  it('works out GST included in the total like RCM ($179 → $23.35)', () => expect(gstIncluded(179)).toBe(23.35));
  it('formats dates like RCM', () => expect(invoiceDate('2026-11-26T09:00')).toBe('26/Nov/2026 09:00'));
  it('escapes customer text', () => {
    const html = invoiceHtml({ invoiceNo: 'AKL1', date: '', to: '<b>x</b>', reference: '', renterName: '', address: '', pickup: '', dropoff: '', vehicle: '', kmsOut: null, kmsIn: null, fuelOut: '', fuelIn: '', lines: [], total: 0, payments: [], balance: 0, logoUrl: '' });
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
  });
  it('takes company details from Company settings', () => {
    const co = companyFromSettings({ trading_name: 'JB Test Co', address: '1 Test St', suburb: 'Kelston', city: 'Auckland', postcode: '0602', country: 'New Zealand', phone: '09 000', email: 'a@b.nz', business_registration: '999-111', payment_details: '01-02', free_phone: '0800 1' });
    const html = invoiceHtml({ invoiceNo: 'AKL1', date: '', to: '', reference: '', renterName: '', address: '', pickup: '', dropoff: '', vehicle: '', kmsOut: null, kmsIn: null, fuelOut: '', fuelIn: '', lines: [], total: 0, payments: [], balance: 0, logoUrl: '' }, co, 'receipt');
    expect(html).toContain('JB Test Co'); expect(html).toContain('GST: 999-111'); expect(html).toContain('01-02'); expect(html).toContain('Receipt #:');
  });
});
