import { addDays, eachDayOfInterval, format, isValid, parseISO } from 'date-fns';

export function shiftSheetDate(date: string, days: number): string {
  return format(addDays(parseISO(date), days), 'yyyy-MM-dd');
}

// The sheet opens with a little history behind it and a long horizon ahead.
export const SHEET_PAST_DAYS = 3;
export const SHEET_FUTURE_DAYS = 35;

export function sheetDefaultWindow(today: string, past = SHEET_PAST_DAYS, future = SHEET_FUTURE_DAYS): { from: string; to: string } {
  return { from: shiftSheetDate(today, -past), to: shiftSheetDate(today, future) };
}

export function reservationSheetDays(from: string, to: string): string[] {
  const start = parseISO(from);
  const end = parseISO(to);
  if (!isValid(start) || !isValid(end) || end < start) return [];
  return eachDayOfInterval({ start, end }).map(date => format(date, 'yyyy-MM-dd'));
}