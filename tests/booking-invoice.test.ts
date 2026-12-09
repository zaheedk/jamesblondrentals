import { describe, expect, it } from 'vitest';
import { gstIncluded, invoiceDate, invoiceHtml } from '@/lib/booking-invoice';

describe('booking invoice', () => {
  it('works out GST included in the total like RCM ($179 → $23.35)', () => expect(gstIncluded(179)).toBe(23.35));
  it('formats dates like RCM', () => expect(invoiceDate('2026-11-26T09:00')).toBe('26/Nov/2026 09:00'));
  it('escapes customer text', () => {
    const html = invoiceHtml({ invoiceNo: 'AKL1', date: '', to: '<b>x</b>', reference: '', renterName: '', address: '', pickup: '', dropoff: '', vehicle: '', kmsOut: null, kmsIn: null, fuelOut: '', fuelIn: '', lines: [], total: 0, payments: [], balance: 0, logoUrl: '' });
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
  });
});
