import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { rentalMoney } from '@/lib/dashboard-revenue';
import { monthlyReceipts } from '@/lib/monthly-receipts';

export default function MonthlyReceipts({ userId }: { userId: string }) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['booking-dashboard-revenue', userId],
    queryFn: async () => {
      const response = await supabase.from('booking_dashboard_revenue_snapshots').select('id,snapshot_date,data,methodology').order('snapshot_date', { ascending: false }).limit(1).maybeSingle();
      if (response.error) throw response.error;
      return response.data;
    },
  });
  const [month, setMonth] = useState('');
  if (isLoading) return <Skeleton className="h-60" />;
  if (error) return <div role="alert" className="text-xs text-destructive">Receipts could not be loaded.<Button variant="link" size="sm" onClick={() => refetch()}>Try again</Button></div>;
  const report = monthlyReceipts(data?.data);
  if (!report.months.length) return <p className="management-dashboard-empty">No receipts export available.</p>;
  const selected = month && report.months.includes(month) ? month : report.months[report.months.length - 1];
  const { rows, totals } = report.forMonth(selected);
  return <section aria-label="Monthly receipts">
    <label htmlFor="receipts-month" className="management-filter-label">Payment month</label>
    <select id="receipts-month" className="management-native-select mb-4" value={selected} onChange={e => setMonth(e.target.value)}>{report.months.map(value => <option key={value} value={value}>{format(parseISO(`${value}-01`), 'MMMM yyyy')}</option>)}</select>
    <Table><TableHeader><TableRow><TableHead>Payment type</TableHead><TableHead className="text-right">Receipts</TableHead><TableHead className="text-right">Received</TableHead><TableHead className="text-right">Refunds</TableHead><TableHead className="text-right">Refunded</TableHead><TableHead className="text-right">Net</TableHead></TableRow></TableHeader>
      <TableBody>{rows.map(row => <TableRow key={row.type}><TableCell>{row.type}</TableCell><TableCell className="text-right">{row.receipts}</TableCell><TableCell className="text-right">{rentalMoney(row.received)}</TableCell><TableCell className="text-right">{row.refunds}</TableCell><TableCell className="text-right">{rentalMoney(row.refunded)}</TableCell><TableCell className="text-right font-medium">{rentalMoney(row.net)}</TableCell></TableRow>)}</TableBody>
      <TableFooter><TableRow><TableCell>Total</TableCell><TableCell className="text-right">{totals.receipts}</TableCell><TableCell className="text-right">{rentalMoney(totals.received)}</TableCell><TableCell className="text-right">{totals.refunds}</TableCell><TableCell className="text-right">{rentalMoney(totals.refunded)}</TableCell><TableCell className="text-right">{rentalMoney(totals.net)}</TableCell></TableRow></TableFooter>
    </Table>
    <p className="management-revenue-footnote mt-3">RCM payment lines by payment date and type, including bonds and their refunds. Covers bookings with pickups from 8 Dec 2025, so early-2026 months can miss payments for older bookings. Not bank settlement.</p>
  </section>;
}
