import { nzTodayKey } from './nz-date-time';
export type DueState = 'overdue' | 'soon' | 'current' | 'missing';
export function dueState(date: string | null | undefined, today = nzTodayKey()): DueState {
  if (!date) return 'missing';
  const days = Math.round((Date.parse(date + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86400000);
  return days < 0 ? 'overdue' : days <= 30 ? 'soon' : 'current';
}
export function kmState(due: number | null | undefined, odometer: number | null | undefined): DueState {
  if (due == null || odometer == null) return 'missing';
  return due <= odometer ? 'overdue' : due - odometer <= 1000 ? 'soon' : 'current';
}
export const dueLabels: Record<DueState, string> = { overdue: 'Overdue', soon: 'Due soon', current: 'Current', missing: 'Not recorded' };
