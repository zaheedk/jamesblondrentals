import { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useBookingStaff } from '@/hooks/use-booking-staff';
import BookingStaffManagement from '@/components/admin/BookingStaffManagement';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableHeader, TableHead, TableRow, TableBody, TableCell } from '@/components/ui/table';
import { LayoutDashboard, Car, ShieldCheck, MapPin, Tags, Package, PanelLeftClose, PanelLeftOpen, LogOut, Plus, Pencil, RefreshCw, Search, CalendarDays, Settings2, Building2, ChevronRight, BarChart3, ClipboardCheck, KeyRound, Bug, Receipt } from 'lucide-react';
import PageSEO from '@/components/PageSEO';
import BookingManagementOverview from '@/components/admin/BookingManagementOverview';
import BookingDailyActivity from '@/components/admin/BookingDailyActivity';
import BookingReports from '@/components/admin/BookingReports';
import { FleetVehicleEditor, type FleetVehicle } from '@/components/admin/FleetVehicleEditor';
import FleetExtraItems from '@/components/admin/FleetExtraItems';
import BookingSetupDirectory from '@/components/admin/BookingSetupDirectory';
import BookingCompanySettings from '@/components/admin/BookingCompanySettings';
import BookingSystemParameters from '@/components/admin/BookingSystemParameters';
import ReservationDesk from '@/components/admin/ReservationDesk';
import ReservationQuickSearch from '@/components/admin/ReservationQuickSearch';
import type { ReservationSearch } from '@/lib/reservation-search';
import BookingSystemSetup from '@/components/admin/BookingSystemSetup';
import VehicleStatus from '@/components/admin/VehicleStatus';
import BookingAgencies from '@/components/admin/BookingAgencies';
import { dueState, kmState, dueLabels } from '@/lib/fleet-management';
import type { Tables } from '@/integrations/supabase/types';
import { orderBookingCategories } from '@/lib/booking-category-display';
import StaffPasswordChange from '@/components/admin/StaffPasswordChange';
import BookingDefectLog from '@/components/admin/BookingDefectLog';
import VehicleCosts from '@/components/admin/VehicleCosts';

const sections = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, description: 'Fleet position, compliance workload and operational shortcuts.' },
  { id: 'reservations', label: 'Reservations', icon: CalendarDays, description: 'Search reservations, review the fleet sheet and maintain booking records.' },
  { id: 'daily-activity', label: 'Daily activity', icon: CalendarDays, description: 'Pickup and drop-off lists.' },
  { id: 'reports', label: 'Reports', icon: BarChart3, description: 'Daily activity, financial, hireage, sales and customer reports.' },
  { id: 'vehicles', label: 'Vehicles', icon: Car, description: 'Maintain vehicle identity, specifications, assignment and register status.' },
  { id: 'vehicle-status', label: 'Vehicle status', icon: ClipboardCheck, description: 'Vehicle cleaning, fuel, mileage and current location.' },
  { id: 'compliance', label: 'Compliance', icon: ShieldCheck, description: 'Monitor inspection, registration, road user charges and servicing.' },
  { id: 'vehicle-costs', label: 'Vehicle costs', icon: Receipt, description: 'Record repair and maintenance invoices against each vehicle and see what each one has cost.' },
  { id: 'staff', label: 'Users & permissions', icon: ShieldCheck, description: 'Staff accounts, assigned locations and application access.' },
  { id: 'system-setup', label: 'System setup', icon: Settings2, description: 'Configure pricing structures, payment classifications and reference data.' },
  { id: 'system-parameters', label: 'System parameters', icon: Settings2, description: 'Yes/No and value settings that control how the booking system behaves.' },
  { id: 'company', label: 'Company', icon: Building2, description: 'Maintain the organisation details used by the booking workspace.' },
  { id: 'locations', label: 'Locations', icon: MapPin, description: 'Manage branches, contacts, operating rules and opening hours.' },
  { id: 'category-types', label: 'Category types', icon: Tags, description: 'Maintain the vehicle types that group selling categories.' },
  { id: 'categories', label: 'Categories', icon: Tags, description: 'Manage bookable vehicle categories and their commercial settings.' },
  { id: 'agencies', label: 'Agencies', icon: Building2, description: 'Brokers and agents: commission, wholesale, what the agent collects and which booking system their API uses.' },
  { id: 'extras', label: 'Extra items', icon: Package, description: 'Maintain additional items available to the reservation workflow.' },
  { id: 'defects', label: 'Defect log', icon: Bug, description: 'Report a problem with the booking system and follow its progress.' },
];
const sectionGroups = [
  { label: 'Workspace', items: ['overview', 'reservations', 'daily-activity', 'reports'] },
  { label: 'Fleet administration', items: ['vehicles', 'vehicle-status', 'compliance', 'vehicle-costs'] },
  { label: 'Booking configuration', items: ['staff', 'system-setup', 'system-parameters', 'company', 'locations', 'category-types', 'categories', 'agencies', 'extras'] },
  { label: 'Support', items: ['defects'] },
];
const moduleLinks = [
  { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'reservations', label: 'Reservations', icon: CalendarDays },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'vehicles', label: 'Vehicle maintenance', icon: Car },
  { id: 'compliance', label: 'Compliance', icon: ShieldCheck },
  { id: 'system-setup', label: 'System setup', icon: Settings2 },
  { id: 'company', label: 'Company & locations', icon: Building2 },
];

export default function AdminBookingManagement() {
  const { user, loading, signOut } = useAuth();
  const staffAccess = useBookingStaff();
  const isOfficeAdmin = staffAccess.active; const isLoading = staffAccess.isLoading;
  const canOpen = (id: string) => id === 'defects' || id === 'vehicle-costs' ? staffAccess.active : id === 'staff' ? staffAccess.companyAdmin : staffAccess.allowed(id);
  const visibleSections = sections.filter(s => canOpen(s.id));
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const tab = sections.some(s => s.id === params.get('view')) ? params.get('view') : 'overview';
  const [collapsed, setCollapsed] = useState(false);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [passwordChangeOpen, setPasswordChangeOpen] = useState(false);
  const [reservationSearch, setReservationSearch] = useState<ReservationSearch>({});
  const searchBookings = (search: ReservationSearch) => {
    if (!staffAccess.menu('reservation:enquiry')) return;
    setReservationSearch(search);
    setQuickSearchOpen(false);
    setParams({ view: 'reservations', desk: 'enquiry' });
  };
  const [query, setQuery] = useState('');
  const [branch, setBranch] = useState('');
  const [status, setStatus] = useState('all');
  const [editing, setEditing] = useState<FleetVehicle | null | undefined>(undefined);
  const { data, isLoading: fetching, error } = useQuery({ queryKey: ['fleet-management', user?.id], enabled: !!user && isOfficeAdmin, queryFn: async () => {
    const vehicles: Tables<'vehicles'>[] = []; const details: Tables<'fleet_vehicle_details'>[] = [];
    for (let offset = 0; ; offset += 500) {
      const [v, d] = await Promise.all([supabase.from('vehicles').select('*').order('rego').order('id').range(offset, offset + 499), supabase.from('fleet_vehicle_details').select('*').order('vehicle_id').range(offset, offset + 499)]);
      if (v.error) throw v.error; if (d.error) throw d.error;
      vehicles.push(...v.data); details.push(...d.data);
      if (v.data.length < 500 && d.data.length < 500) break;
    }
    const [b, c, s, t] = await Promise.all([supabase.from('branches').select('*').order('name'), supabase.from('vehicle_categories').select('*').order('name'), supabase.from('booking_category_settings').select('*'), supabase.from('booking_category_types').select('*')]);
    if (b.error) throw b.error; if (c.error) throw c.error; if (s.error) throw s.error; if (t.error) throw t.error;
    const byId = new Map(details.map(d => [d.vehicle_id, d]));
    return { vehicles: vehicles.map(v => ({ ...v, details: byId.get(v.id) })), branches: b.data, categories: orderBookingCategories(c.data, s.data, t.data) };
  } });
  const vehicles = data?.vehicles || []; const branches = data?.branches || []; const categories = data?.categories || [];
  const filtered = vehicles.filter(v => (!branch || v.branch === branch) && (status === 'all' || (status === 'active' ? v.active : !v.active)) && [v.rego, v.make, v.model, v.category, v.details?.fleet_number].join(' ').toLowerCase().includes(query.toLowerCase()));
  const switchTab = (id: string) => { if (!canOpen(id)) return; setParams({ view: id }); setQuery(''); setBranch(''); setStatus('all'); };
  const refresh = () => {
    client.invalidateQueries({ queryKey: ['fleet-management', user?.id] });
    client.invalidateQueries({ queryKey: ['booking-management-overview', user?.id] });
    client.invalidateQueries({ queryKey: ['booking-daily-activity', user?.id] });
    client.invalidateQueries({ queryKey: ['booking-dashboard-revenue', user?.id] });
    client.invalidateQueries({ queryKey: ['booking-reports', user?.id] });
    client.invalidateQueries({ queryKey: ['booking-defects', user?.id] });
    client.invalidateQueries({ queryKey: ['booking-vehicle-costs', user?.id] });
  };
  if (loading || isLoading) return <div className="p-8"><Skeleton className="h-72 w-full" /></div>;
  if (!user) return <Navigate to="/login" replace />;
  if (!isOfficeAdmin) return <div className="p-12 text-center"><h1 className="text-2xl font-semibold">Access restricted</h1><p className="mt-2 text-muted-foreground">This workspace is only available to office staff.</p><Button variant="outline" className="mt-4" onClick={() => void signOut()}><LogOut className="mr-2 h-4 w-4" />Log out</Button></div>;
  if (staffAccess.error) return <div role="alert" className="p-8 text-destructive">Staff access could not be verified.</div>;
  if (!canOpen(tab || 'overview')) return <div className="management-theme p-8"><h1 className="text-xl font-semibold">Access restricted</h1><Button className="mt-4" onClick={() => setParams({ view: visibleSections[0]?.id || 'reservations' })}>Back to workspace</Button><Button variant="outline" className="ml-2 mt-4" onClick={() => void signOut()}><LogOut className="mr-2 h-4 w-4" />Log out</Button></div>;
  if (tab === 'reservations' && params.get('desk-form')) return <div className="management-theme min-h-screen bg-background text-foreground">
    <PageSEO title="Booking form | James Blond Rentals" description="James Blond staff booking form." canonical="/admin/management" noindex />
    <main className="reservation-form-window w-full p-3 sm:p-5">
      {error ? <div role="alert" className="management-alert"><p className="text-destructive">Fleet records could not be loaded. {error.message}</p><Button variant="outline" className="mt-3" onClick={refresh}>Try again</Button></div> : fetching ? <Skeleton className="h-72 w-full" /> : <ReservationDesk userId={user.id} locations={branches} categories={categories} vehicles={vehicles} search={reservationSearch} onSearch={searchBookings} onQuickSearch={() => setQuickSearchOpen(true)} />}
    </main>
  </div>;

  if (tab === 'reservations' && params.get('desk') === 'sheet' && !staffAccess.permission('booking_sheet')) return <div className="p-8">Reservation sheet access is restricted.</div>;
  if (tab === 'reservations' && params.get('desk') === 'sheet') return <div className="management-theme min-h-screen bg-background text-foreground">
    <PageSEO title="Reservation sheet | James Blond Rentals" description="James Blond staff reservation sheet." canonical="/admin/management" noindex />
    <main className="w-full min-w-0 p-3 sm:p-5">
      {error ? <div role="alert" className="management-alert"><p className="text-destructive">Fleet records could not be loaded. {error.message}</p><Button variant="outline" className="mt-3" onClick={refresh}>Try again</Button></div> : fetching ? <Skeleton className="h-72 w-full" /> : <ReservationDesk userId={user.id} locations={branches} categories={categories} vehicles={vehicles} search={reservationSearch} onSearch={searchBookings} onQuickSearch={() => setQuickSearchOpen(true)} />}
    </main>
  </div>;

  const activeSection = sections.find(s => s.id === tab) || sections[0];
  const dateCell = (value?: string | null) => { const state = dueState(value); return <div className="space-y-1"><span className="block text-sm">{value ? new Intl.DateTimeFormat('en-NZ', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value + 'T00:00:00Z')) : '—'}</span><Badge variant={state === 'overdue' ? 'destructive' : state === 'soon' ? 'secondary' : 'outline'}>{dueLabels[state]}</Badge></div>; };
  const kmCell = (value?: number | null, odometer?: number | null) => { const state = kmState(value, odometer); return <div className="space-y-1"><span className="block text-sm">{value == null ? '—' : value.toLocaleString() + ' km'}</span><Badge variant={state === 'overdue' ? 'destructive' : state === 'soon' ? 'secondary' : 'outline'}>{dueLabels[state]}</Badge></div>; };
  const fleetTable = (rows: FleetVehicle[], compliance = false) => <div className="management-table management-table-frame overflow-x-auto bg-card"><Table><TableHeader><TableRow><TableHead>Registration</TableHead><TableHead>Vehicle</TableHead><TableHead>Location</TableHead>{compliance ? <><TableHead>WOF / COF</TableHead><TableHead>Registration</TableHead><TableHead>RUC</TableHead><TableHead>Service</TableHead></> : <><TableHead>Category</TableHead><TableHead>Fleet no.</TableHead><TableHead>Status</TableHead></>}<TableHead className="text-right">Edit</TableHead></TableRow></TableHeader><TableBody>{rows.map(v => <TableRow key={v.id}><TableCell><span className="management-rego">{v.rego}</span></TableCell><TableCell className="font-medium">{[v.make, v.model].filter(Boolean).join(' ') || '—'}<span className="block text-xs text-muted-foreground">{v.year || ''}</span></TableCell><TableCell>{branches.find(b => b.code === v.branch)?.name || v.branch || '—'}</TableCell>{compliance ? <><TableCell>{dateCell(v.details?.inspection_due)}</TableCell><TableCell>{dateCell(v.details?.registration_due)}</TableCell><TableCell>{kmCell(v.details?.ruc_due_km, v.details?.odometer)}</TableCell><TableCell>{kmCell(v.details?.service_due_km, v.details?.odometer)}</TableCell></> : <><TableCell><span className="management-code">{v.category || '—'}</span></TableCell><TableCell>{v.details?.fleet_number || '—'}</TableCell><TableCell><Badge className={v.active ? 'management-status-active' : ''} variant="outline">{v.active ? 'Active' : 'Inactive'}</Badge></TableCell></>}<TableCell className="text-right"><Button size="icon" variant="ghost" aria-label={'Edit ' + v.rego} onClick={() => setEditing(v)}><Pencil className="h-4 w-4" /></Button></TableCell></TableRow>)}</TableBody></Table>{!rows.length && <p className="py-12 text-center text-muted-foreground">No vehicles found.</p>}<div className="management-table-footer"><span>{rows.length} vehicle{rows.length === 1 ? '' : 's'}</span><span>James Blond fleet register</span></div></div>;

  return <div className="management-theme min-h-screen bg-background">
    <PageSEO title="Booking Management | James Blond Rentals" description="James Blond staff fleet and operations workspace." canonical="/admin/management" noindex />
    <header className="management-shell-bar sticky top-0 z-50 flex h-14 items-center justify-between gap-3 px-3 sm:px-4">
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <Button size="icon" variant="ghost" className="management-shell-button hidden md:inline-flex" aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'} onClick={() => setCollapsed(!collapsed)}>{collapsed ? <PanelLeftOpen className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}</Button>
        <Link to="/admin/management" className="management-product flex min-w-0 items-center gap-3"><span className="management-brand-mark"><Car className="h-5 w-5" /></span><span className="min-w-0"><span className="block truncate text-sm font-semibold">James Blond Rentals</span><span className="management-product-subtitle hidden sm:block">Booking Management</span></span></Link>
      </div>
      <div className="hidden lg:flex items-center text-xs"><span>Operations</span><ChevronRight className="mx-2 h-3.5 w-3.5" /><span className="font-semibold">{activeSection.label}</span></div>
      <div className="flex items-center gap-2">{staffAccess.menu('reservation:enquiry') && <Button variant="ghost" size="sm" className="management-shell-button" aria-label="Reservation quick search" onClick={() => setQuickSearchOpen(true)}><Search className="h-4 w-4" /><span className="hidden sm:inline">Reservation quick search</span></Button>}<Badge className="management-shell-badge hidden sm:inline-flex" variant="outline"><ShieldCheck className="mr-1.5 h-3 w-3" />Staff workspace</Badge><Button variant="ghost" size="sm" className="management-shell-button" aria-label="Report a defect" onClick={() => switchTab('defects')}><Bug className="mr-1.5 h-4 w-4" /><span className="hidden lg:inline">Report a defect</span></Button><Button variant="ghost" size="sm" className="management-shell-button" aria-label="Change password" onClick={() => setPasswordChangeOpen(true)}><KeyRound className="mr-1.5 h-4 w-4" /><span className="hidden sm:inline">Change password</span></Button><Button variant="ghost" size="sm" className="management-shell-button" onClick={() => void signOut()}><LogOut className="mr-1.5 h-4 w-4" />Log out</Button></div>
    </header>
    <nav className="management-module-strip sticky top-14 z-40" aria-label="Booking management modules">
      <div className="management-module-strip-inner">{moduleLinks.filter(m => canOpen(m.id)).map(module => {
        const active = tab === module.id || (module.id === 'vehicles' && (tab === 'vehicle-status' || tab === 'vehicle-costs')) || (module.id === 'company' && ['locations', 'category-types', 'categories', 'extras'].includes(tab));
        return <Button key={module.id} variant="ghost" className="management-module-link" aria-current={active ? 'page' : undefined} onClick={() => switchTab(module.id)}><module.icon className="h-5 w-5" /><span>{module.label}</span></Button>;
      })}</div>
    </nav>
    <div className="flex min-h-[calc(100vh-8rem)]">
      <aside className={`${collapsed ? 'w-[68px]' : 'w-[248px]'} management-sidebar sticky top-32 hidden h-[calc(100vh-8rem)] shrink-0 flex-col border-r transition-[width] md:flex`}>
        <nav aria-label="Management sections" className="management-navigation flex-1 overflow-y-auto py-3">
          {sectionGroups.filter(group=>group.items.some(canOpen)).map(group => <div key={group.label} className="management-nav-group">{!collapsed && <p className="management-nav-label">{group.label}</p>}{group.items.filter(canOpen).map(id => { const s = sections.find(item => item.id === id); if (!s) return null; return <Button key={s.id} variant="ghost" className={`management-nav-item w-full ${collapsed ? 'justify-center px-0' : 'justify-start'}`} title={s.label} aria-current={tab === s.id ? 'page' : undefined} aria-label={s.label} onClick={() => switchTab(s.id)}><s.icon className="h-4 w-4 shrink-0" />{!collapsed && <span className="ml-3 truncate">{s.label}</span>}</Button>; })}</div>)}
        </nav>
        <div className="management-sidebar-footer">{!collapsed && <><span className="management-environment-dot" /><span>Staff administration</span></>}</div>
      </aside>
      <div className="min-w-0 flex-1">
        <nav className="management-mobile-nav flex gap-1 overflow-x-auto border-b bg-card p-2 md:hidden" aria-label="Mobile management sections">{visibleSections.map(s => <Button key={s.id} className="shrink-0" size="sm" variant={tab === s.id ? 'secondary' : 'ghost'} onClick={() => switchTab(s.id)}><s.icon className="mr-2 h-4 w-4" />{s.label}</Button>)}</nav>
        <main className="management-page mx-auto w-full max-w-[1800px] p-4 md:p-6">
          <div className="management-page-header">
            <div className="min-w-0"><p className="management-page-kicker">Booking Management <span>/</span> {activeSection.label}</p><h1>{activeSection.label}</h1><p className="management-page-description">{activeSection.description}</p></div>
            <div className="management-page-actions"><Button variant="outline" size="icon" aria-label="Refresh workspace" onClick={refresh} disabled={fetching}><RefreshCw className={`h-4 w-4 ${fetching ? 'animate-spin' : ''}`} /></Button>{(tab === 'overview' || tab === 'vehicles') && canOpen('vehicles') && <Button onClick={() => setEditing(null)}><Plus className="mr-2 h-4 w-4" />Add vehicle</Button>}</div>
          </div>
          {tab === 'defects' ? <BookingDefectLog userId={user.id} canManage={staffAccess.companyAdmin} /> : tab === 'vehicle-costs' ? <VehicleCosts userId={user.id} canManage={staffAccess.companyAdmin} vehicles={vehicles} /> : error ? <div role="alert" className="management-alert"><p className="text-destructive">Fleet records could not be loaded. {error.message}</p><Button variant="outline" className="mt-3" onClick={refresh}>Try again</Button></div> : fetching ? <Skeleton className="h-72 w-full" /> : <>
            {tab === 'overview' && <BookingManagementOverview
              userId={user.id}
              displayName={staffAccess.record?.first_name?.trim() || user.user_metadata?.first_name?.trim() || (user.user_metadata?.full_name || user.user_metadata?.name || '').trim().split(/\s+/)[0] || 'Staff member'}
              vehicles={vehicles}
              branches={branches}
              onNavigate={switchTab}
              onDesk={view => { if (staffAccess.allowed('reservations')) setParams({ view: 'reservations', desk: view }); }}
              onActivity={(kind, location, date) => { if (canOpen('daily-activity')) setParams({ view: 'daily-activity', activity: kind, 'activity-location': location, 'activity-date': date }); }}
              onAddVehicle={() => { if (canOpen('vehicles')) setEditing(null); }}
            />}
            {(tab === 'vehicles' || tab === 'compliance') && <section><div className="management-toolbar flex flex-wrap gap-3"><div className="w-full sm:w-72"><label htmlFor="fleet-search" className="management-filter-label">Search fleet</label><div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input id="fleet-search" className="pl-9" aria-label="Search fleet" placeholder="Registration, model or fleet number" value={query} onChange={e => setQuery(e.target.value)} /></div></div><div><label htmlFor="fleet-location-filter" className="management-filter-label">Location</label><select id="fleet-location-filter" aria-label="Filter location" className="management-native-select max-w-full" value={branch} onChange={e => setBranch(e.target.value)}><option value="">All locations</option>{branches.map(b => <option key={b.id} value={b.code}>{b.name}</option>)}</select></div><div><label htmlFor="fleet-status-filter" className="management-filter-label">Register status</label><select id="fleet-status-filter" aria-label="Filter fleet status" className="management-native-select" value={status} onChange={e => setStatus(e.target.value)}><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select></div><span className="management-record-count">{filtered.length} vehicles</span></div>{fleetTable(filtered, tab === 'compliance')}</section>}
            {tab === 'staff' && <BookingStaffManagement userId={user.id} locations={branches} />}
            {tab === 'company' && <BookingCompanySettings userId={user.id} />}
            {tab === 'system-parameters' && <BookingSystemParameters userId={user.id} />}
            {tab === 'vehicle-status' && <VehicleStatus key={user.id} vehicles={vehicles} branches={branches} />}
            {tab === 'system-setup' && <BookingSystemSetup userId={user.id} selected={params.get('setup')} onSelect={key => setParams(key ? { view: 'system-setup', setup: key } : { view: 'system-setup' })} />}
            {tab === 'reservations' && <ReservationDesk userId={user.id} locations={branches} categories={categories} vehicles={vehicles} search={reservationSearch} onSearch={searchBookings} onQuickSearch={() => setQuickSearchOpen(true)} />}
            {tab === 'daily-activity' && <BookingDailyActivity userId={user.id} branches={branches} categories={categories} vehicles={vehicles} />}
            {tab === 'reports' && <BookingReports userId={user.id} branches={branches} categories={categories} vehicles={vehicles} />}
            {tab === 'locations' && <BookingSetupDirectory kind="location" userId={user.id} onSaved={refresh} />}
            {tab === 'category-types' && <BookingSetupDirectory kind="type" userId={user.id} onSaved={refresh} />}
            {tab === 'categories' && <BookingSetupDirectory kind="category" userId={user.id} onSaved={refresh} />}
            {tab === 'agencies' && <BookingAgencies />}
            {tab === 'extras' && <FleetExtraItems branches={branches} userId={user.id} />}
          </>}
        </main>
      </div>
    </div>
    {canOpen('vehicles') && editing !== undefined && <FleetVehicleEditor vehicle={editing} branches={branches} categories={categories} onClose={() => setEditing(undefined)} onSaved={refresh} />}
    {staffAccess.menu('reservation:enquiry') && quickSearchOpen && <ReservationQuickSearch onClose={() => setQuickSearchOpen(false)} onSearch={searchBookings} />}
    <StaffPasswordChange open={passwordChangeOpen} onOpenChange={setPasswordChangeOpen} />
  </div>;
}
