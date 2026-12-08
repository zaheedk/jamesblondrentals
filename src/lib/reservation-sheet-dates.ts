import { addDays, eachDayOfInterval, format, isValid, parseISO } from 'date-fns';

export function shiftSheetDate(date: string, days: number): string {
  return format(addDays(parseISO(date), days), 'yyyy-MM-dd');
}

// The sheet opens with a little history behind it and a long horizon ahead.
export const SHEET_PAST_DAYS = 3;
export const SHEET_FUTURE_DAYS = 35;

export function sheetDefaultWindow(today: string): { from: string; to: string } {
  return { from: shiftSheetDate(today, -SHEET_PAST_DAYS), to: shiftSheetDate(today, SHEET_FUTURE_DAYS) };
}

export function reservationSheetDays(from: string, to: string): string[] {
  const start = parseISO(from);
  const end = parseISO(to);
  if (!isValid(start) || !isValid(end) || end < start) return [];
  return eachDayOfInterval({ start, end }).map(date => format(date, 'yyyy-MM-dd'));
}