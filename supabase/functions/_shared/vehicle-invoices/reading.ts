// Turns the invoice reader's reply into safe suggestions for the cost form. Staff always check them before saving.
export type InvoiceReading = { rego: string; regos: string[]; invoice_date: string; amount: string; supplier: string; summary: string; invoice_number: string };

export const readableTypes: Record<string, string> = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
export const readableLimit = 10 * 1024 * 1024;
export const fileExtension = (name: string) => name.includes('.') ? name.split('.').pop()!.toLowerCase() : '';

const text = (value: unknown, max: number) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';

/** `today` is yyyy-mm-dd in New Zealand. Anything uncertain or invalid is left blank rather than guessed. */
export function invoiceReading(raw: unknown, today: string): InvoiceReading {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const regos = [...new Set((Array.isArray(value.regos) ? value.regos : [])
    .map(r => typeof r === 'string' ? r.replace(/[\s-]+/g, '').toUpperCase() : '')
    .filter(r => /^[A-Z0-9]{2,7}$/.test(r)))].slice(0, 5);
  const date = typeof value.invoice_date === 'string' ? value.invoice_date : '';
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date + 'T00:00:00Z')) && new Date(date + 'T00:00:00Z').toISOString().slice(0, 10) === date && date <= today && date >= '2000-01-01';
  const total = typeof value.total_including_gst === 'number' && Number.isFinite(value.total_including_gst) ? Math.round(value.total_including_gst * 100) / 100 : 0;
  return {
    // One vehicle is filled in; several are offered for staff to choose, never picked for them.
    rego: regos.length === 1 ? regos[0] : '',
    regos,
    invoice_date: validDate ? date : '',
    amount: total !== 0 && Math.abs(total) <= 10000000 ? total.toFixed(2) : '',
    supplier: text(value.supplier, 150),
    summary: text(value.summary, 600),
    invoice_number: text(value.invoice_number, 60),
  };
}
