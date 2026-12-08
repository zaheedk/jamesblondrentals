import { useState } from 'react';
import { Car, CreditCard, Search, ChevronLeft, ChevronRight, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { allocationEligibility } from '@/lib/reservation-allocation';
import { deskDate, type DeskReservation, type DeskLocation, type DeskCategory } from '@/lib/reservation-desk';
import { localTime } from '@/lib/reservation-desk';

type Props = { rows: DeskReservation[]; locations: DeskLocation[]; categories: DeskCategory[]; zone: (id: string) => string; onReview: (row: DeskReservation) => void };
export default function ReservationAllocation({ rows, locations, categories, zone, onReview }: Props) {
  const [queue, setQueue] = useState('ready');
  const [filter, setFilter] = useState('');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(25);
  const [location, setLocation] = useState('');
  const [category, setCategory] = useState('');
  const [dateBasis, setDateBasis] = useState('entered');
  const [from, setFrom] = useState('');
  const [until, setUntil] = useState('');
  // The isolated desk has no verified online payment or booking-card read yet.
  // Keep unknown records separate, never promote them using their status alone.
  const ready = rows.filter(row => allocationEligibility(row) === 'ready');
  const unverified = rows.filter(row => allocationEligibility(row) === 'unverified');
  const result = (queue === 'ready' ? ready : unverified).filter(row => {
    const date = localTime(dateBasis === 'entered' ? row.created_at : row.pickup_at, zone(row.pickup_location_id)).slice(0, 10);
    return (!location || row.pickup_location_id === location) && (!category || row.category_id === category) && (!from || date >= from) && (!until || date <= until) && [row.reservation_no, row.agent_reference, row.customer_first_name, row.customer_last_name, row.agent_name].join(' ').toLowerCase().includes(filter.trim().toLowerCase());
  }).sort((a, b) => a.pickup_at.localeCompare(b.pickup_at));
  const currentPage = Math.min(page, Math.max(0, Math.ceil(result.length / size) - 1));
  return <section className="space-y-4">
    <div className="flex flex-wrap justify-between gap-3 items-center border-b pb-4"><div><h2 className="text-lg font-semibold flex items-center gap-2"><Car className="h-5 w-5 text-primary" />Allocate reservation</h2></div><Badge variant="outline"><ShieldCheck className="h-3.5 w-3.5 mr-1.5" />Payment connection pending</Badge></div>
    <Tabs value={queue} onValueChange={value => { setQueue(value); setPage(0); }}><TabsList className="management-workspace-tabs h-auto flex flex-wrap justify-start rounded-none border p-0"><TabsTrigger className="h-10 px-4" value="ready">Ready to allocate <Badge variant="secondary" className="ml-2">{ready.length}</Badge></TabsTrigger><TabsTrigger className="h-10 px-4" value="unverified">Awaiting verification <Badge variant="outline" className="ml-2">{unverified.length}</Badge></TabsTrigger></TabsList></Tabs>
    <div className="management-toolbar grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <div className="space-y-1.5"><Label htmlFor="allocation-location" className="text-xs">Pickup location</Label><select id="allocation-location" className="management-native-select w-full" value={location} onChange={event => { setLocation(event.target.value); setPage(0); }}><option value="">All locations</option>{locations.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
      <div className="space-y-1.5"><Label htmlFor="allocation-category" className="text-xs">Category</Label><select id="allocation-category" className="management-native-select w-full" value={category} onChange={event => { setCategory(event.target.value); setPage(0); }}><option value="">All categories</option>{categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
      <div className="space-y-1.5"><Label htmlFor="allocation-basis" className="text-xs">Date basis</Label><select id="allocation-basis" className="management-native-select w-full" value={dateBasis} onChange={event => { setDateBasis(event.target.value); setPage(0); }}><option value="entered">Date entered</option><option value="pickup">Pickup date</option></select></div>
      <div className="space-y-1.5"><Label htmlFor="allocation-from" className="text-xs">From date</Label><Input id="allocation-from" type="date" value={from} onChange={event => { setFrom(event.target.value); setPage(0); }} /></div>
      <div className="space-y-1.5"><Label htmlFor="allocation-until" className="text-xs">To date</Label><Input id="allocation-until" type="date" min={from || undefined} value={until} onChange={event => { setUntil(event.target.value); setPage(0); }} /></div>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3"><label className="flex items-center gap-2 text-xs">Show<select aria-label="Allocation results per page" className="management-native-select" value={size} onChange={event => { setSize(Number(event.target.value)); setPage(0); }}>{[10,25,50,100].map(value => <option key={value} value={value}>{value}</option>)}</select></label><div className="relative w-full sm:w-64"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Filter allocation results" className="pl-9" placeholder="Filter bookings" value={filter} onChange={event => { setFilter(event.target.value); setPage(0); }} /></div></div>
    <div className="management-table management-table-frame bg-card overflow-hidden"><div className="overflow-x-auto"><Table className="min-w-[1350px]"><TableHeader><TableRow><TableHead>Reservation</TableHead><TableHead>Reference</TableHead><TableHead>Customer</TableHead><TableHead>Category</TableHead><TableHead>Pickup</TableHead><TableHead>Pickup date & time</TableHead><TableHead>Drop-off</TableHead><TableHead>Drop-off date & time</TableHead><TableHead>Entered</TableHead><TableHead>Agent</TableHead><TableHead>Online payment</TableHead><TableHead>Booking card</TableHead><TableHead>Actions</TableHead></TableRow></TableHeader><TableBody>{result.slice(currentPage * size, (currentPage + 1) * size).map(row => <TableRow key={row.id}>
      <TableCell><Button variant="link" size="sm" className="px-0 font-semibold" onClick={() => onReview(row)}>{row.reservation_no}</Button></TableCell><TableCell>{row.agent_reference || '—'}</TableCell><TableCell className="min-w-40 font-medium">{row.customer_first_name} {row.customer_last_name}</TableCell><TableCell>{categories.find(category => category.id === row.category_id)?.name || '—'}</TableCell><TableCell>{locations.find(location => location.id === row.pickup_location_id)?.code || '—'}</TableCell><TableCell className="whitespace-nowrap">{deskDate(row.pickup_at, zone(row.pickup_location_id))}</TableCell><TableCell>{locations.find(location => location.id === row.return_location_id)?.code || '—'}</TableCell><TableCell className="whitespace-nowrap">{deskDate(row.return_at, zone(row.return_location_id))}</TableCell><TableCell className="whitespace-nowrap">{deskDate(row.created_at, zone(row.pickup_location_id))}</TableCell><TableCell>{row.agent_name || '—'}</TableCell><TableCell><Badge variant="outline">Not verified</Badge></TableCell><TableCell><Badge variant="outline">Not verified</Badge></TableCell><TableCell><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => onReview(row)}>Review</Button><Button size="icon" variant="outline" disabled aria-label={'Charge card for ' + row.reservation_no} title="Verified booking card and staff payment connection required"><CreditCard className="h-4 w-4" /></Button></div></TableCell>
    </TableRow>)}</TableBody></Table></div>{!result.length && <div className="py-14 text-center px-5"><Car className="mx-auto h-8 w-8 mb-3 text-muted-foreground" /><p className="text-sm font-semibold">{queue === 'ready' ? 'No verified reservations ready to allocate' : 'No bookings awaiting verification'}</p>{queue === 'ready' && <p className="text-xs text-muted-foreground mt-2">Online payment and accepted-quote card status are not connected.</p>}</div>}<div className="management-table-footer"><p>{result.length ? currentPage * size + 1 : 0}–{Math.min((currentPage + 1) * size, result.length)} of {result.length}</p><div className="flex items-center gap-2"><Button variant="ghost" size="icon" aria-label="Previous allocation page" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}><ChevronLeft className="h-4 w-4" /></Button><p className="text-xs">Page {currentPage + 1}</p><Button variant="ghost" size="icon" aria-label="Next allocation page" disabled={(currentPage + 1) * size >= result.length} onClick={() => setPage(currentPage + 1)}><ChevronRight className="h-4 w-4" /></Button></div></div></div>
  </section>;
}