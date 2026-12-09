import { expect, test } from 'vitest';
import { resolveParams, SYSTEM_PARAM_DEFAULTS } from '@/lib/system-parameters';
test('RCM defaults apply until changed', () => {
  expect(SYSTEM_PARAM_DEFAULTS.invoice_date).toBe('Dropoff Date');
  expect(SYSTEM_PARAM_DEFAULTS.grace_minutes).toBe(60);
  expect(SYSTEM_PARAM_DEFAULTS.agent_cancel_min_days).toBe(3);
});
test('saved values override defaults; wrong types and unknown keys are ignored', () => {
  const p = resolveParams({ notes_on_invoice: true, grace_minutes: 'x', bogus: 1 });
  expect(p.notes_on_invoice).toBe(true); expect(p.grace_minutes).toBe(60); expect('bogus' in p).toBe(false);
});
