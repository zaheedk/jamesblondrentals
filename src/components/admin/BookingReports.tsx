import { useBookingStaff } from '@/hooks/use-booking-staff';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, BarChart3, FileText, Search, Clock3 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { bookingReports, reportGroups } from '@/lib/booking-report-catalogue';
import type { ReportData } from '@/lib/booking-reports';
import BookingReportTable from './BookingReportTable';
import ForwardRevenue from './ForwardRevenue';
import MonthlyReceipts from './MonthlyReceipts';

export default function BookingReports({ userId, vehicles, branches, categories }: Pick<ReportData, 'vehicles' | 'branches' | 'categories'> & { userId: string }) {
  const access = useBookingStaff();
  const canReport = (id: string) => access.allowed('reports') && access.menu('report:' + id);
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [revenueBranch, setRevenueBranch] = useState('');
  const selected = bookingReports.find(report => report.id === params.get('report'));
  const allowedGroups = reportGroups.filter(name => bookingReports.some(r => r.group === name && canReport(r.id)));
  const group = allowedGroups.find(name => name === params.get('report-group')) || allowedGroups[0] || reportGroups[0];
  const open = (id: string) => setParams({ view: 'reports', report: id, 'report-group': group });
  const back = () => setParams({ view: 'reports', 'report-group': group });
  if (selected && !canReport(selected.id)) return <div role="alert" className="management-alert">Report access is restricted.</div>;
  if (selected) return <div>
    <div className="management-report-heading"><Button variant="outline" onClick={back}><ArrowLeft className="mr-2 h-4 w-4" />Report catalogue</Button><div><h2 className="text-lg font-semibold">{selected.name}</h2><p className="text-sm text-muted-foreground">{selected.group}</p></div><Badge variant={selected.mode === 'pending' ? 'outline' : 'secondary'}>{selected.mode === 'pending' ? 'Awaiting setup' : 'Saved records'}</Badge></div>
    {selected.mode === 'pending' ? <section className="management-report-pending"><Clock3 className="h-6 w-6 text-muted-foreground" /><h3 className="text-base font-semibold mt-3">{selected.name}</h3><p className="mt-2 text-sm text-muted-foreground">{selected.dependency}</p><p className="mt-3 text-sm">No report totals are available yet.</p></section> : selected.mode === 'activity' || selected.mode === 'sheet' ? <div className="management-report-pending"><p className="text-sm mb-4">{selected.scope}</p>{(selected.mode === 'sheet' ? access.menu('reservation:sheet') : access.allowed('daily-activity')) && <Button onClick={() => selected.mode === 'sheet' ? window.open(`${window.location.pathname}?view=reservations&desk=sheet`, '_blank', 'noopener') : setParams({ view: 'daily-activity' })}>Open {selected.mode === 'sheet' ? 'reservation sheet' : 'daily activity'}<ArrowUpRight className="ml-2 h-4 w-4" /></Button>}</div> : selected.mode === 'receipts' ? <MonthlyReceipts userId={userId} /> : selected.mode === 'revenue' ? <section className="management-report-revenue"><label htmlFor="report-revenue-location" className="management-filter-label">Pickup location</label><select id="report-revenue-location" className="management-native-select max-w-full mb-4" value={revenueBranch} onChange={e => setRevenueBranch(e.target.value)}><option value="">All locations</option>{branches.map(branch => <option key={branch.id} value={branch.code}>{branch.name}</option>)}</select><ForwardRevenue userId={userId} branch={revenueBranch} /></section> : <BookingReportTable key={selected.id} userId={userId} report={selected} vehicles={vehicles} branches={branches} categories={categories} />}
  </div>;
  const visible = bookingReports.filter(report => canReport(report.id) && (query ? report.name.toLowerCase().includes(query.toLowerCase()) : report.group === group) && (status === 'all' || (status === 'ready' ? report.mode !== 'pending' : report.mode === 'pending')));
  return <div>
    <Tabs value={group} onValueChange={next => { setQuery(''); setParams({ view: 'reports', 'report-group': next }); }}><TabsList className="management-workspace-tabs flex h-auto flex-wrap justify-start gap-1">{reportGroups.filter(name => bookingReports.some(r => r.group === name && canReport(r.id))).map(name => <TabsTrigger key={name} value={name}>{name}</TabsTrigger>)}</TabsList></Tabs>
    <div className="management-toolbar flex flex-wrap items-end gap-3 mt-4"><div className="w-full sm:w-80"><label htmlFor="report-catalogue-search" className="management-filter-label">Find a report</label><div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input id="report-catalogue-search" className="pl-9" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search all reports" /></div></div><div><label htmlFor="report-ready-filter" className="management-filter-label">Availability</label><select id="report-ready-filter" className="management-native-select" value={status} onChange={e => setStatus(e.target.value)}><option value="all">All reports</option><option value="ready">Saved-record reports</option><option value="pending">Awaiting setup</option></select></div><span className="management-record-count">{visible.length} reports</span></div>
    <div className="management-report-grid">{visible.map(report => <Button key={report.id} variant="ghost" className="management-report-tile" onClick={() => open(report.id)}><span className="management-report-icon">{report.mode === 'pending' ? <FileText className="h-5 w-5" /> : <BarChart3 className="h-5 w-5" />}</span><span className="min-w-0 flex-1 text-left"><strong>{report.name}</strong><small>{query ? report.group : report.mode === 'pending' ? 'Awaiting setup' : 'Saved records'}</small></span><ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground" /></Button>)}</div>
    {!visible.length && <p className="py-10 text-center text-muted-foreground">No matching reports.</p>}
  </div>;
}