import { addDays, eachDayOfInterval, format, isValid, parseISO } from 'date-fns';

export function shiftSheetDate(date: string, days: number): string {
  return format(addDays(parseISO(date), days), 'yyyy-MM-dd');
}

export function reservationSheetDays(from: string, to: string): string[] {
  const start = parseISO(from);
  const end = parseISO(to);
  if (!isValid(start) || !isValid(end) || end < start) return [];
  return eachDayOfInterval({ start, end }).map(date => format(date, 'yyyy-MM-dd'));
}