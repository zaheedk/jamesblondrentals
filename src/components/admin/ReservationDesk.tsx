import { useBookingStaff } from '@/hooks/use-booking-staff';
import { reservationViewMenu } from '../../../supabase/functions/_shared/booking-staff-policy';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { CalendarDays, ListFilter, Car, FileText, Plus, Search, RefreshCw, ChevronLeft, ChevronRight, History, Pencil, Loader2, Users } from 'lucide-react';
import ReservationDraftEditor from './ReservationDraftEditor';
import ReservationSheet, { SheetLegend, sheetLegend, type LegendKey } from './ReservationSheet';
import ReservationSearchResults from './ReservationSearchResults';
import ReservationAllocation from './ReservationAllocation';
import { hasReservationSearch, matchesReservationSearch, reservationSearchFields, type ReservationSearch } from '@/lib/reservation-search';
import { deskStatuses, deskDate, localTime, instant, draftVehicles, categoryMatches, DESK_SYNC_KEY, openDeskFormWindow, deskFormPreset, rememberBookingWindowSize, type DeskReservation, type DeskLocation, type DeskCategory, type DeskVehicle } from '@/lib/reservation-desk';
import type { Tables } from '@/integrations/supabase/types';
import type { RcmFinancial } from '@/lib/reservation-pricing';
import { useSystemParams } from '@/lib/system-parameters';
import { reservationSheetDays, shiftSheetDate, sheetDefaultWindow } from '@/lib/reservation-sheet-dates';

type Props = { userId: string; locations: DeskLocation[]; categories: DeskCategory[]; vehicles: DeskVehicle[]; search: ReservationSearch; onSearch: (search: ReservationSearch) => void; onQuickSearch: () => void };
const views = [{ id: 'enquiry', label: 'Enquiry & update', icon: Search }, { id: 'sheet', label: 'Reservation sheet', icon: CalendarDays }, { id: 'unallocated', label: 'Allocate reservation', icon: Users }, { id: 'quotes', label: 'Quotation drafts', icon: FileText }, { id: 'vehicle-check', label: 'Draft vehicle check', icon: Car }];
const day = () => localTime(new Date().toISOString()).slice(0, 10);
function daysFrom(date: string, length = 14) { return Array.from({ length }, (_,i) => { const d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + i); return d.toISOString().slice(0,10); }); }

function DraftHistory({ entry, onClose }: { entry: DeskReservation; onClose: () => void }) {
  const { data, isLoading, error } = useQuery({ queryKey: ['reservation-history', entry.id, entry.revision], queryFn: async () => {
    const r = await supabase.from('booking_reservation_history').select('*').eq('reservation_id', entry.id).order('created_at', { ascending: false }).limit(100);
    if (r.error) throw r.error; return r.data;
  } });
  return <Dialog open onOpenChange={o => { if (!o) onClose(); }}><DialogContent className="management-theme max-w-xl max-h-[85dvh] overflow-y-auto"><DialogHeader><DialogTitle>Draft history</DialogTitle><DialogDescription>{entry.reservation_no}</DialogDescription></DialogHeader>{isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : error ? <p role="alert" className="text-destructive">{error.message}</p> : <ol className="divide-y">{data?.map(r => <li key={r.id} className="py-4 space-y-1"><p className="font-medium capitalize">{r.action}</p><p className="text-sm">{deskDate(r.created_at)}</p><p className="text-xs text-muted-foreground break-all">Staff: {r.changed_by || 'Not recorded'}</p></li>)}</ol>}</DialogContent></Dialog>;
}
export default function ReservationDesk({ userId, locations, categories, vehicles, search, onSearch, onQuickSearch }: Props) {
  const access = useBookingStaff();
  const allowedViews = views.filter(v => access.menu(reservationViewMenu[v.id]));
  const client = useQueryClient(); const [params, setParams] = useSearchParams();
  const view = params.get('desk') || allowedViews[0]?.id || 'enquiry';
  const location = params.get('desk-location') || ''; const category = params.get('desk-category') || ''; const query = params.get('desk-search') || ''; const status = params.get('desk-status') || 'all';
  const sysParams = useSystemParams().data; const sheetPast = Number(sysParams?.sheet_days_before ?? 3); const sheetFuture = Number(sysParams?.sheet_days_after ?? 35);
  const start = params.get('desk-from') || (view === 'sheet' ? sheetDefaultWindow(day(), sheetPast, sheetFuture).from : day()); const finish = params.get('desk-until') || (view === 'sheet' ? sheetDefaultWindow(day(), sheetPast, sheetFuture).to : daysFrom(start, 14).at(-1) || start);
  const dateBasis = params.get('desk-basis') || 'pickup'; const page = Number(params.get('desk-page') || 0);
  const set = (key: string, value: string) => setParams(p => { const n = new URLSearchParams(p); if (value) n.set(key, value); else n.delete(key); if (key !== 'desk-page') n.delete('desk-page'); return n; });
  const [history, setHistory] = useState<DeskReservation | null>(null);
  const [shown, setShown] = useState<Record<string, boolean>>(() => Object.fromEntries(sheetLegend.map(l => [l.key, true])));
  const onShown = (key: LegendKey, value: boolean) => setShown(s => ({ ...s, [key]: value }));
  const [checkStart, setCheckStart] = useState(start + 'T09:00'); const [checkEnd, setCheckEnd] = useState(finish + 'T09:00');
  const { data, isLoading, error, isFetching } = useQuery({ queryKey: ['reservation-desk', userId], queryFn: async () => {
    const bookings = async () => {
      const rows: DeskReservation[] = [];
      for (let offset = 0; ; offset += 500) {
        const r = await supabase.from('booking_reservations').select('*').order('pickup_at').order('id').range(offset,offset+499);
        if (r.error) throw r.error; rows.push(...r.data); if (r.data.length < 500) break;
      }
      return rows;
    };
    const [rows, s, c] = await Promise.all([bookings(), supabase.from('booking_location_settings').select('*'), supabase.from('booking_system_setup').select('name').eq('kind', 'country').eq('active', true).order('name')]);
    if (s.error) throw s.error; if (c.error) throw c.error;
    return { rows, settings: s.data, countries: c.data.map(country => country.name) };
  } });
  // A booking form lives in its own window, so a save there has to refresh this one.
  useEffect(() => {
    const sync = (e: StorageEvent) => { if (e.key === DESK_SYNC_KEY) client.invalidateQueries({ queryKey: ['reservation-desk', userId] }); };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [client, userId]);
  const isFormWindow = !!params.get('desk-form');
  useEffect(() => {
    if (!isFormWindow) return;
    return rememberBookingWindowSize(userId);
  }, [isFormWindow, userId]);
  const rows = data?.rows || []; const settings = data?.settings || [];
  const zone = (id: string) => settings.find(s => s.location_id === id)?.timezone || 'Pacific/Auckland';
  const searching = view === 'enquiry' && hasReservationSearch(search);
  const filtered = rows.filter(r => {
    if (searching) return matchesReservationSearch(r, search, vehicles);
    if (view === 'unallocated' && (r.vehicle_id || !['reservation', 'quotation'].includes(r.status))) return false;
    if (view === 'quotes' && r.status !== 'quotation') return false;
    if (query.trim()) {
      const rego = vehicles.find(v => v.id === r.vehicle_id)?.rego;
      return [r.reservation_no, r.customer_first_name, r.customer_last_name, r.customer_email, r.customer_phone, r.customer_mobile, r.agent_name, r.agent_reference, rego].join(' ').toLowerCase().includes(query.trim().toLowerCase());
    }
    const date = localTime(dateBasis === 'entered' ? r.created_at : r.pickup_at, zone(r.pickup_location_id)).slice(0,10);
    return (!location || r.pickup_location_id === location) && (!category || r.category_id === category) && (status === 'all' || status === r.status) && date >= start && date <= finish;
  });
  const create = (type: 'reservation' | 'quotation', preset?: Partial<DeskReservation>) => {
    if (!access.menu(type === 'quotation' ? 'reservation:new-quotation' : 'reservation:quick-reservation')) return;
    openDeskFormWindow(window.location.pathname, { form: 'new', kind: type, vehicle: preset?.vehicle_id || undefined, category: preset?.category_id || undefined, location: preset?.pickup_location_id || undefined, pickup: preset?.pickup_at || undefined, back: preset?.return_at || undefined }, userId);
  };
  const edit = (r: DeskReservation) => { openDeskFormWindow(window.location.pathname, { form: r.id }, userId); };
  const refresh = () => client.invalidateQueries({ queryKey: ['reservation-desk', userId] });
  const option = (label: string, key: string, value: string, list: { value: string; label: string }[]) => <div className="min-w-0 space-y-2"><Label htmlFor={key}>{label}</Label><Select value={value || 'all'} onValueChange={v => set(key,v === 'all' ? '' : v)}><SelectTrigger id={key} className="min-w-0"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All {label.toLowerCase()}s</SelectItem>{list.map(x => <SelectItem key={x.value} value={x.value}>{x.label}</SelectItem>)}</SelectContent></Select></div>;
  const sheetDays = useMemo(() => reservationSheetDays(start, finish), [start, finish]);
  const moveSheet = (nextStart: string) => setParams(p => {
    const n = new URLSearchParams(p);
    n.set('desk-from', nextStart);
    n.set('desk-until', shiftSheetDate(nextStart, Math.max(0, sheetDays.length - 1)));
    n.delete('desk-page');
    return n;
  });
  // "Today" returns to the standing window: three days behind, thirty-five ahead.
  const resetSheet = () => setParams(p => {
    const n = new URLSearchParams(p);
    const w = sheetDefaultWindow(day(), sheetPast, sheetFuture);
    n.set('desk-from', w.from);
    n.set('desk-until', w.to);
    n.delete('desk-page');
    return n;
  });
  let checks: DeskVehicle[] = []; let checkError = '';
  if (view === 'vehicle-check' && location && category) {
    const l = locations.find(l => l.id === location); const c = categories.find(c => c.id === category);
    try { if (l && c) { const a = instant(checkStart, zone(location)); const b = instant(checkEnd, zone(location)); if (b <= a) throw new Error('Return must be after pickup'); checks = draftVehicles(vehicles, rows, c, l, location, a, b, undefined, Math.max(0,...settings.map(s => s.turnaround_hours || 0))); } } catch (e) { checkError = e instanceof Error ? e.message : 'Check dates'; }
  }
  const unallocated = rows.filter(r => r.status === 'reservation' && !r.vehicle_id && (!category || category === r.category_id));
  // A booking form opened in its own window renders only that form.
  const form = params.get('desk-form');
  const formEntry = useMemo(() => {
    if (!form) return undefined;
    if (form === 'new') return deskFormPreset(params);
    return rows.find(r => r.id === form);
  }, [form, params, rows]);
  // Saved RCM charges are read for the one booking being opened, never for the whole list.
  const financialNo = form && form !== 'new' ? formEntry?.reservation_no || '' : '';
  const financial = useQuery({ queryKey: ['reservation-desk-financial', userId, financialNo], enabled: !!financialNo, queryFn: async (): Promise<RcmFinancial | null> => {
    const r = await supabase.from('booking_rcm_financials').select('*').eq('reservation_no', financialNo).maybeSingle();
    if (r.error) throw r.error; return r.data;
  } });
  if ((form === 'new' ? !access.menu(params.get('kind') === 'quotation' ? 'reservation:new-quotation' : 'reservation:quick-reservation') : form ? !access.menu('reservation:enquiry') : !access.menu(reservationViewMenu[view || 'enquiry']))) return <div role="alert" className="management-alert">Reservation access is restricted.</div>;
  if (form) return <section className="space-y-4">
    {financialNo && financial.isLoading ? <Loader2 className="h-6 w-6 animate-spin" /> : financial.error ? <div role="alert" className="border p-5 text-destructive">Saved charges could not be loaded. {financial.error.message}<Button variant="outline" className="ml-3" onClick={() => void financial.refetch()}>Try again</Button></div> : formEntry
      ? <ReservationDraftEditor entry={formEntry} kind={formEntry.status === 'quotation' ? 'quotation' : 'reservation'} locations={locations} categories={categories} vehicles={vehicles} reservations={rows} settings={settings} countries={data?.countries || []} financial={financial.data ?? null} onClose={() => window.close()} onSaved={() => refresh()} />
      : isLoading ? <Loader2 className="h-6 w-6 animate-spin" /> : <div role="alert" className="border p-5 text-destructive">This booking could not be found. <Button variant="outline" className="ml-3" onClick={() => setParams({ view: 'reservations' })}>Back to Reservations</Button></div>}
  </section>;
  return <section className={view === 'sheet' ? 'space-y-2 [&_.management-toolbar]:p-2 [&_.management-toolbar]:gap-2 [&_.management-toolbar_.space-y-2]:space-y-1 [&_.management-toolbar_input]:h-8 [&_.management-toolbar_button]:h-8' : 'space-y-4'}>
    {view !== 'sheet' && <div className="management-commandbar"><div className="flex gap-2 flex-wrap"><Badge variant="secondary">RCM charges · draft estimates</Badge></div><div className="flex gap-2 flex-wrap"><Button variant="outline" size="icon" title="Refresh drafts" aria-label="Refresh drafts" disabled={isFetching} onClick={refresh}><RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} /></Button>{access.menu('reservation:new-quotation') && <Button variant="outline" size="sm" disabled={!categories.length} onClick={() => create('quotation')}><FileText className="h-4 w-4 mr-2" />New quotation draft</Button>}{access.menu('reservation:quick-reservation') && <Button size="sm" disabled={!categories.length} onClick={() => create('reservation')}><Plus className="h-4 w-4 mr-2" />New reservation draft</Button>}</div></div>}
    {view !== 'sheet' && <Tabs value={view || 'enquiry'} onValueChange={v => { if (v === 'sheet') { const q = new URLSearchParams(params); q.set('desk','sheet'); window.open(`${window.location.pathname}?${q.toString()}`, '_blank', 'noopener'); return; } set('desk',v); }}><TabsList className="management-workspace-tabs flex flex-wrap h-auto justify-start border rounded-none p-0 gap-0">{allowedViews.map(v => <TabsTrigger key={v.id} value={v.id} className="h-10 px-4"><v.icon className="h-4 w-4 mr-2" />{v.label}</TabsTrigger>)}</TabsList></Tabs>}
    {!categories.length && access.allowed('categories') && <div className="border-l-4 border-primary bg-muted/30 p-4 flex flex-wrap justify-between gap-3 items-center"><p className="text-sm">No vehicle categories configured.</p><Button variant="outline" onClick={() => setParams({ view: 'categories' })}>Vehicle categories</Button></div>}
    {view === 'enquiry' && <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3"><div className="flex flex-wrap gap-2 items-center">{searching ? <><Badge variant="secondary">All dates · All locations · All statuses</Badge>{reservationSearchFields.filter(field => search[field.key]?.trim()).map(field => <Badge key={field.key} variant="outline" className="max-w-full break-all whitespace-normal">{field.label}: {search[field.key]}</Badge>)}</> : <span className="text-xs text-muted-foreground">Saved booking records</span>}</div><div className="flex gap-2">{searching && <Button variant="ghost" size="sm" onClick={() => onSearch({})}>Clear search</Button>}<Button variant="outline" size="sm" onClick={onQuickSearch}><Search className="mr-2 h-4 w-4" />Quick search</Button></div></div>}
    {!searching && view !== 'unallocated' && <div className="management-toolbar grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {option('Location','desk-location',location,locations.map(l => ({ value:l.id,label:l.name })))}{option('Category','desk-category',category,categories.map(c => ({ value:c.id,label:c.name })))}
      {view !== 'sheet' && view !== 'vehicle-check' && <><div className="space-y-2"><Label htmlFor="desk-search">Search</Label><Input id="desk-search" value={query} onChange={e => set('desk-search',e.target.value)} placeholder="Reference, surname, email or registration" /></div><div className="space-y-2"><Label htmlFor="desk-status">Status</Label><Select value={status} onValueChange={v => set('desk-status',v)}><SelectTrigger id="desk-status"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem>{Object.entries(deskStatuses).map(([key,label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}</SelectContent></Select></div></>}
      {view !== 'vehicle-check' && <><div className="space-y-2"><Label htmlFor="desk-from">From date</Label><Input id="desk-from" type="date" value={start} onChange={e => { const value = e.target.value || day(); if (view === 'sheet' && value > finish) moveSheet(value); else set('desk-from', value); }} /></div><div className="space-y-2"><Label htmlFor="desk-until">{view === 'sheet' ? 'To date' : 'Until date'}</Label><Input id="desk-until" type="date" min={view === 'sheet' ? start : undefined} value={finish} onChange={e => set('desk-until',e.target.value)} /></div>{view !== 'sheet' && <div className="space-y-2"><Label htmlFor="desk-basis">Date basis</Label><Select value={dateBasis} onValueChange={v => set('desk-basis',v)}><SelectTrigger id="desk-basis"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="pickup">Pickup date</SelectItem><SelectItem value="entered">Date entered</SelectItem></SelectContent></Select></div>}</>}
      {view === 'vehicle-check' && <><div className="space-y-2"><Label htmlFor="check-start">Pickup date & time</Label><Input id="check-start" type="datetime-local" value={checkStart} onChange={e => setCheckStart(e.target.value)} /></div><div className="space-y-2"><Label htmlFor="check-end">Return date & time</Label><Input id="check-end" type="datetime-local" value={checkEnd} onChange={e => setCheckEnd(e.target.value)} /></div></>}
    </div>}
    {isLoading ? <Loader2 className="h-6 w-6 animate-spin" /> : error ? <div role="alert" className="text-destructive border p-5">{error.message}<Button variant="outline" onClick={refresh} className="ml-3">Try again</Button></div> : view === 'unallocated' ? <ReservationAllocation rows={rows} locations={locations} categories={categories} zone={zone} onReview={edit} /> : view === 'sheet' ? <>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <SheetLegend shown={shown} onShown={onShown} />
          <p className="text-sm text-muted-foreground">{sheetDays.length} days · {start} – {finish}</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="text-[11px] text-muted-foreground">Empty day: new booking · Click booking: edit · Drag up/down: change vehicle</span>
          <div className="flex gap-1"><Button variant="outline" size="sm" onClick={resetSheet}>Today</Button><Button variant="outline" size="icon" aria-label="Previous fortnight" onClick={() => moveSheet(shiftSheetDate(start, -14))}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="icon" aria-label="Next fortnight" onClick={() => moveSheet(shiftSheetDate(start, 14))}><ChevronRight className="h-4 w-4" /></Button></div>
        </div>
      </div>
      {!sheetDays.length ? <p role="alert" className="text-destructive">Choose a to date on or after the from date.</p> : <ReservationSheet rows={rows} userId={userId} locations={locations} categories={category ? categories.filter(c => c.id === category) : categories} vehicles={vehicles.filter(v => !location || v.branch === locations.find(l => l.id === location)?.code)} days={sheetDays} shown={shown} onShown={onShown} turnaround={Math.max(0,...settings.map(s => s.turnaround_hours || 0))} onEdit={edit} onCreate={(v, d) => { if (!access.menu('reservation:quick-reservation')) return; const loc = locations.find(l => l.code === v.branch); const cat = categories.find(c => categoryMatches(v, c)); const tz = zone(loc?.id || ''); const next = daysFrom(d, 2)[1]; let pickup_at: string | undefined, return_at: string | undefined; try { pickup_at = instant(d + 'T09:00', tz); return_at = instant(next + 'T09:00', tz); } catch { /* staff can enter times */ } create('reservation', { status: 'reservation', vehicle_id: v.id, category_id: cat?.id, pickup_location_id: loc?.id, return_location_id: loc?.id, pickup_at, return_at }); }} />}
    </> : view === 'vehicle-check' ? <div className="space-y-4">{checkError && <p role="alert" className="text-destructive">{checkError}</p>}<p className="text-sm text-muted-foreground">{checks.length} vehicles without a draft conflict · {unallocated.length} unallocated drafts in selected categories</p><div className="management-table border rounded-md overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Registration</TableHead><TableHead>Vehicle</TableHead><TableHead>Category</TableHead><TableHead>Draft</TableHead></TableRow></TableHeader><TableBody>{checks.map(v => <TableRow key={v.id}><TableCell className="font-semibold">{v.rego}</TableCell><TableCell>{[v.make,v.model].join(' ')}</TableCell><TableCell>{v.category}</TableCell><TableCell>{access.menu('reservation:quick-reservation') && <Button variant="outline" size="sm" onClick={() => create('reservation',{ vehicle_id:v.id,category_id:category,pickup_location_id:location,return_location_id:location,pickup_at:instant(checkStart,zone(location)),return_at:instant(checkEnd,zone(location)) })}>Select vehicle</Button>}</TableCell></TableRow>)}</TableBody></Table>{!checks.length && <p className="text-muted-foreground text-center p-10">{!location || !category ? 'Choose a location and category.' : 'No vehicles match these draft dates.'}</p>}</div></div> : <>
      {query.trim() && <p className="text-xs text-muted-foreground">Search across all dates, locations and statuses</p>}
      <ReservationSearchResults key={JSON.stringify(search)} rows={filtered} locations={locations} categories={categories} vehicles={vehicles} zone={zone} onEdit={edit} onHistory={setHistory} />
    </>}
    {history && <DraftHistory entry={history} onClose={()=>setHistory(null)} />}
  </section>;
}