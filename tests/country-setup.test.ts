import { test, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
import countries from './fixtures/rcm-countries.json';
import { configDefaults, validateConfig } from '../src/lib/booking-system-setup';

const payload = (data: Record<string, unknown>) => ({ name: 'Test country', code: '', rcm_id: null, active: true, notes: '', data: { ...configDefaults('country'), ...data } });
test('all 194 supplied countries are imported with exact values rather than inferred IDs', () => {
 const sql = readFileSync(new URL('../supabase/migrations/20261208043708_53c98b54-d196-4df8-b3e6-98f18d041d84.sql', import.meta.url), 'utf8');
 const block = sql.split('$countries$')[1];
 expect(block).toBeDefined();
 const rows = (block || '').trim().split('\n').map(line => {
  const [number,name,tax_name,tax_rate,documents_culture,is_default] = line.split('|');
  return { number: Number(number), name, tax_name, tax_rate: Number(tax_rate), documents_culture, system_culture: documents_culture, is_default: is_default === 'true' };
 });
 expect(rows).toHaveLength(194);
 expect(rows).toEqual(countries);
 for (const { number, name, ...data } of rows) {
  const result = validateConfig('country', { ...payload(data), name });
  expect(result.rcm_id).toBeNull();
  expect(result.code).toBe('');
 }
});
test('New Zealand is the sole supplied default and keeps GST 15 and en-NZ cultures', () => {
 expect(countries.filter(c => c.is_default)).toEqual([{ number: 1, name: 'New Zealand', tax_name: 'GST', tax_rate: 15, documents_culture: 'en-NZ', system_culture: 'en-NZ', is_default: true }]);
});
test('Australia retains GST 10 and en-AU cultures', () => {
 expect(countries.find(c => c.name === 'Australia')).toEqual({ number: 7, name: 'Australia', tax_name: 'GST', tax_rate: 10, documents_culture: 'en-AU', system_culture: 'en-AU', is_default: false });
});
test('other supplied countries retain zero tax without filling blank tax names', () => {
 const others = countries.filter(c => !['New Zealand','Australia'].includes(c.name));
 expect(others).toHaveLength(192);
 expect(others.every(c => c.tax_rate === 0 && c.tax_name === '')).toBe(true);
});
test('unusual culture mappings remain exactly as supplied, not silently corrected', () => {
 expect(countries.find(c => c.name === 'Mexico')?.documents_culture).toBe('ig-NG');
 expect(countries.find(c => c.name === 'Vietnam')?.system_culture).toBe('ar-YE');
});
test('country edits reject invalid tax and inactive defaults', () => {
 expect(() => validateConfig('country', payload({ tax_rate: -1 }))).toThrow();
 expect(() => validateConfig('country', payload({ tax_rate: 101 }))).toThrow();
 expect(() => validateConfig('country', payload({ tax_rate: 15, tax_name: '' }))).toThrow('sales tax name');
 expect(() => validateConfig('country', { ...payload({ is_default: true }), active: false })).toThrow('active');
});