import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableHeader, TableHead, TableRow, TableBody, TableCell } from '@/components/ui/table';
import { activityProgress, type ActivityKind } from '@/lib/booking-management-overview';
import { DESK_SYNC_KEY, deskDate, deskFormUrl, type DeskReservation, type DeskLocation, type DeskCategory, type DeskVehicle } from '@/lib/reservation-desk';
import { nzTodayKey } from '@/lib/nz-date-time';
import { shiftSheetDate } from '@/lib/reservation-sheet-dates';
import ActivityProgress from './ActivityProgress';

export default function BookingDailyActivity({ userId, branches, vehicles, categories }: { userId: string; branches: DeskLocation[]; vehicles: DeskVehicle[]; categories: DeskCategory[] }) {
  const [params, setParams] = useSearchParams();
  const client = useQueryClient();
  const initial = params.get('activity-date') || nzTodayKey();
  const [from, setFrom] = useState(initial);
  const [to, setTo] = useState(initial);
  const [location, setLocation] = useState(params.get('activity-location') || '');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const focus = params.get('activity') === 'dropoffs' ? 'dropoffs' : 'pickups';
  const { data: rows = [], isLoading, isFetching, error } = useQuery({
    queryKey: ['booking-daily-activity', userId],
    queryFn: async () => {
      const result: DeskReservation[] = [];
      for (let offset = 0; ; offset += 500) {
        const response = await supabase.from('booking_reservations').select('*').order('pickup_at').order('id').range(offset, offset + 499);
        if (response.error) throw response.error;
        result.push(...response.data);
        if (response.data.length < 500) break;
      }
      return result;
    },
  });
  const refresh = () => client.invalidateQueries({ queryKey: ['booking-daily-activity', userId] });
  useEffect(() => {
    const sync = (event: StorageEvent) => { if (event.key === DESK_SYNC_KEY) client.invalidateQueries({ queryKey: ['booking-daily-activity', userId] }); };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [client, userId]);
  const valid = !!from && !!to && to >= from;
  const filtered = rows.filter(row => !category || row.category_id === category);
  const branch = (id: string) => branches.find(item => item.id === id)?.code || '—';
  const vehicle = (id: string | null) => vehicles.find(item => item.id === id);
  const move = (days: number) => { setFrom(shiftSheetDate(from, days)); setTo(shiftSheetDate(to, days)); };
  const open = (id: string) => window.open(deskFormUrl(window.location.pathname, { form: id }), '_blank', 'noopener');
  const list = (kind: ActivityKind) => {
    const progress = activityProgress(filtered, kind, from, to, location);
    const visible = (status === 'remaining' ? progress.remaining : status === 'completed' ? progress.completed : progress.rows).filter(row => [row.reservation_no, row.customer_first_name, row.customer_last_name, row.customer_phone, row.customer_mobile, row.agent_reference, vehicle(row.vehicle_id)?.rego].join(' ').toLowerCase().includes(search.toLowerCase()));
    return <section key={kind} id={`activity-${kind}`} className="mt-6" aria-label={kind === 'pickups' ? 'Pickup list' : 'Drop-off list'}>
      <div className="management-dashboard-subheading"><h2 className="text-base font-semibold">{kind === 'pickups' ? 'Pickup list' : 'Drop-off list'}</h2><Badge variant="outline">{visible.length} bookings</Badge></div>
      <ActivityProgress rows={progress.rows} kind={kind} from={from} to={to} />
      <div className="management-table management-table-frame overflow-x-auto bg-card mt-3"><Table><TableHeader><TableRow>{['Reservation', 'Reference', 'Status', 'Pickup', 'Pickup date / time', 'Drop-off', 'Return date / time', 'Category', 'Vehicle', 'Current location', 'Colour', 'Customer', 'Mobile', 'Flight', 'Notes'].map(label => <TableHead key={label} className="whitespace-nowrap">{label}</TableHead>)}</TableRow></TableHeader><TableBody>{visible.map(row => {
        const car = vehicle(row.vehicle_id);
        const done = progress.completed.some(item => item.id === row.id);
        return <TableRow key={row.id}>
          <TableCell><Button variant="link" className="px-0" onClick={() => open(row.id)}>{row.reservation_no}</Button></TableCell>
          <TableCell>{row.agent_reference || '—'}</TableCell><TableCell><Badge variant={done ? 'secondary' : 'outline'}>{row.status === 'on_hire' ? 'Hired' : row.status === 'returned' ? 'Returned' : 'Reservation'}</Badge>{row.source.startsWith('rcm-import-') && <span className="block text-xs text-muted-foreground">RCM copy</span>}</TableCell>
          <TableCell>{branch(row.pickup_location_id)}</TableCell><TableCell className="whitespace-nowrap">{deskDate(row.pickup_at)}</TableCell><TableCell>{branch(row.return_location_id)}</TableCell><TableCell className="whitespace-nowrap">{deskDate(row.return_at)}</TableCell>
          <TableCell className="min-w-36">{categories.find(item => item.id === row.category_id)?.name || '—'}</TableCell><TableCell className="min-w-32"><strong>{car?.rego || 'Unallocated'}</strong><span className="block text-xs text-muted-foreground">{[car?.make, car?.model].filter(Boolean).join(' ')}</span></TableCell><TableCell>{car?.branch || '—'}</TableCell><TableCell>{(car as typeof car & { details?: { colour?: string | null } })?.details?.colour || '—'}</TableCell>
          <TableCell className="min-w-36">{[row.customer_first_name, row.customer_last_name].filter(Boolean).join(' ') || '—'}</TableCell><TableCell>{row.customer_mobile || row.customer_phone || '—'}</TableCell><TableCell>{row.flight_number || '—'}</TableCell><TableCell className="min-w-52 max-w-80 whitespace-normal break-words">{row.notes || '—'}</TableCell>
        </TableRow>;
      })}</TableBody></Table>{!visible.length && <p className="py-8 text-center text-muted-foreground">No matching {kind === 'pickups' ? 'pickups' : 'drop-offs'}.</p>}</div>
    </section>;
  };
  return <div>
    <div className="management-toolbar flex flex-wrap items-end gap-3">
      <Button variant="outline" onClick={() => setParams({ view: 'overview' })}><ArrowLeft className="mr-2 h-4 w-4" />Dashboard</Button>
      <div><label htmlFor="activity-from" className="management-filter-label">From date</label><Input id="activity-from" type="date" value={from} onChange={e => setFrom(e.target.value)} /></div>
      <div><label htmlFor="activity-to" className="management-filter-label">To date</label><Input id="activity-to" type="date" value={to} min={from} onChange={e => setTo(e.target.value)} /></div>
      <div><label htmlFor="activity-location" className="management-filter-label">Location</label><select id="activity-location" className="management-native-select max-w-full" value={location} onChange={e => setLocation(e.target.value)}><option value="">All locations</option>{branches.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
      <div><label htmlFor="activity-category" className="management-filter-label">Category</label><select id="activity-category" className="management-native-select max-w-full" value={category} onChange={e => setCategory(e.target.value)}><option value="">All categories</option>{categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
      <div><label htmlFor="activity-status" className="management-filter-label">Progress</label><select id="activity-status" className="management-native-select" value={status} onChange={e => setStatus(e.target.value)}><option value="all">All bookings</option><option value="remaining">Remaining</option><option value="completed">Completed</option></select></div>
      <div><label htmlFor="activity-search" className="management-filter-label">Search</label><Input id="activity-search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Booking, customer or rego" /></div>
      <Button variant="outline" size="icon" aria-label="Refresh daily activity" disabled={isFetching} onClick={refresh}><RefreshCw className="h-4 w-4" /></Button>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 mt-3"><Button variant="outline" disabled={!valid} onClick={() => move(-1)}><ChevronLeft className="h-4 w-4 mr-1" />Previous day</Button><Button variant="ghost" onClick={() => { setFrom(nzTodayKey()); setTo(nzTodayKey()); }}>Today</Button><Button variant="outline" disabled={!valid} onClick={() => move(1)}>Next day<ChevronRight className="h-4 w-4 ml-1" /></Button></div>
    {!valid ? <p role="alert" className="mt-4 text-destructive">Choose a to date on or after the from date.</p> : isLoading ? <Skeleton className="h-64 mt-4" /> : error ? <div role="alert" className="management-alert mt-4">Daily activity could not be loaded.<Button variant="outline" onClick={refresh}>Try again</Button></div> : focus === 'dropoffs' ? <>{list('dropoffs')}{list('pickups')}</> : <>{list('pickups')}{list('dropoffs')}</>}
  </div>;
}