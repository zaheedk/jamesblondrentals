export const defectSeverities = ['low', 'medium', 'high', 'critical'] as const;
export type DefectSeverity = typeof defectSeverities[number];
export const defectSeverityLabels: Record<DefectSeverity, string> = {
  low: 'Low – minor or cosmetic',
  medium: 'Medium – there is a workaround',
  high: 'High – stops part of my work',
  critical: 'Critical – cannot take or manage bookings',
};
export const defectSeverityShort: Record<DefectSeverity, string> = { low: 'Low', medium: 'Medium', high: 'High', critical: 'Critical' };

export const defectStatuses = ['open', 'in_progress', 'fixed', 'closed', 'not_a_defect'] as const;
export type DefectStatus = typeof defectStatuses[number];
export const defectStatusLabels: Record<DefectStatus, string> = { open: 'Open', in_progress: 'In progress', fixed: 'Fixed', closed: 'Closed', not_a_defect: 'Not a defect' };
/** Statuses that still need someone's attention. */
export const defectOutstanding = (status: string) => status === 'open' || status === 'in_progress';

export const defectAreas = ['Sign-in and passwords', 'Overview dashboard', 'Reservations and booking form', 'Reservation sheet', 'Daily activity', 'Reports', 'Vehicles and compliance', 'Payments', 'Emails and documents', 'Users and permissions', 'Setup and configuration', 'Other'] as const;

export type DefectInput = { title: string; area: string; severity: string; booking_reference: string; steps: string; expected: string; actual: string };
export const emptyDefect: DefectInput = { title: '', area: '', severity: 'medium', booking_reference: '', steps: '', expected: '', actual: '' };

/** Display number shown to staff, e.g. DEF-0007. */
export const defectNumber = (value: number) => 'DEF-' + String(value).padStart(4, '0');

/** Returns the first problem with a defect report, or null when it can be saved. */
export function defectError(input: DefectInput): string | null {
  const title = input.title.trim();
  if (title.length < 3) return 'Give the defect a short title';
  if (title.length > 150) return 'Title must be no more than 150 characters';
  if (!input.area.trim()) return 'Choose the part of the system affected';
  if (!(defectSeverities as readonly string[]).includes(input.severity)) return 'Choose how serious the defect is';
  if (input.booking_reference.trim().length > 40) return 'Booking number must be no more than 40 characters';
  if (!input.steps.trim()) return 'Describe what you were doing when it happened';
  if (input.steps.length > 4000) return 'Steps must be no more than 4,000 characters';
  if (!input.actual.trim()) return 'Describe what actually happened';
  if (input.actual.length > 4000) return 'What happened must be no more than 4,000 characters';
  if (input.expected.length > 2000) return 'Expected result must be no more than 2,000 characters';
  return null;
}

/** The exact fields a staff member may send when logging or amending a defect. */
export function defectPayload(input: DefectInput) {
  const problem = defectError(input);
  if (problem) throw new Error(problem);
  return { title: input.title.trim(), area: input.area.trim(), severity: input.severity, booking_reference: input.booking_reference.trim(), steps: input.steps.trim(), expected: input.expected.trim(), actual: input.actual.trim() };
}

/** Only administrators send a status or resolution; everyone else amends details only. */
export function defectReview(status: string, resolution: string) {
  if (!(defectStatuses as readonly string[]).includes(status)) throw new Error('Choose a valid status');
  if (resolution.length > 4000) throw new Error('Resolution notes must be no more than 4,000 characters');
  return { status, resolution: resolution.trim() };
}
