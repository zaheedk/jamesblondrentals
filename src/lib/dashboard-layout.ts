export const dashboardDefaults = [
  ['My workspace', 'Quick menu'],
  ['Message board', 'To do list', 'Rego / inspection expiry'],
  ['Daily activity', 'Maintenance due'],
  ['Forward bookings', 'Fleet utilisation', 'Fleet at a glance'],
];
export type DashboardLayoutState = { columns: string[][]; collapsed: string[] };
export const defaultDashboardLayout = (): DashboardLayoutState => ({ columns: dashboardDefaults.map(column => [...column]), collapsed: [] });
type LayoutStorage = Pick<Storage, 'getItem' | 'setItem'>;
export function loadDashboardLayout(userId: string, storage?: LayoutStorage): DashboardLayoutState {
  try { return restoreDashboardLayout(JSON.parse((storage ?? localStorage).getItem(`booking-dashboard-layout:${userId}`) || 'null')); }
  catch { return defaultDashboardLayout(); }
}
export function saveDashboardLayout(userId: string, state: DashboardLayoutState, storage?: LayoutStorage): boolean {
  try { (storage ?? localStorage).setItem(`booking-dashboard-layout:${userId}`, JSON.stringify(state)); return true; }
  catch { return false; }
}
export function restoreDashboardLayout(value: unknown): DashboardLayoutState {
  if (!value || typeof value !== 'object') return defaultDashboardLayout();
  const state = value as Partial<DashboardLayoutState>;
  if (!Array.isArray(state.columns) || state.columns.length !== 4 || !state.columns.every(column => Array.isArray(column))) return defaultDashboardLayout();
  const known = dashboardDefaults.flat();
  const seen = new Set<string>();
  const columns = state.columns.map(column => column.filter(id => typeof id === 'string' && known.includes(id) && !seen.has(id) && Boolean(seen.add(id))));
  dashboardDefaults.forEach((column, index) => column.forEach(id => { if (!seen.has(id)) columns[index].push(id); }));
  return { columns, collapsed: Array.isArray(state.collapsed) ? state.collapsed.filter(id => known.includes(id)) : [] };
}
export function moveDashboardPanel(state: DashboardLayoutState, id: string, targetColumn: number, targetIndex: number): DashboardLayoutState {
  if (!state.columns.some(column => column.includes(id)) || targetColumn < 0 || targetColumn >= state.columns.length) return state;
  const columns = state.columns.map(column => column.filter(item => item !== id));
  const column = columns[targetColumn];
  column.splice(Math.max(0, Math.min(targetIndex, column.length)), 0, id);
  return { ...state, columns };
}