import { expect, test } from 'bun:test';
import { costSum, emptyVehicleCost, invoiceFileError, invoiceFilePath, normaliseRego, parseInvoiceAmount, vehicleCostError, vehicleCostPayload, vehicleCostTotals } from '../src/lib/vehicle-costs';

const today = '2027-01-01';
const valid = { ...emptyVehicleCost, rego: 'sar 743', invoice_date: '2026-12-20', amount: '$1,245.50', supplier: 'Frankton Auto Repairs', summary: 'Replaced front brake pads and rotors' };

test('a cost needs the rego, invoice date, invoice total, supplier and a summary of the work', () => {
  expect(vehicleCostError(valid, today)).toBeNull();
  expect(vehicleCostError({ ...valid, rego: ' ' }, today)).toBe('Enter the vehicle registration');
  expect(vehicleCostError({ ...valid, invoice_date: '' }, today)).toBe('Enter the invoice date');
  expect(vehicleCostError({ ...valid, invoice_date: '2026-02-30' }, today)).toBe('Enter the invoice date');
  expect(vehicleCostError({ ...valid, invoice_date: '2027-01-02' }, today)).toBe('The invoice date cannot be in the future');
  expect(vehicleCostError({ ...valid, amount: 'abc' }, today)).toBe('Enter the invoice total in dollars, e.g. 245.50');
  expect(vehicleCostError({ ...valid, amount: '0' }, today)).toBe('The invoice total cannot be zero');
  expect(vehicleCostError({ ...valid, supplier: '' }, today)).toBe('Enter the supplier or repairer');
  expect(vehicleCostError({ ...valid, summary: '  ' }, today)).toBe('Summarise the work that was done');
});

test('a saved cost carries only the recorded fields, with the rego tidied and the total as a number', () => {
  const payload = vehicleCostPayload({ ...valid, ...({ created_by: 'someone', vehicle_id: 'x' } as object) }, today);
  expect(payload).toEqual({ rego: 'SAR743', invoice_date: '2026-12-20', amount: 1245.5, supplier: 'Frankton Auto Repairs', summary: 'Replaced front brake pads and rotors', invoice_number: '' });
  expect(() => vehicleCostPayload({ ...valid, amount: '' }, today)).toThrow('Enter the invoice total');
});

test('invoice totals accept dollars, commas and credits', () => {
  expect(parseInvoiceAmount('245.5')).toBe(245.5);
  expect(parseInvoiceAmount('-80.00')).toBe(-80);
  expect(parseInvoiceAmount('12.345')).toBeNull();
  expect(normaliseRego(' plk 305 ')).toBe('PLK305');
});

test('invoices are PDFs, photos or saved emails up to 20 MB, stored in the uploader\'s folder', () => {
  expect(invoiceFileError({ name: 'Invoice 1042.PDF', size: 1000 })).toBeNull();
  expect(invoiceFileError({ name: 'FW invoice.eml', size: 1000 })).toBeNull();
  expect(invoiceFileError({ name: 'invoice.exe', size: 1000 })).toBe('Attach a PDF, a photo or a saved email (.eml or .msg)');
  expect(invoiceFileError({ name: 'invoice.pdf', size: 21 * 1024 * 1024 })).toBe('The file must be 20 MB or smaller');
  expect(invoiceFilePath('user-1', 'k1', 'FW: Invoice #1042 (brakes).pdf')).toBe('user-1/k1-FW-Invoice-1042-brakes-.pdf');
});

test('costs total per vehicle, highest spend first', () => {
  const rows = [{ rego: 'SAR743', amount: 100.1, invoice_date: '2026-11-01' }, { rego: 'PLK305', amount: 500, invoice_date: '2026-12-01' }, { rego: 'SAR743', amount: 200.2, invoice_date: '2026-12-15' }];
  expect(vehicleCostTotals(rows)).toEqual([{ rego: 'PLK305', total: 500, invoices: 1, latest: '2026-12-01' }, { rego: 'SAR743', total: 300.3, invoices: 2, latest: '2026-12-15' }]);
  expect(costSum(rows)).toBe(800.3);
});
