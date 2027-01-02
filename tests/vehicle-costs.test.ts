import { describe, expect, it, test } from 'bun:test';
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

import { applyInvoiceReading, canReadInvoice } from '../src/lib/vehicle-costs';
import { invoiceReading } from '../supabase/functions/vehicle-cost-reader/reading';

describe('automatic invoice reading', () => {
  const opened = { rego: '', invoice_date: '2027-01-02', amount: '', supplier: '', summary: '', invoice_number: '' };
  const reading = { rego: 'msr650', invoice_date: '2023-10-12', amount: '410.00', supplier: 'Magness Tyre Service Ltd', summary: '2 tyres fitted', invoice_number: '00003283' };

  it('fills untouched fields and never overwrites what staff typed', () => {
    const typed = { ...opened, supplier: 'Magness', amount: '400' };
    const { form, filled } = applyInvoiceReading(typed, opened, reading);
    expect(form).toEqual({ rego: 'MSR650', invoice_date: '2023-10-12', amount: '400', supplier: 'Magness', summary: '2 tyres fitted', invoice_number: '00003283' });
    expect(filled).toEqual(['rego', 'invoice_date', 'summary', 'invoice_number']);
  });
  it('leaves fields alone when the invoice did not show them', () => {
    const { form, filled } = applyInvoiceReading(opened, opened, { ...reading, rego: '', invoice_date: '', amount: '' });
    expect(form.rego).toBe(''); expect(form.invoice_date).toBe('2027-01-02'); expect(form.amount).toBe('');
    expect(filled).toEqual(['supplier', 'summary', 'invoice_number']);
  });
  it('reads PDFs and photos up to 10 MB only', () => {
    expect(canReadInvoice({ name: 'Invoice.PDF', size: 1000 })).toBe(true);
    expect(canReadInvoice({ name: 'photo.jpeg', size: 1000 })).toBe(true);
    expect(canReadInvoice({ name: 'mail.eml', size: 1000 })).toBe(false);
    expect(canReadInvoice({ name: 'big.pdf', size: 10 * 1024 * 1024 + 1 })).toBe(false);
  });
  it('keeps the printed total, one rego only when unambiguous, and drops invalid or future dates', () => {
    const one = invoiceReading({ supplier: ' Eazi  Glass ', invoice_number: 'INV-5865', invoice_date: '2023-10-12', total_including_gst: 678.5, regos: ['kyz 164', 'KYZ164'], summary: 'Windscreen' }, '2027-01-02');
    expect(one).toEqual({ rego: 'KYZ164', regos: ['KYZ164'], invoice_date: '2023-10-12', amount: '678.50', supplier: 'Eazi Glass', summary: 'Windscreen', invoice_number: 'INV-5865' });
    const many = invoiceReading({ regos: ['NTJ511', 'KNM379', 'not a plate!'], invoice_date: '2027-02-30', total_including_gst: null }, '2027-01-02');
    expect(many.rego).toBe(''); expect(many.regos).toEqual(['NTJ511', 'KNM379']); expect(many.invoice_date).toBe(''); expect(many.amount).toBe('');
    expect(invoiceReading({ invoice_date: '2027-01-03', total_including_gst: -57.5 }, '2027-01-02')).toMatchObject({ invoice_date: '', amount: '-57.50' });
  });
});

import { clearInvoiceReading } from '../src/lib/vehicle-costs';
test('replacing the invoice removes the first invoice\'s read values but keeps staff changes', () => {
  const opened = { rego: '', invoice_date: '2027-01-02', amount: '', supplier: '', summary: '', invoice_number: '' };
  const current = { rego: 'MSR650', invoice_date: '2023-10-12', amount: '415.00', supplier: 'Magness', summary: '2 tyres', invoice_number: '' };
  expect(clearInvoiceReading(current, opened, { rego: 'MSR650', invoice_date: '2023-10-12', amount: '410.00', summary: '2 tyres' }))
    .toEqual({ rego: '', invoice_date: '2027-01-02', amount: '415.00', supplier: 'Magness', summary: '', invoice_number: '' });
});

import { costInDateRange } from '../src/lib/vehicle-costs';
test('vehicle invoice totals use inclusive invoice-date ranges, and blank dates mean all time', () => {
 const rows=[{rego:'SAR743',amount:100,invoice_date:'2023-11-01'},{rego:'SAR743',amount:200,invoice_date:'2026-12-31'},{rego:'SAR743',amount:50,invoice_date:'2027-01-01'}];
 expect(vehicleCostTotals(rows)[0].total).toBe(350);
 expect(vehicleCostTotals(rows.filter(r=>costInDateRange(r.invoice_date,'2023-11-01','2026-12-31')))[0].total).toBe(300);
 expect(rows.filter(r=>costInDateRange(r.invoice_date,'',''))).toHaveLength(3);
});
