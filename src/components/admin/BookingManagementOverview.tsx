import { useBookingStaff } from '@/hooks/use-booking-staff';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Area, AreaChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowRight, ArrowUpRight, Bell, CalendarDays, Car, CheckSquare, ChevronRight, CircleDollarSign, ClipboardCheck, Clock3, FileText, Gauge, ListChecks, MapPin, MessageSquare, Plus, Search, ShieldCheck, UserRound, Wrench } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { nzTodayKey } from '@/lib/nz-date-time';
import { activityByHour, activityProgress, complianceExpiries, dailyActivity, fleetUtilisation, forwardBookings, maintenanceDue, type OverviewReservation } from '@/lib/booking-management-overview';
import ActivityProgress from './ActivityProgress';
import DashboardLayout, { DashboardPanel as Panel } from './DashboardLayout';
import ForwardRevenue from './ForwardRevenue';
import { DESK_SYNC_KEY, deskDate, openDeskFormWindow, type DeskLocation } from '@/lib/reservation-desk';
import { dueLabels, dueState, kmState } from '@/lib/fleet-management';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import type { FleetVehicle } from './FleetVehicleEditor';

type Props = {
  userId: string;
  displayName: string;
  vehicles: FleetVehicle[];
  branches: DeskLocation[];
  onNavigate: (view: string) => void;
  onDesk: (view: string) => void;
  onActivity: (kind: 'pickups' | 'dropoffs', location: string, date: string) => void;
  onAddVehicle: () => void;
};

function LocationFilter({ value, onChange, branches, label = 'Dashboard location' }: { value: string; onChange: (value: string) => void; branches: DeskLocation[]; label?: string }) {
  return <Select value={value || 'all'} onValueChange={next => onChange(next === 'all' ? '' : next)}>
    <SelectTrigger aria-label={label} className="management-dashboard-filter"><MapPin className="mr-2 h-3.5 w-3.5" /><SelectValue /></SelectTrigger>
    <SelectContent><SelectItem value="all">All locations</SelectItem>{branches.map(branch => <SelectItem key={branch.id} value={branch.id}>{branch.name}</SelectItem>)}</SelectContent>
  </Select>;
}

function ActivityChart({ rows, kind }: { rows: OverviewReservation[]; kind: 'pickups' | 'dropoffs' }) {
  const data = activityByHour(rows, kind);
  return <div className="management-activity-chart" aria-label={`${kind} by hour`}>
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 5, right: 2, left: -28, bottom: 0 }}>
        <XAxis dataKey="hour" interval={2} tickLine={false} axisLine={false} tick={{ fontSize: 9 }} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 9 }} />
        <Tooltip formatter={(value) => [String(value), kind === 'pickups' ? 'Pickups' : 'Drop-offs']} contentStyle={{ borderRadius: 2, fontSize: 11 }} />
        <Area type="monotone" dataKey="count" stroke="hsl(var(--primary))" fill="hsl(var(--primary) / 0.14)" strokeWidth={2} dot={{ r: 2, fill: 'hsl(var(--primary))' }} />
      </AreaChart>
    </ResponsiveContainer>
  </div>;
}

function ActivitySection({ title, rows, kind, onOpen, date }: { title: string; rows: OverviewReservation[]; kind: 'pickups' | 'dropoffs'; onOpen: () => void; date: string }) {
  const remaining = activityProgress(rows, kind, date).remaining;
  const next = remaining[0];
  return <div className="management-activity-section">
    <div className="management-activity-heading"><Button variant="link" className="h-auto p-0 text-sm font-semibold" onClick={onOpen}>{title}</Button><Badge variant={remaining.length ? 'secondary' : 'outline'}>{remaining.length}</Badge></div>
    <ActivityProgress rows={rows} kind={kind} from={date} onOpen={onOpen} />
    <ActivityChart rows={remaining} kind={kind} />
    <Button variant="ghost" className="management-next-activity" onClick={onOpen}>
      <Clock3 className="h-3.5 w-3.5" />
      <span>{next ? `Next: ${deskDate(kind === 'pickups' ? next.pickup_at : next.return_at)} · ${next.customer_first_name} ${next.customer_last_name}` : `No ${kind} remaining today`}</span>
      <ChevronRight className="ml-auto h-3.5 w-3.5 shrink-0" />
    </Button>
  </div>;
}

export default function BookingManagementOverview({ userId, displayName, vehicles, branches, onNavigate, onDesk, onActivity, onAddVehicle }: Props) {
  const access = useBookingStaff();
  const client = useQueryClient();
  const today = nzTodayKey();
  const [activityLocation, setActivityLocation] = useState('');
  const [bookingLocation, setBookingLocation] = useState('');
  const [complianceLocation, setComplianceLocation] = useState('');
  const [maintenanceLocation, setMaintenanceLocation] = useState('');
  const [utilisationLocation, setUtilisationLocation] = useState('');
  const { data: rows = [], isLoading, error } = useQuery({
    queryKey: ['booking-management-overview', userId],
    enabled: access.permission('view_bookings') && access.allowed('reservations'),
    queryFn: async () => {
      const result: OverviewReservation[] = [];
      for (let offset = 0; ; offset += 500) {
        const response = await supabase.from('booking_reservations').select('id,reservation_no,customer_first_name,customer_last_name,status,pickup_at,return_at,pickup_location_id,return_location_id,vehicle_id').order('pickup_at').range(offset, offset + 499);
        if (response.error) throw response.error;
        result.push(...response.data);
        if (response.data.length < 500) break;
      }
      return result;
    },
  });
  useEffect(() => {
    const sync = (event: StorageEvent) => { if (event.key === DESK_SYNC_KEY) client.invalidateQueries({ queryKey: ['booking-management-overview', userId] }); };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [client, userId]);

  const activity = useMemo(() => dailyActivity(rows, today, activityLocation), [rows, today, activityLocation]);
  const next30 = useMemo(() => forwardBookings(rows, today, 30, bookingLocation), [rows, today, bookingLocation]);
  const next365 = useMemo(() => forwardBookings(rows, today, 365, bookingLocation), [rows, today, bookingLocation]);
  const branchCode = (id: string) => branches.find(branch => branch.id === id)?.code || '';
  const utilisation = useMemo(() => fleetUtilisation(vehicles, rows, branchCode(utilisationLocation)), [vehicles, rows, utilisationLocation, branches]);
  const registration = useMemo(() => complianceExpiries(vehicles, 'registration_due', today, branchCode(complianceLocation)), [vehicles, today, complianceLocation, branches]);
  const inspection = useMemo(() => complianceExpiries(vehicles, 'inspection_due', today, branchCode(complianceLocation)), [vehicles, today, complianceLocation, branches]);
  const service = useMemo(() => maintenanceDue(vehicles, branchCode(maintenanceLocation)), [vehicles, maintenanceLocation, branches]);
  const openForm = (kind: 'reservation' | 'quotation') => openDeskFormWindow(window.location.pathname, { form: 'new', kind }, userId);
  const openSheet = () => window.open(`${window.location.pathname}?view=reservations&desk=sheet`, '_blank', 'noopener');
  const quickLinks = [
    { visible: access.menu('reservation:quick-reservation'), label: 'Quick reservation', icon: Plus, action: () => openForm('reservation') },
    { visible: access.menu('reservation:sheet'), label: 'Reservation sheet', icon: CalendarDays, action: openSheet },
    { visible: access.menu('reservation:enquiry'), label: 'Reservation enquiry & update', icon: Search, action: () => onDesk('enquiry') },
    { visible: access.menu('reservation:allocate'), label: 'Unallocated reservations', icon: ClipboardCheck, action: () => onDesk('unallocated') },
    { visible: access.menu('reservation:new-quotation'), label: 'New quotation draft', icon: FileText, action: () => openForm('quotation') },
    { visible: access.allowed('vehicles'), label: 'Vehicle register', icon: Car, action: () => onNavigate('vehicles') },
    { visible: access.allowed('vehicle-status'), label: 'Vehicle status', icon: ClipboardCheck, action: () => onNavigate('vehicle-status') },
    { visible: access.allowed('vehicles'), label: 'Add vehicle', icon: Plus, action: onAddVehicle },
    { visible: access.allowed('compliance'), label: 'Compliance due', icon: ShieldCheck, action: () => onNavigate('compliance') },
  ];
  const utilisationData = [
    { name: 'Available', value: utilisation.available, color: 'hsl(var(--primary))' },
    { name: 'On hire', value: utilisation.onHire, color: 'hsl(var(--management-on-hire))' },
    { name: 'Off fleet', value: utilisation.offFleet, color: 'hsl(var(--management-returned))' },
  ].filter(item => item.value > 0);
  const formatDate = (value: string) => new Intl.DateTimeFormat('en-NZ', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(value + 'T00:00:00Z'));
  const expiryList = (title: string, items: FleetVehicle[], field: 'registration_due' | 'inspection_due') => <div className="management-expiry-group">
    <div className="management-dashboard-subheading"><h3>{title}</h3><Badge variant="outline">{items.length}</Badge></div>
    {items.length ? <ul className="management-dashboard-list">{items.slice(0, 7).map(vehicle => {
      const date = vehicle.details?.[field] || '';
      const state = dueState(date, today);
      return <li key={vehicle.id}><button type="button" onClick={() => onNavigate('compliance')}><span><strong>{vehicle.rego}</strong></span><span className={state === 'overdue' ? 'management-overdue' : 'management-due-soon'}>{formatDate(date)}</span></button></li>;
    })}</ul> : <p className="management-dashboard-empty">No {title.toLowerCase()} due in the next 30 days.</p>}
  </div>;

  if (isLoading) return <div className="management-dashboard-grid">{Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-[420px]" />)}</div>;
  if (error) return <div role="alert" className="management-alert"><p className="text-destructive">Dashboard reservation figures could not be loaded. {error.message}</p><Button variant="outline" className="mt-3" onClick={() => client.invalidateQueries({ queryKey: ['booking-management-overview', userId] })}>Try again</Button></div>;

  const panels: Record<string, ReactNode> = {
    'My workspace': <Panel title="My workspace" icon={UserRound} className="management-welcome-panel">
        <img src="/lovable-uploads/900107e8-dbcb-44ce-96a9-0588959abf24.png" alt="James Blond Rentals" className="management-dashboard-logo" />
        <div className="management-welcome-copy"><span>Welcome back</span><strong>{displayName}</strong><p>Your fleet and reservation workspace</p></div>
        {access.allowed('reservations') && <Button variant="outline" size="sm" onClick={() => onNavigate('reservations')}>Open reservations <ArrowRight className="ml-2 h-3.5 w-3.5" /></Button>}
      </Panel>,
    'Quick menu': <Panel title="Quick menu" icon={ListChecks} className="management-quick-menu">
        <nav aria-label="Dashboard quick menu">{quickLinks.filter(link=>link.visible).map(link => <button type="button" key={link.label} onClick={link.action}><span className="management-quick-icon"><link.icon className="h-4 w-4" /></span><span>{link.label}</span><ChevronRight className="ml-auto h-3.5 w-3.5" /></button>)}</nav>
      </Panel>,
    'Message board': <Panel title="Message board" icon={MessageSquare} action={<Badge variant="outline">Later stage</Badge>}>
        <div className="management-dashboard-placeholder"><Bell className="h-5 w-5" /><p>No staff messages.</p><span>Message publishing will be connected in a later stage.</span></div>
      </Panel>,
    'To do list': <Panel title="To do list" icon={CheckSquare} action={<Badge variant="outline">Later stage</Badge>}>
        <div className="management-dashboard-placeholder"><CheckSquare className="h-5 w-5" /><p>No to-do items.</p><span>Shared tasks will be connected in a later stage.</span></div>
      </Panel>,
    'Rego / inspection expiry': <Panel title="Rego / inspection expiry" icon={ShieldCheck} action={<ShieldCheck className="h-4 w-4 text-primary" />}>
        <LocationFilter value={complianceLocation} onChange={setComplianceLocation} branches={branches} label="Compliance location" />
        {expiryList('Registration expiry', registration, 'registration_due')}
        {expiryList('Inspection expiry', inspection, 'inspection_due')}
        {(registration.length > 7 || inspection.length > 7) && <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={() => onNavigate('compliance')}>View all compliance items <ArrowUpRight className="ml-2 h-3.5 w-3.5" /></Button>}
      </Panel>,
    'Daily activity': <Panel title="Daily activity" icon={Gauge} action={<Badge variant="secondary">{today}</Badge>}>
        <LocationFilter value={activityLocation} onChange={setActivityLocation} branches={branches} label="Daily activity location" />
        <ActivitySection title="Pickups to go" rows={activityProgress(rows, 'pickups', today, today, activityLocation).rows} kind="pickups" date={today} onOpen={() => onActivity('pickups', activityLocation, today)} />
        <ActivitySection title="Drop-offs to go" rows={activityProgress(rows, 'dropoffs', today, today, activityLocation).rows} kind="dropoffs" date={today} onOpen={() => onActivity('dropoffs', activityLocation, today)} />
      </Panel>,
    'Maintenance due': <Panel title="Maintenance due" icon={Wrench} action={<Badge variant="outline">{service.length}</Badge>}>
        <LocationFilter value={maintenanceLocation} onChange={setMaintenanceLocation} branches={branches} label="Maintenance location" />
        {service.length ? <ul className="management-dashboard-list management-maintenance-list">{service.slice(0, 9).map(vehicle => {
          const remaining = (vehicle.details?.service_due_km || 0) - (vehicle.details?.odometer || 0);
          const state = kmState(vehicle.details?.service_due_km, vehicle.details?.odometer);
          return <li key={vehicle.id}><button type="button" onClick={() => onNavigate('compliance')}><span><strong>{vehicle.rego}</strong><small>Service at {(vehicle.details?.service_due_km || 0).toLocaleString()} km</small></span><span className={state === 'overdue' ? 'management-overdue' : 'management-due-soon'}>{remaining > 0 ? '+' : ''}{remaining.toLocaleString()} km<small>{dueLabels[state]}</small></span></button></li>;
        })}</ul> : <p className="management-dashboard-empty">No services overdue or due within 1,000 km.</p>}
        {service.length > 9 && <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={() => onNavigate('compliance')}>View all maintenance <ArrowUpRight className="ml-2 h-3.5 w-3.5" /></Button>}
      </Panel>,
    'Forward bookings': <Panel title="Forward bookings" icon={CircleDollarSign}>
        <LocationFilter value={bookingLocation} onChange={setBookingLocation} branches={branches} label="Forward bookings location" />
        {access.permission('view_financials') && access.menu('report:forward-bookings-report') && <ForwardRevenue userId={userId} branch={branchCode(bookingLocation)} />}
        {[{ label: 'Next 30 days', rows: next30 }, { label: 'Next 365 days', rows: next365 }].map(item => <div className="management-forward-stat" key={item.label}>
          <div><span>{item.label}</span><strong>{item.rows.length}</strong></div>
          <div className="management-forward-bar" aria-hidden="true"><span style={{ width: `${item.rows.length ? Math.max(8, (item.rows.filter(row => row.vehicle_id).length / item.rows.length) * 100) : 0}%` }} /></div>
          <div className="management-forward-legend"><span>{item.rows.filter(row => row.vehicle_id).length} allocated</span><span>{item.rows.filter(row => !row.vehicle_id).length} unallocated</span></div>
        </div>)}
        {access.menu('reservation:allocate') && <Button variant="outline" size="sm" className="mt-4 w-full" onClick={() => onDesk('unallocated')}>Review unallocated <ArrowRight className="ml-2 h-3.5 w-3.5" /></Button>}
      </Panel>,
    'Fleet utilisation': <Panel title="Fleet utilisation" icon={Car} action={<Badge variant="outline">{utilisation.total} vehicles</Badge>}>
        <Select value={utilisationLocation || 'all'} onValueChange={next => setUtilisationLocation(next === 'all' ? '' : next)}>
          <SelectTrigger aria-label="Utilisation location" className="management-dashboard-filter"><MapPin className="mr-2 h-3.5 w-3.5" /><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All locations</SelectItem>{branches.map(branch => <SelectItem key={branch.id} value={branch.id}>{branch.name}</SelectItem>)}</SelectContent>
        </Select>
        <div className="management-utilisation-chart">
          {utilisationData.length ? <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={utilisationData} dataKey="value" innerRadius={42} outerRadius={64} paddingAngle={2} stroke="hsl(var(--card))" strokeWidth={2}>{utilisationData.map(item => <Cell key={item.name} fill={item.color} />)}</Pie><Tooltip formatter={(value, name) => [String(value), String(name)]} contentStyle={{ borderRadius: 2, fontSize: 11 }} /></PieChart></ResponsiveContainer> : <p className="management-dashboard-empty">No vehicles at this location.</p>}
          <div className="management-utilisation-centre"><strong>{utilisation.total}</strong><span>Total fleet</span></div>
        </div>
        <ul className="management-utilisation-legend">{[
          { label: 'Available', value: utilisation.available, className: 'management-dot-available' },
          { label: 'On hire', value: utilisation.onHire, className: 'management-dot-on-hire' },
          { label: 'Off fleet', value: utilisation.offFleet, className: 'management-dot-off-fleet' },
        ].map(item => <li key={item.label}><span className={`management-utilisation-dot ${item.className}`} /><span>{item.label}</span><strong>{item.value}</strong></li>)}</ul>
        <p className="management-data-note mt-3">Based on current register status and imported RCM hired records.</p>
      </Panel>,
    'Fleet at a glance': <Panel title="Fleet at a glance" icon={ClipboardCheck}>
        <div className="management-glance-grid">{access.allowed('vehicles') && <button type="button" onClick={() => onNavigate('vehicles')}><strong>{vehicles.length}</strong><span>Total vehicles</span></button>}{access.allowed('compliance') && <button type="button" onClick={() => onNavigate('compliance')}><strong>{registration.length + inspection.length}</strong><span>Expiry items</span></button>}{access.menu('reservation:enquiry') && <button type="button" onClick={() => onDesk('enquiry')}><strong>{activity.pickups.length + activity.dropoffs.length}</strong><span>Today’s activity</span></button>}{access.allowed('locations') && <button type="button" onClick={() => onNavigate('locations')}><strong>{branches.length}</strong><span>Locations</span></button>}</div>
      </Panel>,
  };
  const panelRights: Record<string, boolean> = { 'Quick menu': quickLinks.some(l=>l.visible), 'Daily activity': access.allowed('daily-activity'), 'Rego / inspection expiry': access.allowed('compliance'), 'Maintenance due': access.allowed('compliance'), 'Forward bookings': access.allowed('reservations') && access.permission('view_bookings'), 'Fleet utilisation': access.allowed('vehicles'), 'Fleet at a glance': access.allowed('vehicles') || access.allowed('compliance') || access.menu('reservation:enquiry') || access.allowed('locations') };
  const visiblePanels = Object.fromEntries(Object.entries(panels).filter(([key])=>panelRights[key] !== false));
  return <DashboardLayout key={userId} userId={userId} panels={visiblePanels} />;
}
