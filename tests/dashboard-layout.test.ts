import { expect, test } from 'bun:test';
import { defaultDashboardLayout, moveDashboardPanel, restoreDashboardLayout, loadDashboardLayout, saveDashboardLayout } from '../src/lib/dashboard-layout';

test('panels move across columns without duplication or losing minimised state', () => {
  const initial = { ...defaultDashboardLayout(), collapsed: ['Daily activity'] };
  const moved = moveDashboardPanel(initial, 'Daily activity', 0, 0);
  expect(moved.columns[0][0]).toBe('Daily activity');
  expect(moved.columns[2]).toEqual(['Maintenance due']);
  expect(moved.columns.flat().length).toBe(10);
  expect(moved.collapsed).toEqual(['Daily activity']);
  expect(initial.columns[2][0]).toBe('Daily activity');
});
test('saved layouts recover all boxes and reject unknown or duplicate panels', () => {
  const restored = restoreDashboardLayout({ columns: [['Daily activity', 'Daily activity', 'unknown'], [], [], []], collapsed: ['Daily activity', 'unknown'] });
  expect(restored.columns.flat().length).toBe(10);
  expect(new Set(restored.columns.flat()).size).toBe(10);
  expect(restored.collapsed).toEqual(['Daily activity']);
  expect(restoreDashboardLayout(null)).toEqual(defaultDashboardLayout());
});

test('the next login restores the saved placement for that staff member only', () => {
  const values = new Map<string, string>();
  const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
  const moved = moveDashboardPanel(defaultDashboardLayout(), 'Quick menu', 1, 1);
  expect(saveDashboardLayout('staff-a', moved, storage)).toBe(true);
  expect(loadDashboardLayout('staff-a', storage).columns[1]).toEqual(['Message board', 'Quick menu', 'To do list', 'Rego / inspection expiry']);
  expect(loadDashboardLayout('staff-b', storage)).toEqual(defaultDashboardLayout());
  expect(loadDashboardLayout('staff-a', storage)).toEqual(moved);
});

test('unavailable browser storage reports an unsaved arrangement without crashing', () => {
  const storage = { getItem: () => { throw new Error('Blocked'); }, setItem: () => { throw new Error('Full'); } };
  expect(saveDashboardLayout('staff-a', defaultDashboardLayout(), storage)).toBe(false);
  expect(loadDashboardLayout('staff-a', storage)).toEqual(defaultDashboardLayout());
});