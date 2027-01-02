export type VehicleCostInput = { rego: string; invoice_date: string; amount: string; supplier: string; summary: string; invoice_number: string };
export const emptyVehicleCost: VehicleCostInput = { rego: '', invoice_date: '', amount: '', supplier: '', summary: '', invoice_number: '' };

/** Registrations are stored upper-case without spaces so "abc 123" and "ABC123" are the same vehicle. */
export const normaliseRego = (value: string) => value.replace(/\s+/g, '').toUpperCase();

/** Invoice totals are typed as dollars, optionally with a $ sign or thousands commas. Returns null when not a number. */
export function parseInvoiceAmount(value: string): number | null {
  const cleaned = value.trim().replace(/^\$/, '').replace(/,/g, '');
  if (!/^-?\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  return Number(cleaned);
}

/** Returns the first problem with a vehicle cost, or null when it can be saved. `today` is yyyy-mm-dd. */
export function vehicleCostError(input: VehicleCostInput, today: string): string | null {
  const rego = normaliseRego(input.rego);
  if (rego.length < 2 || rego.length > 12 || !/^[A-Z0-9-]+$/.test(rego)) return 'Enter the vehicle registration';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.invoice_date) || (Number.isNaN(Date.parse(input.invoice_date + 'T00:00:00Z')) || new Date(input.invoice_date + 'T00:00:00Z').toISOString().slice(0, 10) !== input.invoice_date)) return 'Enter the invoice date';
  if (input.invoice_date > today) return 'The invoice date cannot be in the future';
  const amount = parseInvoiceAmount(input.amount);
  if (amount === null) return 'Enter the invoice total in dollars, e.g. 245.50';
  if (amount === 0) return 'The invoice total cannot be zero';
  if (Math.abs(amount) > 10000000) return 'The invoice total is too large';
  const supplier = input.supplier.trim();
  if (!supplier) return 'Enter the supplier or repairer';
  if (supplier.length > 150) return 'Supplier must be no more than 150 characters';
  const summary = input.summary.trim();
  if (!summary) return 'Summarise the work that was done';
  if (summary.length > 4000) return 'Summary must be no more than 4,000 characters';
  if (input.invoice_number.trim().length > 60) return 'Invoice number must be no more than 60 characters';
  return null;
}

/** The exact fields staff may send when recording or correcting a cost. */
export function vehicleCostPayload(input: VehicleCostInput, today: string) {
  const problem = vehicleCostError(input, today);
  if (problem) throw new Error(problem);
  return { rego: normaliseRego(input.rego), invoice_date: input.invoice_date, amount: parseInvoiceAmount(input.amount) as number, supplier: input.supplier.trim(), summary: input.summary.trim(), invoice_number: input.invoice_number.trim() };
}

export const invoiceFileTypes = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'heic', 'eml', 'msg'] as const;
export const invoiceFileAccept = invoiceFileTypes.map(t => '.' + t).join(',');
export const invoiceFileLimit = 20 * 1024 * 1024;

/** Invoices are PDFs, photos or saved emails of up to 20 MB. */
export function invoiceFileError(file: { name: string; size: number }): string | null {
  const extension = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : '';
  if (!(invoiceFileTypes as readonly string[]).includes(extension)) return 'Attach a PDF, a photo or a saved email (.eml or .msg)';
  if (!file.size) return 'That file is empty';
  if (file.size > invoiceFileLimit) return 'The file must be 20 MB or smaller';
  return null;
}

/** Files live in the uploader's own folder; the name is reduced to safe characters. */
export function invoiceFilePath(userId: string, key: string, name: string) {
  const safe = name.normalize('NFKD').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(-120) || 'invoice';
  return `${userId}/${key}-${safe}`;
}

export type VehicleCostRow = { rego: string; amount: number; invoice_date: string };
/** Total spend, number of invoices and latest invoice date per registration, highest spend first. */
export function vehicleCostTotals(rows: VehicleCostRow[]) {
  const totals = new Map<string, { rego: string; total: number; invoices: number; latest: string }>();
  for (const row of rows) {
    const entry = totals.get(row.rego) || { rego: row.rego, total: 0, invoices: 0, latest: '' };
    entry.total = Math.round((entry.total + Number(row.amount)) * 100) / 100;
    entry.invoices += 1;
    if (row.invoice_date > entry.latest) entry.latest = row.invoice_date;
    totals.set(row.rego, entry);
  }
  return [...totals.values()].sort((a, b) => b.total - a.total || a.rego.localeCompare(b.rego));
}
export const costSum = (rows: { amount: number }[]) => Math.round(rows.reduce((sum, row) => sum + Number(row.amount), 0) * 100) / 100;
export const costMoney = (value: number) => new Intl.NumberFormat('en-NZ', { style: 'currency', currency: 'NZD' }).format(value);

export type InvoiceReading = VehicleCostInput & { regos: string[] };
export const invoiceReadLimit = 10 * 1024 * 1024;
/** Only PDFs and ordinary photos of up to 10 MB are read automatically; saved emails and HEIC photos are typed in by staff. */
export function canReadInvoice(file: { name: string; size: number }) {
  const extension = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : '';
  return ['pdf', 'jpg', 'jpeg', 'png', 'webp'].includes(extension) && file.size > 0 && file.size <= invoiceReadLimit;
}

/**
 * Fills the form from an invoice reading without overwriting staff's own typing: a field takes the read value only
 * while it is still as the form opened (`opened`) and the reading found something. Returns the fields it filled.
 */
export function applyInvoiceReading(current: VehicleCostInput, opened: VehicleCostInput, reading: VehicleCostInput) {
  const next = { ...current };
  const filled: (keyof VehicleCostInput)[] = [];
  for (const key of Object.keys(emptyVehicleCost) as (keyof VehicleCostInput)[]) {
    const value = key === 'rego' ? normaliseRego(reading.rego || '') : (reading[key] || '').trim();
    if (!value || current[key] !== opened[key] || current[key] === value) continue;
    next[key] = value;
    filled.push(key);
  }
  return { form: next, filled };
}

/** When the attached invoice changes, fields still holding the previous invoice's read values go back to how the form opened; staff's own changes stay. */
export function clearInvoiceReading(current: VehicleCostInput, opened: VehicleCostInput, readValues: Partial<VehicleCostInput>) {
  const next = { ...current };
  for (const key of Object.keys(readValues) as (keyof VehicleCostInput)[]) if (current[key] === readValues[key]) next[key] = opened[key];
  return next;
}

/** Invoice-date ranges include both endpoints; blank endpoints mean all earlier/later invoices. */
export function costInDateRange(date: string, from: string, to: string) { return (!from || date >= from) && (!to || date <= to); }
