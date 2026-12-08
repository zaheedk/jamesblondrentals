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
import ReservationSheet from './ReservationSheet';
import { deskStatuses, deskDate, localTime, instant, draftVehicles, categoryMatches, DESK_SYNC_KEY, deskFormUrl, deskFormPreset, type DeskReservation, type DeskLocation, type DeskCategory, type DeskVehicle } from '@/lib/reservation-desk';
import type { Tables } from '@/integrations/supabase/types';
import { reservationSheetDays, shiftSheetDate } from '@/lib/reservation-sheet-dates';

type Props = { userId: string; locations: DeskLocation[]; categories: DeskCategory[]; vehicles: DeskVehicle[] };
const views = [{ id: 'enquiry', label: 'Enquiry & update', icon: Search }, { id: 'sheet', label: 'Reservation sheet', icon: CalendarDays }, { id: 'unallocated', label: 'Unallocated', icon: Users }, { id: 'quotes', label: 'Quotation drafts', icon: FileText }, { id: 'vehicle-check', label: 'Draft vehicle check', icon: Car }];
const day = () => localTime(new Date().toISOString()).slice(0, 10);
function daysFrom(date: string, length = 14) { return Array.from({ length }, (_,i) => { const d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + i); return d.toISOString().slice(0,10); }); }

function DraftHistory({ entry, onClose }: { entry: DeskReservation; onClose: () => void }) {
  const { data, isLoading, error } = useQuery({ queryKey: ['reservation-history', entry.id, entry.revision], queryFn: async () => {
    const r = await supabase.from('booking_reservation_history').select('*').eq('reservation_id', entry.id).order('created_at', { ascending: false }).limit(100);
    if (r.error) throw r.error; return r.data;
  } });
  return <Dialog open onOpenChange={o => { if (!o) onClose(); }}><DialogContent className="management-theme max-w-xl max-h-[85dvh] overflow-y-auto"><DialogHeader><DialogTitle>Draft history</DialogTitle><DialogDescription>{entry.reservation_no}</DialogDescription></DialogHeader>{isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : error ? <p role="alert" className="text-destructive">{error.message}</p> : <ol className="divide-y">{data?.map(r => <li key={r.id} className="py-4 space-y-1"><p className="font-medium capitalize">{r.action}</p><p className="text-sm">{deskDate(r.created_at)}</p><p className="text-xs text-muted-foreground break-all">Staff: {r.changed_by || 'Not recorded'}</p></li>)}</ol>}</DialogContent></Dialog>;
}
export default function ReservationDesk({ userId, locations, categories, vehicles }: Props) {
  const client = useQueryClient(); const [params, setParams] = useSearchParams();
  const view = views.some(v => v.id === params.get('desk')) ? params.get('desk') : 'enquiry';
  const location = params.get('desk-location') || ''; const category = params.get('desk-category') || ''; const query = params.get('desk-search') || ''; const status = params.get('desk-status') || 'all';
  const start = params.get('desk-from') || day(); const finish = params.get('desk-until') || daysFrom(start, view === 'sheet' ? 35 : 14).at(-1) || start;
  const dateBasis = params.get('desk-basis') || 'pickup'; const page = Number(params.get('desk-page') || 0);
  const set = (key: string, value: string) => setParams(p => { const n = new URLSearchParams(p); if (value) n.set(key, value); else n.delete(key); if (key !== 'desk-page') n.delete('desk-page'); return n; });
  const [history, setHistory] = useState<DeskReservation | null>(null);
  const [checkStart, setCheckStart] = useState(start + 'T09:00'); const [checkEnd, setCheckEnd] = useState(finish + 'T09:00');
  const { data, isLoading, error, isFetching } = useQuery({ queryKey: ['reservation-desk', userId], queryFn: async () => {
    const rows: DeskReservation[] = [];
    for (let offset = 0; ; offset += 500) {
      const r = await supabase.from('booking_reservations').select('*').order('pickup_at').order('id').range(offset,offset+499);
      if (r.error) throw r.error; rows.push(...r.data); if (r.data.length < 500) break;
    }
    const s = await supabase.from('booking_location_settings').select('*'); if (s.error) throw s.error;
    return { rows, settings: s.data };
  } });
  // A booking form lives in its own window, so a save there has to refresh this one.
  useEffect(() => {
    const sync = (e: StorageEvent) => { if (e.key === DESK_SYNC_KEY) client.invalidateQueries({ queryKey: ['reservation-desk', userId] }); };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [client, userId]);
  const rows = data?.rows || []; const settings = data?.settings || [];
  const zone = (id: string) => settings.find(s => s.location_id === id)?.timezone || 'Pacific/Auckland';
  const filtered = rows.filter(r => {
    if (view === 'unallocated' && (r.vehicle_id || r.status !== 'reservation')) return false;
    if (view === 'quotes' && r.status !== 'quotation') return false;
    if (query.trim()) {
      const rego = vehicles.find(v => v.id === r.vehicle_id)?.rego;
      return [r.reservation_no, r.customer_first_name, r.customer_last_name, r.customer_email, r.customer_phone, r.agent_name, r.agent_reference, rego].join(' ').toLowerCase().includes(query.trim().toLowerCase());
    }
    const date = localTime(dateBasis === 'entered' ? r.created_at : r.pickup_at, zone(r.pickup_location_id)).slice(0,10);
    return (!location || r.pickup_location_id === location) && (!category || r.category_id === category) && (status === 'all' || status === r.status) && date >= start && date <= finish;
  });
  const create = (type: 'reservation' | 'quotation', preset?: Partial<DeskReservation>) => {
    window.open(deskFormUrl(window.location.pathname, { form: 'new', kind: type, vehicle: preset?.vehicle_id || undefined, category: preset?.category_id || undefined, location: preset?.pickup_location_id || undefined, pickup: preset?.pickup_at || undefined, back: preset?.return_at || undefined }), '_blank', 'noopener');
  };
  const edit = (r: DeskReservation) => { window.open(deskFormUrl(window.location.pathname, { form: r.id }), '_blank', 'noopener'); };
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
  if (form) return <section className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex gap-2 flex-wrap"><Badge variant="outline">Independent draft desk</Badge><Badge variant="secondary">Unpriced</Badge></div><Button variant="outline" onClick={() => window.close()}>Close window</Button></div>
    {formEntry
      ? <ReservationDraftEditor presentation="page" entry={formEntry} kind={formEntry.status === 'quotation' ? 'quotation' : 'reservation'} locations={locations} categories={categories} vehicles={vehicles} reservations={rows} settings={settings} onClose={() => window.close()} onSaved={() => refresh()} />
      : isLoading ? <Loader2 className="h-6 w-6 animate-spin" /> : <div role="alert" className="border p-5 text-destructive">This booking could not be found. <Button variant="outline" className="ml-3" onClick={() => setParams({ view: 'reservations' })}>Back to Reservations</Button></div>}
  </section>;
  return <section className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex gap-2 flex-wrap"><Badge variant="outline">Independent draft desk</Badge><Badge variant="secondary">Unpriced</Badge></div><div className="flex gap-2 flex-wrap"><Button variant="outline" size="icon" title="Refresh drafts" aria-label="Refresh drafts" disabled={isFetching} onClick={refresh}><RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} /></Button><Button variant="outline" disabled={!categories.length} onClick={() => create('quotation')}><FileText className="h-4 w-4 mr-2" />New quotation draft</Button><Button disabled={!categories.length} onClick={() => create('reservation')}><Plus className="h-4 w-4 mr-2" />New reservation draft</Button></div></div>
    <Tabs value={view || 'enquiry'} onValueChange={v => { if (v === 'sheet') { const q = new URLSearchParams(params); q.set('desk','sheet'); window.open(`${window.location.pathname}?${q.toString()}`, '_blank', 'noopener'); return; } set('desk',v); }}><TabsList className="flex flex-wrap h-auto justify-start bg-transparent border-b rounded-none p-0 pb-2 gap-1">{views.map(v => <TabsTrigger key={v.id} value={v.id}><v.icon className="h-4 w-4 mr-2" />{v.label}</TabsTrigger>)}</TabsList></Tabs>
    {!categories.length && <div className="border-l-4 border-primary bg-muted/30 p-4 flex flex-wrap justify-between gap-3 items-center"><p className="text-sm">No vehicle categories configured.</p><Button variant="outline" onClick={() => setParams({ view: 'categories' })}>Vehicle categories</Button></div>}
    <div className="management-toolbar grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {option('Location','desk-location',location,locations.map(l => ({ value:l.id,label:l.name })))}{option('Category','desk-category',category,categories.map(c => ({ value:c.id,label:c.name })))}
      {view !== 'sheet' && view !== 'vehicle-check' && <><div className="space-y-2"><Label htmlFor="desk-search">Search</Label><Input id="desk-search" value={query} onChange={e => set('desk-search',e.target.value)} placeholder="Reference, surname, email or registration" /></div><div className="space-y-2"><Label htmlFor="desk-status">Status</Label><Select value={status} onValueChange={v => set('desk-status',v)}><SelectTrigger id="desk-status"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem>{Object.entries(deskStatuses).map(([key,label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}</SelectContent></Select></div></>}
      {view !== 'vehicle-check' && <><div className="space-y-2"><Label htmlFor="desk-from">From date</Label><Input id="desk-from" type="date" value={start} onChange={e => { const value = e.target.value || day(); if (view === 'sheet' && value > finish) moveSheet(value); else set('desk-from', value); }} /></div><div className="space-y-2"><Label htmlFor="desk-until">{view === 'sheet' ? 'To date' : 'Until date'}</Label><Input id="desk-until" type="date" min={view === 'sheet' ? start : undefined} value={finish} onChange={e => set('desk-until',e.target.value)} /></div>{view !== 'sheet' && <div className="space-y-2"><Label htmlFor="desk-basis">Date basis</Label><Select value={dateBasis} onValueChange={v => set('desk-basis',v)}><SelectTrigger id="desk-basis"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="pickup">Pickup date</SelectItem><SelectItem value="entered">Date entered</SelectItem></SelectContent></Select></div>}</>}
      {view === 'vehicle-check' && <><div className="space-y-2"><Label htmlFor="check-start">Pickup date & time</Label><Input id="check-start" type="datetime-local" value={checkStart} onChange={e => setCheckStart(e.target.value)} /></div><div className="space-y-2"><Label htmlFor="check-end">Return date & time</Label><Input id="check-end" type="datetime-local" value={checkEnd} onChange={e => setCheckEnd(e.target.value)} /></div></>}
    </div>
    {isLoading ? <Loader2 className="h-6 w-6 animate-spin" /> : error ? <div role="alert" className="text-destructive border p-5">{error.message}<Button variant="outline" onClick={refresh} className="ml-3">Try again</Button></div> : view === 'sheet' ? <>
      <div className="flex flex-wrap gap-2 justify-between items-center"><p className="text-sm text-muted-foreground">{sheetDays.length} days · {start} – {finish}</p><div className="flex gap-1"><Button variant="outline" size="sm" onClick={() => moveSheet(day())}>Today</Button><Button variant="outline" size="icon" aria-label="Previous fortnight" onClick={() => moveSheet(shiftSheetDate(start, -14))}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="icon" aria-label="Next fortnight" onClick={() => moveSheet(shiftSheetDate(start, 14))}><ChevronRight className="h-4 w-4" /></Button></div></div>
      {!sheetDays.length ? <p role="alert" className="text-destructive">Choose a to date on or after the from date.</p> : <ReservationSheet rows={rows} userId={userId} locations={locations} categories={category ? categories.filter(c => c.id === category) : categories} vehicles={vehicles.filter(v => !location || v.branch === locations.find(l => l.id === location)?.code)} days={sheetDays} turnaround={Math.max(0,...settings.map(s => s.turnaround_hours || 0))} onEdit={edit} onCreate={(v, d) => { const loc = locations.find(l => l.code === v.branch); const cat = categories.find(c => categoryMatches(v, c)); const tz = zone(loc?.id || ''); const next = daysFrom(d, 2)[1]; let pickup_at: string | undefined, return_at: string | undefined; try { pickup_at = instant(d + 'T09:00', tz); return_at = instant(next + 'T09:00', tz); } catch { /* staff can enter times */ } create('reservation', { status: 'reservation', vehicle_id: v.id, category_id: cat?.id, pickup_location_id: loc?.id, return_location_id: loc?.id, pickup_at, return_at }); }} />}
    </> : view === 'vehicle-check' ? <div className="space-y-4">{checkError && <p role="alert" className="text-destructive">{checkError}</p>}<p className="text-sm text-muted-foreground">{checks.length} vehicles without a draft conflict · {unallocated.length} unallocated drafts in selected categories</p><div className="management-table border rounded-md overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Registration</TableHead><TableHead>Vehicle</TableHead><TableHead>Category</TableHead><TableHead>Draft</TableHead></TableRow></TableHeader><TableBody>{checks.map(v => <TableRow key={v.id}><TableCell className="font-semibold">{v.rego}</TableCell><TableCell>{[v.make,v.model].join(' ')}</TableCell><TableCell>{v.category}</TableCell><TableCell><Button variant="outline" size="sm" onClick={() => create('reservation',{ vehicle_id:v.id,category_id:category,pickup_location_id:location,return_location_id:location,pickup_at:instant(checkStart,zone(location)),return_at:instant(checkEnd,zone(location)) })}>Select vehicle</Button></TableCell></TableRow>)}</TableBody></Table>{!checks.length && <p className="text-muted-foreground text-center p-10">{!location || !category ? 'Choose a location and category.' : 'No vehicles match these draft dates.'}</p>}</div></div> : <>
      {query.trim() && <p className="text-xs text-muted-foreground">Search across all dates, locations and statuses</p>}
      <div className="management-table border rounded-md bg-card overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Draft reference</TableHead><TableHead>Customer</TableHead><TableHead>Pickup / return</TableHead><TableHead>Category / vehicle</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader><TableBody>{filtered.slice(page*25,page*25+25).map(r => <TableRow key={r.id}><TableCell><Button variant="link" className="px-0" onClick={() => edit(r)}>{r.reservation_no}</Button>{r.agent_reference && <span className="block text-xs text-muted-foreground">Agent: {r.agent_reference}</span>}</TableCell><TableCell className="min-w-40"><span className="font-medium">{r.customer_first_name} {r.customer_last_name}</span><span className="block text-xs text-muted-foreground break-all">{r.customer_email || r.customer_phone || '—'}</span></TableCell><TableCell className="min-w-52"><p className="text-xs">{locations.find(l=>l.id===r.pickup_location_id)?.code} · {deskDate(r.pickup_at,zone(r.pickup_location_id))}</p><p className="text-xs mt-1 text-muted-foreground">{locations.find(l=>l.id===r.return_location_id)?.code} · {deskDate(r.return_at,zone(r.return_location_id))}</p></TableCell><TableCell><p className="text-sm">{categories.find(c=>c.id===r.category_id)?.name || '—'}</p><span className="text-xs text-muted-foreground">{vehicles.find(v=>v.id===r.vehicle_id)?.rego || (r.status==='quotation' ? 'No allocation' : 'Unallocated')}</span></TableCell><TableCell><Badge variant={r.status==='cancelled'?'destructive':'outline'}>{deskStatuses[r.status as keyof typeof deskStatuses] || r.status}</Badge></TableCell><TableCell><div className="flex gap-1 justify-end"><Button variant="ghost" size="icon" aria-label={'Edit '+r.reservation_no} onClick={()=>edit(r)}><Pencil className="h-4 w-4" /></Button><Button variant="ghost" size="icon" aria-label={'History '+r.reservation_no} onClick={()=>setHistory(r)}><History className="h-4 w-4" /></Button></div></TableCell></TableRow>)}</TableBody></Table>{!filtered.length && <p className="text-center text-muted-foreground py-12">No drafts found.</p>}<div className="management-table-footer"><span>{filtered.length} drafts</span><div className="flex gap-1"><Button variant="ghost" size="icon" aria-label="Previous page" disabled={page<=0} onClick={()=>set('desk-page',String(page-1))}><ChevronLeft className="h-4 w-4" /></Button><Button variant="ghost" size="icon" aria-label="Next page" disabled={(page+1)*25>=filtered.length} onClick={()=>set('desk-page',String(page+1))}><ChevronRight className="h-4 w-4" /></Button></div></div></div>
    </>}
    {history && <DraftHistory entry={history} onClose={()=>setHistory(null)} />}
  </section>;
}