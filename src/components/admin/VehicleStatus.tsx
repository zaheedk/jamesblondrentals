import { useMemo, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, ArrowUpDown, Copy, FileDown, Pencil, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { safeCsvCell } from '@/lib/safe-csv';
import type { Tables } from '@/integrations/supabase/types';
import type { FleetVehicle } from './FleetVehicleEditor';

type Status = { cleaned: string; fuel: string; mileage: string; location: string };
const headings = ['Registration No', 'Fleet No', 'Model', 'Vehicle Cleaned', 'Current Fuel/Charge Level', 'Current Mileage', 'Currently Located'];
const fuelLevels = ['Empty', '1/8', '1/4', '3/8', '1/2', '5/8', '3/4', '7/8', 'Full'];

export default function VehicleStatus({ vehicles, branches }: { vehicles: FleetVehicle[]; branches: Tables<'branches'>[] }) {
  const [registration, setRegistration] = useState('');
  const [location, setLocation] = useState('');
  const [search, setSearch] = useState({ registration: '', location: '' });
  const [filter, setFilter] = useState('');
  const [sort, setSort] = useState({ column: 0, ascending: true });
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<FleetVehicle | null>(null);
  const [draft, setDraft] = useState<Status>({ cleaned: '', fuel: '', mileage: '', location: '' });
  const [previews, setPreviews] = useState<Record<string, Status>>({});
  const locationName = (code: string) => branches.find(branch => branch.code === code)?.name || code || 'Not recorded';
  const status = (vehicle: FleetVehicle): Status => previews[vehicle.id] ?? { cleaned: '', fuel: '', mileage: vehicle.details?.odometer == null ? '' : String(vehicle.details.odometer), location: vehicle.branch || '' };
  const values = (vehicle: FleetVehicle) => {
    const current = status(vehicle);
    return [vehicle.rego, vehicle.details?.fleet_number || '', vehicle.model || '', current.cleaned || 'Not recorded', current.fuel || 'Not recorded', current.mileage, locationName(current.location)];
  };
  const rows = useMemo(() => vehicles.filter(vehicle => {
    const current = status(vehicle);
    return (!search.registration.trim() || [vehicle.rego, vehicle.details?.fleet_number].join(' ').toLowerCase().includes(search.registration.trim().toLowerCase())) && (!search.location || current.location === search.location) && values(vehicle).join(' ').toLowerCase().includes(filter.trim().toLowerCase());
  }).sort((a, b) => values(a)[sort.column].localeCompare(values(b)[sort.column], 'en', { numeric: true }) * (sort.ascending ? 1 : -1)), [vehicles, branches, previews, search, filter, sort]);
  const pageSize = 25;
  const currentPage = Math.min(page, Math.max(0, Math.ceil(rows.length / pageSize) - 1));
  const first = currentPage * pageSize;
  const open = (vehicle: FleetVehicle) => { setSelected(vehicle); setDraft(status(vehicle)); };
  const exportTable = async (copy: boolean) => {
    const data = [headings, ...rows.map(values)];
    if (copy) {
      try { await navigator.clipboard.writeText(data.map(row => row.join('\t')).join('\n')); toast.success('Vehicle status table copied'); }
      catch { toast.error('Could not copy the table. Please download it instead.'); }
      return;
    }
    const url = URL.createObjectURL(new Blob(['\uFEFF' + data.map(row => row.map(safeCsvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a'); link.href = url; link.download = 'vehicle-status.csv'; link.click(); URL.revokeObjectURL(url);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!selected) return;
    setPreviews(current => ({ ...current, [selected.id]: draft }));
    setSelected(null);
    toast.info('Status preview updated. Vehicle records have not been changed.');
  };
  const actions = () => <div className="vehicle-status-actions"><Button type="button" variant="secondary" size="sm" onClick={() => setSelected(null)}><ArrowLeft className="mr-1 h-4 w-4" />Back</Button><Button type="submit" size="sm">Submit</Button></div>;
  if (selected) return <section className="vehicle-status-page" aria-label="Vehicle status update">
    <h2 className="vehicle-status-title">Vehicle Status</h2>
    <form onSubmit={submit} className="vehicle-status-form">
      {actions()}
      <div className="vehicle-status-band"><Pencil className="h-4 w-4" /><span>Vehicle Status (* field is required)</span></div>
      <div className="vehicle-status-fields">
        <div className="vehicle-status-row"><Label>Registration No<span className="text-destructive">*</span> :</Label><strong>{selected.rego}</strong></div>
        <div className="vehicle-status-row"><Label>Fleet No :</Label><span>{selected.details?.fleet_number || '—'}</span></div>
        <div className="vehicle-status-row"><Label>Model<span className="text-destructive">*</span> :</Label><strong>{selected.model || 'Not recorded'}</strong></div>
        <div className="vehicle-status-row"><Label id="status-cleaned-label">Vehicle Cleaned :</Label><RadioGroup aria-labelledby="status-cleaned-label" value={draft.cleaned} onValueChange={cleaned => setDraft(current => ({ ...current, cleaned }))} className="flex gap-4">{['Yes', 'No'].map(value => <div key={value} className="flex items-center gap-2"><RadioGroupItem id={'cleaned-' + value} value={value} /><Label htmlFor={'cleaned-' + value}>{value}</Label></div>)}</RadioGroup></div>
        <div className="vehicle-status-row"><Label htmlFor="status-fuel">Current Fuel/Charge Level :</Label><select id="status-fuel" className="management-native-select" value={draft.fuel} onChange={event => setDraft(current => ({ ...current, fuel: event.target.value }))}><option value="">Not recorded</option>{fuelLevels.map(level => <option key={level}>{level}</option>)}</select></div>
        <div className="vehicle-status-row"><Label htmlFor="status-mileage">Current Mileage :</Label><Input id="status-mileage" type="number" min="0" step="1" value={draft.mileage} onChange={event => setDraft(current => ({ ...current, mileage: event.target.value }))} /></div>
        <div className="vehicle-status-row"><Label htmlFor="status-location">Currently Located :</Label><select id="status-location" className="management-native-select" value={draft.location} onChange={event => setDraft(current => ({ ...current, location: event.target.value }))}><option value="">Select Location</option>{draft.location && !branches.some(branch => branch.code === draft.location) && <option value={draft.location}>{draft.location}</option>}{branches.map(branch => <option key={branch.id} value={branch.code}>{branch.name}</option>)}</select></div>
      </div>
      <div className="vehicle-status-band">(* field is required)</div>
      {actions()}
    </form>
    <p role="status" className="vehicle-status-note">Preview only — changes are not saved to vehicle records.</p>
  </section>;
  return <section className="vehicle-status-page" aria-label="Vehicle status list">
    <h2 className="vehicle-status-title">Vehicle Status</h2>
    <form className="vehicle-status-search" onSubmit={event => { event.preventDefault(); setSearch({ registration, location }); setPage(0); }}>
      <div className="flex items-center gap-2"><Label htmlFor="status-rego-search">Rego/Fleet#</Label><Input id="status-rego-search" value={registration} onChange={event => setRegistration(event.target.value)} /></div>
      <div className="flex items-center gap-2"><Label htmlFor="status-location-search">Location</Label><select id="status-location-search" className="management-native-select" value={location} onChange={event => setLocation(event.target.value)}><option value="">Select Location</option>{branches.map(branch => <option key={branch.id} value={branch.code}>{branch.name}</option>)}</select></div>
      <Button size="sm" type="submit"><Search className="mr-1 h-3.5 w-3.5" />Select</Button>
    </form>
    <TooltipProvider><div className="vehicle-status-filter"><Label htmlFor="status-table-filter">Filter:</Label><Input id="status-table-filter" value={filter} onChange={event => { setFilter(event.target.value); setPage(0); }} />{[{ label: 'Copy table', icon: Copy, copy: true }, { label: 'Download CSV', icon: FileDown, copy: false }].map(action => <Tooltip key={action.label}><TooltipTrigger asChild><Button variant="outline" size="icon" aria-label={action.label} onClick={() => exportTable(action.copy)}><action.icon className="h-4 w-4" /></Button></TooltipTrigger><TooltipContent>{action.label}</TooltipContent></Tooltip>)}</div></TooltipProvider>
    <div className="management-table management-table-frame overflow-x-auto"><Table><TableHeader><TableRow><TableHead className="w-12">No.</TableHead>{headings.map((heading, column) => <TableHead key={heading}><Button variant="ghost" className="vehicle-status-sort" onClick={() => { setSort(current => ({ column, ascending: current.column === column ? !current.ascending : true })); setPage(0); }}>{heading}{sort.column === column ? sort.ascending ? <ArrowUp className="h-3 w-3 shrink-0" /> : <ArrowDown className="h-3 w-3 shrink-0" /> : <ArrowUpDown className="h-3 w-3 shrink-0" />}</Button></TableHead>)}</TableRow></TableHeader><TableBody>{rows.slice(first, first + pageSize).map((vehicle, index) => <TableRow key={vehicle.id}><TableCell>{first + index + 1}</TableCell>{values(vehicle).map((value, column) => <TableCell key={column}>{column === 0 ? <Button variant="link" className="h-auto p-0" onClick={() => open(vehicle)}>{value}</Button> : value || '—'}</TableCell>)}</TableRow>)}</TableBody></Table>{!rows.length && <p className="p-8 text-center text-muted-foreground">No matching vehicles found.</p>}</div>
    <div className="flex flex-wrap items-center justify-end gap-3 py-2 text-sm"><span>Showing {rows.length ? first + 1 : 0} to {Math.min(first + pageSize, rows.length)} of {rows.length} entries</span>{rows.length > pageSize && <><Button variant="outline" size="sm" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</Button><Button variant="outline" size="sm" disabled={first + pageSize >= rows.length} onClick={() => setPage(currentPage + 1)}>Next</Button></>}</div>
    <p role="status" className="vehicle-status-note">Preview only — cleaning and fuel values are not recorded yet; submitted changes are not saved to vehicle records.</p>
  </section>;
}