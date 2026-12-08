import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { addDays, format, parseISO, subYears } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { dashboardRevenue, rentalMoney } from '@/lib/dashboard-revenue';

export default function ForwardRevenue({ userId, branch }: { userId: string; branch: string }) {
  const [days, setDays] = useState<30 | 365>(30);
  const { data: snapshot, isLoading, error, refetch } = useQuery({
    queryKey: ['booking-dashboard-revenue', userId],
    queryFn: async () => {
      const response = await supabase.from('booking_dashboard_revenue_snapshots').select('id,snapshot_date,data,methodology').order('snapshot_date', { ascending: false }).limit(1).maybeSingle();
      if (response.error) throw response.error;
      return response.data;
    },
  });
  if (isLoading) return <Skeleton className="h-60" />;
  if (error) return <div role="alert" className="text-xs text-destructive">Revenue could not be loaded.<Button variant="link" size="sm" onClick={() => refetch()}>Try again</Button></div>;
  if (!snapshot) return <p className="management-dashboard-empty">No revenue export available.</p>;
  const values = dashboardRevenue(snapshot.data, days, branch);
  const from = parseISO(snapshot.snapshot_date);
  const priorFrom = subYears(from, 1);
  const range = (start: Date) => `${format(start, 'dd MMM yyyy')} – ${format(addDays(start, days), 'dd MMM yyyy')}`;
  return <section aria-label="Forward rental revenue" className="management-forward-revenue">
    <div className="flex gap-1 mb-3" role="group" aria-label="Revenue period">{([30, 365] as const).map(value => <Button key={value} size="sm" variant={days === value ? 'secondary' : 'ghost'} aria-pressed={days === value} onClick={() => setDays(value)}>{value} days</Button>)}</div>
    <p className="text-xs text-muted-foreground mb-3">Export: {format(from, 'dd MMM yyyy')} · NZD rental value incl. GST</p>
    {!values ? <p className="management-dashboard-empty">No revenue records for this location.</p> : <>
      <dl className="management-revenue-totals">
        <div><dt>Forward booked</dt><dd>{rentalMoney(values.current)}</dd><span>{values.current_count} reservations</span></div>
        <div><dt>Last year recorded</dt><dd>{values.prior === null ? 'Unavailable' : rentalMoney(values.prior)}</dd><span>{values.prior_count === null ? 'Incomplete export' : `${values.prior_count} bookings`}</span></div>
      </dl>
      <div className="management-revenue-chart" aria-label="Forward booked versus last-year recorded rental revenue">
        <ResponsiveContainer width="100%" height="100%"><BarChart data={[{ name: `${days} days`, current: values.current, prior: values.prior }]} margin={{ top: 8, right: 5, left: -5, bottom: 0 }} barGap={12}>
          <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 10 }} />
          <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 9 }} width={52} tickFormatter={value => value >= 1000 ? `$${(value / 1000).toLocaleString('en-NZ')}k` : `$${value}`} />
          <Tooltip formatter={value => rentalMoney(Number(value))} contentStyle={{ borderRadius: 2, fontSize: 11 }} />
          <Bar dataKey="current" name="Forward booked" fill="hsl(var(--primary))" maxBarSize={58} />
          <Bar dataKey="prior" name="Last year recorded" fill="hsl(var(--management-on-hire))" maxBarSize={58} />
        </BarChart></ResponsiveContainer>
      </div>
      <div className="management-revenue-legend"><span><i className="management-dot-available" />Forward booked</span><span><i className="management-dot-on-hire" />Last year recorded</span></div>
      <div className="management-revenue-periods"><p><strong>Forward:</strong> {range(from)}</p><p><strong>Last year:</strong> {range(priorFrom)}</p></div>
      {values.prior === null && <p className="management-revenue-notice">Last year's annual comparison needs the remaining 2026 export; no total has been estimated.</p>}
      {(values.unpriced > 0 || (values.prior_unpriced ?? 0) > 0) && <p className="management-revenue-notice">{values.unpriced} forward and {values.prior_unpriced ?? 0} historical bookings have no rental value.</p>}
      <p className="management-revenue-footnote">Rental only; excludes insurance, extras, bonds and payments. Last year is recorded hire value, not what was booked at this point last year.</p>
    </>}
  </section>;
}