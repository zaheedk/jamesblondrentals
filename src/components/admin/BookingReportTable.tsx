import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, RefreshCw, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableHeader, TableHead, TableRow, TableBody, TableCell } from '@/components/ui/table';
import { buildBookingReport, bookingReportCsv, reportRangeValid, type ReportData, type ReportFilters } from '@/lib/booking-reports';
import type { ReportDefinition } from '@/lib/booking-report-catalogue';
import { DESK_SYNC_KEY, deskFormUrl, instant, localTime } from '@/lib/reservation-desk';
import { nzTodayKey } from '@/lib/nz-date-time';
import { shiftSheetDate } from '@/lib/reservation-sheet-dates';

type Props = Pick<ReportData, 'vehicles' | 'branches' | 'categories'> & { userId: string; report: ReportDefinition };
export default function BookingReportTable({ userId, report, vehicles, branches, categories }: Props) {
  const client = useQueryClient();
  const [filters, setFilters] = useState<ReportFilters>({ from: nzTodayKey(), to: shiftSheetDate(nzTodayKey(), 30), location: '', locationBasis: 'pickup', category: '', status: 'all', search: '', asOf: new Date().toISOString() });
  const [asOf, setAsOf] = useState(localTime(new Date().toISOString()));
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<{ index: number; descending: boolean } | null>(null);
  const needHistory = report.id === 'reservation-log-report';
  const needExtras = report.id === 'extra-items-report';
  const needsBookings = !needExtras;
  const queryKey = ['booking-reports', userId, report.id];
  const { data, isLoading, isFetching, error, refetch } = useQuery({ queryKey, queryFn: async () => {
    const bookings: ReportData['bookings'] = [], history: ReportData['history'] = [], extras: ReportData['extras'] = [];
    if (needsBookings) for (let offset = 0; ; offset += 500) {
      const response = await supabase.from('booking_reservations').select('*').order('pickup_at').order('id').range(offset, offset + 499);
      if (response.error) throw response.error; bookings.push(...response.data); if (response.data.length < 500) break;
    }
    if (needHistory) for (let offset = 0; ; offset += 500) {
      const response = await supabase.from('booking_reservation_history').select('*').order('created_at').order('id').range(offset, offset + 499);
      if (response.error) throw response.error; history.push(...response.data); if (response.data.length < 500) break;
    }
    if (needExtras) for (let offset = 0; ; offset += 500) {
      const response = await supabase.from('fleet_extra_items').select('*').order('name').order('id').range(offset, offset + 499);
      if (response.error) throw response.error; extras.push(...response.data); if (response.data.length < 500) break;
    }
    return { bookings, history, extras };
  } });
  useEffect(() => {
    const sync = (event: StorageEvent) => { if (event.key === DESK_SYNC_KEY) client.invalidateQueries({ queryKey: ['booking-reports', userId] }); };
    window.addEventListener('storage', sync); return () => window.removeEventListener('storage', sync);
  }, [client, userId]);
  const currentFleet = ['fleet-status', 'vehicle-export', 'extra-items-report', 'vehicles-on-hire-by-category'].includes(report.id);
  const overdue = report.id === 'vehicle-overdue-report';
  let asOfInstant = '';
  try { asOfInstant = instant(asOf); } catch { /* show invalid time without querying fabricated data */ }
  const valid = (currentFleet || overdue || reportRangeValid(filters.from, filters.to)) && !!asOfInstant;
  const result = useMemo(() => valid && data ? buildBookingReport(report.id, { ...data, vehicles, branches, categories }, { ...filters, asOf: asOfInstant }) : null, [report.id, data, vehicles, branches, categories, filters, asOfInstant, valid]);
  const sorted = useMemo(() => {
    if (!result) return [];
    if (!sort) return result.rows;
    return [...result.rows].sort((a, b) => {
      const left = a.values[sort.index], right = b.values[sort.index];
      const order = typeof left === 'number' && typeof right === 'number' ? left - right : String(left ?? '').localeCompare(String(right ?? ''), 'en-NZ', { numeric: true });
      return sort.descending ? -order : order;
    });
  }, [result, sort]);
  const update = <K extends keyof ReportFilters>(key: K, value: ReportFilters[K]) => { setFilters(current => ({ ...current, [key]: value })); setPage(0); };
  const download = () => {
    if (!result) return;
    const blob = new Blob([bookingReportCsv({ ...result, rows: sorted })], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = `${report.id}-${filters.from}-${filters.to}.csv`; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const pages = Math.max(1, Math.ceil(sorted.length / 50));
  const activePage = Math.min(page, pages - 1);
  return <section aria-label={report.name}>
    <div className="management-toolbar flex flex-wrap items-end gap-3">
      {!currentFleet && !overdue && <><div><label htmlFor="report-from" className="management-filter-label">From date</label><Input id="report-from" type="date" value={filters.from} onChange={e => update('from', e.target.value)} /></div><div><label htmlFor="report-to" className="management-filter-label">To date</label><Input id="report-to" type="date" min={filters.from} value={filters.to} onChange={e => update('to', e.target.value)} /></div></>}
      {(overdue || report.id === 'future-rentals-report') && <div><label htmlFor="report-asof" className="management-filter-label">As of (NZ time)</label><Input id="report-asof" type="datetime-local" value={asOf} onChange={e => { setAsOf(e.target.value); setPage(0); }} /></div>}
      <div><label htmlFor="report-location" className="management-filter-label">Location</label><select id="report-location" className="management-native-select max-w-full" value={filters.location} onChange={e => update('location', e.target.value)}><option value="">All locations</option>{branches.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
      {!currentFleet && report.id !== 'location-ins-and-outs-report' && <div><label htmlFor="report-location-basis" className="management-filter-label">Location basis</label><select id="report-location-basis" className="management-native-select" value={filters.locationBasis} onChange={e => update('locationBasis', e.target.value as ReportFilters['locationBasis'])}><option value="pickup">Pickup</option><option value="return">Return</option><option value="either">Either</option></select></div>}
      {!needExtras && <div><label htmlFor="report-category" className="management-filter-label">Category</label><select id="report-category" className="management-native-select max-w-full" value={filters.category} onChange={e => update('category', e.target.value)}><option value="">All categories</option>{categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>}
      {!currentFleet && !overdue && <div><label htmlFor="report-status" className="management-filter-label">Booking status</label><select id="report-status" className="management-native-select" value={filters.status} onChange={e => update('status', e.target.value)}><option value="all">All statuses</option><option value="reservation">Reservation</option><option value="on_hire">Hired</option><option value="returned">Returned</option><option value="quotation">Quotation draft</option><option value="cancelled">Cancelled</option></select></div>}
      <div><label htmlFor="report-search" className="management-filter-label">Search results</label><Input id="report-search" value={filters.search} onChange={e => update('search', e.target.value)} placeholder="Search" /></div>
      <Button variant="outline" size="icon" title="Refresh report" aria-label="Refresh report" disabled={isFetching} onClick={() => refetch()}><RefreshCw className="h-4 w-4" /></Button>
      <Button variant="outline" disabled={!result || isFetching} onClick={download}><Download className="mr-2 h-4 w-4" />Export CSV</Button>
    </div>
    <div className="management-report-source"><strong>Independent booking desk</strong><span>{result?.basis || report.scope}</span><span>RCM imports retain their last imported status; this report does not refresh live RCM.</span></div>
    {!valid ? <p role="alert" className="mt-4 text-destructive">Enter valid dates and an existing NZ time; the to date must be on or after the from date.</p> : isLoading ? <Skeleton className="h-64" /> : error ? <div role="alert" className="management-alert">Report records could not be loaded.<Button variant="outline" onClick={() => refetch()}>Try again</Button></div> : result && <>
      <div className="management-table management-table-frame overflow-x-auto bg-card"><Table><TableHeader><TableRow>{result.columns.map((column, index) => <TableHead key={column} className="whitespace-nowrap" aria-sort={sort?.index === index ? sort.descending ? 'descending' : 'ascending' : 'none'}><Button variant="ghost" className="px-0 h-auto text-xs" onClick={() => { setSort({ index, descending: sort?.index === index && !sort.descending }); setPage(0); }}>{column}<ArrowUpDown className="ml-1 h-3 w-3" /></Button></TableHead>)}</TableRow></TableHeader><TableBody>{sorted.slice(activePage * 50, (activePage + 1) * 50).map(row => <TableRow key={row.id}>{row.values.map((value, index) => <TableCell key={index} className="max-w-80 whitespace-normal break-words">{index === 0 && row.bookingId ? <Button variant="link" className="px-0" onClick={() => window.open(deskFormUrl(window.location.pathname, { form: row.bookingId || '' }), '_blank', 'noopener')}>{value}</Button> : value === null || value === '' ? '—' : value}</TableCell>)}</TableRow>)}</TableBody></Table>{!sorted.length && <p className="py-10 text-center text-muted-foreground">No matching records.</p>}</div>
      <div className="management-table-footer flex flex-wrap items-center justify-between gap-2"><span>{sorted.length} result{sorted.length === 1 ? '' : 's'} · all matching rows included in export</span><div className="flex items-center gap-2"><Button variant="outline" size="icon" aria-label="Previous report page" disabled={activePage === 0} onClick={() => setPage(activePage - 1)}><ChevronLeft className="h-4 w-4" /></Button><span>Page {activePage + 1} of {pages}</span><Button variant="outline" size="icon" aria-label="Next report page" disabled={activePage >= pages - 1} onClick={() => setPage(activePage + 1)}><ChevronRight className="h-4 w-4" /></Button></div></div>
    </>}
  </section>;
}