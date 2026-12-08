import { expect, test } from 'bun:test';
import { dashboardRevenue } from '../src/lib/dashboard-revenue';
const entry = { days: 30, branch: '', current: 89736.75, prior: 312837.08, current_count: 136, prior_count: 503, unpriced: 0, prior_unpriced: 0 };

test('rental revenue preserves the exported GST-inclusive values without adding tax', () => {
  const result = dashboardRevenue({ rows: [entry] }, 30);
  expect(result?.current).toBe(89736.75);
  expect(result?.prior).toBe(312837.08);
  expect(result?.current_count).toBe(136);
});
test('incomplete last-year coverage stays unavailable, never zero', () => {
  const annual = { ...entry, days: 365, current: 112758.75, prior: null, prior_count: null, prior_unpriced: null };
  expect(dashboardRevenue({ rows: [annual] }, 365)?.prior).toBeNull();
  expect(dashboardRevenue({ rows: [entry] }, 365)).toBeNull();
});
test('branch revenue does not fall back to the all-location total', () => {
  const local = { ...entry, branch: 'AKL', current: 17526, prior: 106893.62 };
  expect(dashboardRevenue({ rows: [entry, local] }, 30, 'AKL')?.current).toBe(17526);
  expect(dashboardRevenue({ rows: [entry, local] }, 30, 'unknown')).toBeNull();
});
test('invalid revenue values are rejected rather than converted into chart totals', () => {
  expect(dashboardRevenue({ rows: [{ ...entry, current: '89736.75' }] }, 30)).toBeNull();
  expect(dashboardRevenue({ rows: [{ ...entry, current: -1 }] }, 30)).toBeNull();
});