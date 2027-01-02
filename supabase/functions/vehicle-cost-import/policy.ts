import { invoiceReading } from '../_shared/vehicle-invoices/reading.ts';
export const scope = 'accounts-paid-2023-11-2026-12';
// Scope is the received-email month, in NZ daylight time at both endpoints. Saved costs use the invoice's own date.
export const receivedFilter = 'receivedDateTime ge 2023-10-31T11:00:00Z and receivedDateTime lt 2026-12-31T11:00:00Z';
export function classifyInvoice(raw: unknown, today: string) {
 const reading = invoiceReading(raw, today);
 if (!(raw && typeof raw === 'object' && (raw as Record<string, unknown>).is_invoice === true)) return { status: 'not_invoice', reason: 'Not an invoice', reading };
 if (!reading.rego) return { status: 'review', reason: reading.regos.length ? 'Several vehicles: allocate the cost manually' : 'No vehicle rego printed', reading };
 if (!reading.invoice_date || !reading.amount || !reading.supplier || !reading.summary) return { status: 'review', reason: 'Missing or invalid invoice details', reading };
 // Only exact register matches are assigned automatically. Unknown regos must be reviewed; never create a vehicle.
 return { status: 'assignable', reason: '', reading };
}
