import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Table, TableHeader, TableHead, TableRow, TableBody, TableCell } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, ArrowUpRight, Plus, Pencil, Settings2, CalendarRange, CreditCard, ListFilter, Building2, MapPin, Tags, RefreshCw, Search } from 'lucide-react';
import { systemSetupModules, setupModule, rateCoverage, type SetupConfigRecord } from '@/lib/booking-system-setup';
import SystemSetupEditor from './SystemSetupEditor';
const futureGroups = [
 { label: 'Pricing extensions', items: 'Rate discounts · Insurance · Hourly / part-day / weekend rates · Agency rates' },
 { label: 'Documents & communication', items: 'Agreement templates · System emails · Attachments · Broadcasts · Email history' },
 { label: 'Administration & integrations', items: 'Users & permissions · Agencies · System parameters · Workflows · Custom fields · Sales budgets · ID checks · SMS · Email servers · Payment gateway' },
];
export default function BookingSystemSetup({ userId, selected, onSelect }: { userId: string; selected: string | null; onSelect: (key: string | null) => void }) {
 const client = useQueryClient(); const module = selected ? setupModule(selected) : undefined;
 const [search, setSearch] = useState(''); const [location, setLocation] = useState('all'); const [status, setStatus] = useState('active');
 const [editing, setEditing] = useState<SetupConfigRecord | null | undefined>();
 const { data, isLoading, error } = useQuery({ queryKey: ['booking-system-setup', userId], queryFn: async () => {
  const records: SetupConfigRecord[] = [];
  for (let offset = 0; ; offset += 500) {
   const r = await supabase.from('booking_system_setup').select('*').order('kind').order('name').order('id').range(offset, offset + 499); if (r.error) throw r.error;
   records.push(...r.data.map(x => ({ ...x, data: x.data && typeof x.data === 'object' && !Array.isArray(x.data) ? x.data as Record<string, unknown> : {} }))); if (r.data.length < 500) break;
  }
  const [l,c,t] = await Promise.all([supabase.from('branches').select('id,code,name').order('name'),supabase.from('vehicle_categories').select('id,code,name').order('name'),supabase.from('booking_category_types').select('id,name').order('name')]);
  for (const r of [l,c,t]) if (r.error) throw r.error;
  return { records, locations: l.data || [], categories: c.data || [], types: t.data || [] };
 } });
 const refresh = () => { client.invalidateQueries({ queryKey: ['booking-system-setup', userId] }); client.invalidateQueries({ queryKey: ['system-setup-history', userId] }); };
 const choose = (key: string | null) => { setSearch(''); setLocation('all'); setStatus('active'); setEditing(undefined); onSelect(key); };
 if (isLoading) return <Skeleton className="h-72 w-full"/>;
 if (error || !data) return <div role="alert" className="border rounded-md p-5"><p className="text-destructive">System setup could not be loaded. {error?.message}</p><Button variant="outline" className="mt-3" onClick={refresh}>Try again</Button></div>;
 const records = data.records; const coverage = rateCoverage(records);
 const label = (id: unknown, type: 'location' | 'category' | 'record') => { if (!id) return type === 'record' ? 'Default' : 'All'; return (type === 'location' ? data.locations : type === 'category' ? data.categories : records).find(r => r.id === id)?.name || 'Missing record'; };
 const summary = (r: SetupConfigRecord) => {
  const d = r.data;
  if (r.kind === 'season') return `${d.start_date} → ${d.end_date}`;
  if (r.kind === 'rate_band') return `${d.from_day} – ${Number(d.to_day) === 0 ? 'or more' : d.to_day} days`;
  if (r.kind === 'rate') return `${label(d.category_id,'category')} · ${label(d.season_id,'record')} · ${label(d.band_id,'record')} · ${new Intl.NumberFormat('en-NZ',{ style:'currency',currency:'NZD' }).format(Number(d.daily_rate))}/day`;
  if (r.kind === 'extra_fee') return `${d.fee_type} · ${d.fee_type === 'Percentage' ? d.rate + '%' : '$' + Number(d.rate).toFixed(2)}${d.bond ? ' · Bond' : ''}`;
  if (r.kind === 'mileage') return `${d.included_km === 0 ? 'Unlimited' : d.included_km + ' km/day'} · $${Number(d.additional_per_km).toFixed(2)}/extra km`;
  if (r.kind === 'state') return String(d.country);
  if (r.kind === 'referral') return [d.contact_person,d.email].filter(Boolean).join(' · ') || '—';
  if (r.kind === 'card_type') return `${d.digits} digits${d.online ? ' · Online' : ''}`;
  if (r.kind === 'tender') return [d.on_account ? 'On account' : 'Counter',d.online_default ? 'Online default' : '',d.bond ? 'Bond' : ''].filter(Boolean).join(' · ');
  return r.notes || '—';
 };
 const rows = records.filter(r => r.kind === module?.key && (status === 'all' || r.active === (status === 'active')) && (location === 'all' || r.data.location_id === location) && [r.name,r.code,r.rcm_id,summary(r)].join(' ').toLowerCase().includes(search.toLowerCase()));
 return <section className="space-y-6"><div className="flex flex-wrap justify-between gap-3 border-b pb-4 items-center"><div className="flex items-center gap-3">{module && <Button variant="outline" size="icon" aria-label="Back to system setup" onClick={() => choose(null)}><ArrowLeft className="h-4 w-4"/></Button>}<div><h2 className="text-xl font-semibold">{module?.label || 'System setup'}</h2><div className="flex flex-wrap gap-2 mt-2"><Badge variant="outline">Draft configuration</Badge><Badge variant="secondary">Not active in live bookings</Badge></div></div></div><div className="flex gap-2"><Button variant="outline" size="icon" aria-label="Refresh system setup" onClick={refresh}><RefreshCw className="h-4 w-4"/></Button>{module && <Button onClick={() => setEditing(null)}><Plus className="h-4 w-4 mr-2"/>Add record</Button>}</div></div>
 {!module ? <><div className="grid sm:grid-cols-3 border-y divide-y sm:divide-y-0 sm:divide-x bg-card">{[{label:'Setup records',value:records.filter(r=>r.active).length},{label:'Original RCM IDs pending',value:records.filter(r=>r.active&&r.rcm_id==null).length},{label:'Rate coverage checks',value:coverage.length}].map(m => <div key={m.label} className="p-5"><p className="text-sm text-muted-foreground">{m.label}</p><p className="text-3xl font-semibold mt-2">{m.value}</p></div>)}</div><section><h3 className="font-semibold mb-3 flex items-center gap-2"><Building2 className="h-4 w-4"/>Organisation & fleet</h3><div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3">{[{view:'company',label:'Company information',icon:Building2},{view:'locations',label:'Locations',icon:MapPin},{view:'category-types',label:'Category types',icon:Tags},{view:'categories',label:'Vehicle categories',icon:Tags}].map(m => <Button asChild key={m.view} variant="outline" className="h-auto min-h-20 justify-start p-4 whitespace-normal text-left"><Link to={'/admin/management?view='+m.view}><m.icon className="h-5 w-5 mr-3 shrink-0"/>{m.label}<ArrowUpRight className="ml-auto h-4 w-4 shrink-0"/></Link></Button>)}</div></section>{(['Pricing','Payments','Reference lists'] as const).map(group => { const Icon = group === 'Pricing' ? CalendarRange : group === 'Payments' ? CreditCard : ListFilter; return <section key={group}><h3 className="font-semibold mb-3 flex items-center gap-2"><Icon className="h-4 w-4"/>{group}</h3><div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">{systemSetupModules.filter(m=>m.group===group).map(m => <Button key={m.key} variant="outline" className="h-auto min-h-24 p-4 justify-between text-left bg-card whitespace-normal" onClick={()=>choose(m.key)}><span className="min-w-0"><span className="block font-semibold">{m.label}</span><span className="block text-xs text-muted-foreground mt-2">{records.filter(r=>r.kind===m.key&&r.active).length} active records</span></span><ArrowUpRight className="ml-3 h-4 w-4 shrink-0"/></Button>)}</div></section>; })}<section className="border-t pt-5"><h3 className="font-semibold mb-3 flex gap-2 items-center"><Settings2 className="h-4 w-4"/>Later stages</h3><div className="divide-y">{futureGroups.map(g => <div key={g.label} className="py-4"><div className="flex gap-3 items-center"><p className="font-medium text-sm">{g.label}</p><Badge variant="outline">Pending</Badge></div><p className="text-sm text-muted-foreground mt-2 leading-6">{g.items}</p></div>)}</div></section></> : <>
 {['rate_band','rate'].includes(module.key) && coverage.length > 0 && <div className="border border-border bg-muted/30 p-4 text-sm"><p className="font-medium mb-1">Incomplete rate structure</p>{coverage.map(p=><p key={p} className="text-muted-foreground">{p}</p>)}</div>}
 {module.key === 'rate' && (!data.categories.length || !records.some(r=>r.kind==='rate_band'&&r.active)) && <p className="text-sm text-muted-foreground border-l-2 border-border pl-4">{!data.categories.length ? 'Vehicle categories have not been imported. ' : ''}{!records.some(r=>r.kind==='rate_band'&&r.active) ? 'No active rate structures.' : ''}</p>}
 <div className="management-toolbar flex flex-wrap gap-3 items-end"><div className="w-full sm:max-w-sm"><LabelText text="Search records"/><div className="relative"><Search className="h-4 w-4 absolute left-3 top-3 text-muted-foreground"/><Input className="pl-9" aria-label="Search setup records" placeholder="Name, code or original ID" value={search} onChange={e=>setSearch(e.target.value)}/></div></div>{module.fields.some(f=>f.type==='location') && <div className="w-full sm:w-60"><LabelText text="Location"/><Select value={location} onValueChange={setLocation}><SelectTrigger aria-label="Filter setup location"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">All locations</SelectItem>{data.locations.map(l=><SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}</SelectContent></Select></div>}<div className="w-full sm:w-44"><LabelText text="Status"/><Select value={status} onValueChange={setStatus}><SelectTrigger aria-label="Filter setup status"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="active">Active</SelectItem><SelectItem value="inactive">Archived</SelectItem><SelectItem value="all">All</SelectItem></SelectContent></Select></div><span className="text-sm text-muted-foreground sm:ml-auto pb-2">{rows.length} records</span></div>
 <div className="management-table bg-card rounded-md border overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Name / code</TableHead>{module.fields.some(f=>f.type==='location') && <TableHead>Location</TableHead>}<TableHead>Settings</TableHead><TableHead>Original RCM ID</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Edit</TableHead></TableRow></TableHeader><TableBody>{rows.map(r=><TableRow key={r.id}><TableCell className="min-w-40"><span className="block font-medium">{r.name}</span><span className="text-xs text-muted-foreground">{r.code || '—'}</span></TableCell>{module.fields.some(f=>f.type==='location') && <TableCell>{label(r.data.location_id,'location')}</TableCell>}<TableCell className="min-w-48 max-w-md whitespace-normal break-words">{summary(r)}</TableCell><TableCell>{r.rcm_id ?? <Badge variant="outline">Pending</Badge>}</TableCell><TableCell><Badge variant={r.active?'secondary':'outline'}>{r.active?'Active':'Archived'}</Badge></TableCell><TableCell className="text-right"><Button size="icon" variant="ghost" aria-label={'Edit '+r.name} onClick={()=>setEditing(r)}><Pencil className="h-4 w-4"/></Button></TableCell></TableRow>)}</TableBody></Table>{!rows.length && <p className="py-12 text-center text-muted-foreground text-sm">No matching records.</p>}</div>
 {module.key==='season' && <div className="border-t pt-4"><h3 className="font-medium text-sm mb-2">Default season</h3><div className="grid sm:grid-cols-2 gap-2">{data.locations.filter(l=>location==='all'||l.id===location).map(l=><div key={l.id} className="flex justify-between gap-3 border-b py-3 text-sm"><span>{l.name}</span><Badge variant="outline">Default · protected</Badge></div>)}</div></div>}
 </>}
 {module && editing!==undefined && <SystemSetupEditor key={editing?.id || module.key} module={module} entry={editing} directories={data} userId={userId} onClose={()=>{setEditing(undefined);refresh();}} onSaved={refresh}/>}
 </section>;
}
function LabelText({text}:{text:string}) { return <p className="management-filter-label">{text}</p>; }
