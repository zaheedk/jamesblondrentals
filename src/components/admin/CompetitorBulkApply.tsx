import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, ListChecks } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { readCompetitorMarket } from '@/lib/competitor-rate-data';
import { adviceChanges, bulkAdviceChanges, recommendRates, watchPricingSettings, type CompetitorWatch } from '@/lib/competitor-pricing';
import { buildRateGrid } from '@/lib/rate-grid';
import type { SetupConfigRecord } from '@/lib/booking-system-setup';

type Dir = { id: string; name: string };
type Band = { id: string; name: string; from: number; to: number };
const money = (v: number | null | undefined) => v == null ? '—' : new Intl.NumberFormat('en-NZ', { style: 'currency', currency: 'NZD', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
const nzToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Pacific/Auckland' }).format(new Date());

export default function CompetitorBulkApply({ open, onOpenChange, location, watches, records, seasons, bands, categories, onSaved }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  location: Dir;
  watches: CompetitorWatch[];
  records: SetupConfigRecord[];
  seasons: SetupConfigRecord[];
  bands: Band[];
  categories: Dir[];
  onSaved: () => void;
}) {
  const today = nzToday();
  const [seasonId, setSeasonId] = useState(seasons[0]?.id || '');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const season = seasons.find(s => s.id === seasonId) || seasons[0];
  const categoryName = (id: string) => categories.find(c => c.id === id)?.name || 'Unknown category';
  const market = useQuery({
    queryKey: ['competitor-rates', 'bulk-market', watches.map(w => w.id).join('|'), today],
    enabled: open && watches.length > 0,
    queryFn: async () => Object.fromEntries(await Promise.all(watches.map(async w => [w.id, await readCompetitorMarket(w, today)] as const))),
  });

  const rows = useMemo(() => watches.map(watch => {
    const data = market.data?.[watch.id];
    const grid = season ? buildRateGrid(records, location.id, season.id)[watch.category_id] || {} : {};
    const seasonRange = season ? { id: season.id, start: String(season.data.start_date), end: String(season.data.end_date) } : null;
    const advice = data && seasonRange ? recommendRates(seasonRange, bands, data.quotes, watchPricingSettings(watch)) : [];
    const fresh = data?.day === today;
    const changes = fresh ? adviceChanges(watch.category_id, advice, grid, () => true) : [];
    const quoteCount = data && seasonRange ? data.quotes.filter(q => q.pickup_date >= seasonRange.start && q.pickup_date < seasonRange.end).length : 0;
    const hasRecommendation = advice.some(a => a.recommended != null);
    const note = !data ? 'Loading prices' : !fresh ? 'Run a price check today first' : !quoteCount ? `No ${watch.class_match.join(' or ')} prices in this season` : changes.length ? `${changes.length} rate${changes.length === 1 ? '' : 's'} ready` : hasRecommendation ? 'Recommended rates already applied' : 'Not enough matching prices for new rates';
    return { watch, categoryId: watch.category_id, advice, current: grid, grid, changes, quoteCount, fresh, note };
  }), [watches, market.data, season, records, location.id, bands, today]);

  const selectedRows = rows.filter(r => selected.has(r.watch.id) && r.changes.length);
  const changes = bulkAdviceChanges(selectedRows, () => true);
  const readyCount = rows.filter(r => r.changes.length).length;
  const chooseSeason = (id: string) => { setSeasonId(id); setSelected(new Set()); };
  const toggle = (id: string, checked: boolean) => setSelected(old => { const next = new Set(old); if (checked) next.add(id); else next.delete(id); return next; });
  const selectReady = () => setSelected(new Set(rows.filter(r => r.changes.length).map(r => r.watch.id)));

  const apply = async () => {
    if (!season || !changes.length) return;
    setSaving(true);
    const { error } = await supabase.rpc('booking_rate_grid_save' as never, { _location: location.id, _season: season.id, _rates: changes } as never);
    setSaving(false);
    if (error) return toast.error(error.message.includes('changed while') ? 'Someone else changed these rates. Close this window, reload and try again.' : error.message);
    toast.success(`${changes.length} rates updated across ${selectedRows.length} categories. The website and brokers pick them up within about 5 minutes.`);
    setSelected(new Set());
    onOpenChange(false);
    onSaved();
  };

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
      <DialogHeader><DialogTitle>Apply rates to multiple categories</DialogTitle><DialogDescription>{location.name} · Choose a season and categories. Each category uses its own saved pricing rule and competitor vehicle class.</DialogDescription></DialogHeader>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full sm:w-80"><p className="management-filter-label">Season</p><Select value={season?.id || ''} onValueChange={chooseSeason}><SelectTrigger aria-label="Bulk rate season"><SelectValue placeholder="Choose a season" /></SelectTrigger><SelectContent>{seasons.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select></div>
        <Button variant="outline" onClick={selectReady} disabled={!readyCount || market.isLoading}><ListChecks className="h-4 w-4 mr-2" />Select all with recommendations{readyCount ? ` (${readyCount})` : ''}</Button>
        <p className="text-xs text-muted-foreground sm:ml-auto">Only prices collected today can be applied.</p>
      </div>
      {market.isLoading && <Skeleton className="h-64 w-full" />}
      {market.error && <div role="alert" className="management-alert">Competitor prices could not be loaded. {(market.error as Error).message}</div>}
      {market.data && !season && <p className="border bg-card py-10 text-center text-sm text-muted-foreground">This location has no current or upcoming seasons to price.</p>}
      {market.data && season && <>
        <div className="management-table border overflow-x-auto">
          <table className="w-full text-sm"><thead><tr className="border-b"><th className="w-10" /><th className="text-left">Category</th><th className="text-right">Prices this season</th><th className="text-right">Rate changes</th><th className="text-left">Status</th></tr></thead>
            <tbody>{rows.map(row => <tr key={row.watch.id} className="border-b last:border-0">
              <td className="text-center"><Checkbox aria-label={`Select ${categoryName(row.watch.category_id)}`} disabled={!row.changes.length} checked={selected.has(row.watch.id) && !!row.changes.length} onCheckedChange={v => toggle(row.watch.id, v === true)} /></td>
              <td className="font-medium">{categoryName(row.watch.category_id)}<span className="block text-xs font-normal text-muted-foreground">{row.watch.class_match.join(', ')}</span></td>
              <td className="text-right tabular-nums">{row.quoteCount}</td>
              <td className="text-right tabular-nums">{row.changes.length}</td>
              <td className="text-muted-foreground">{row.note}</td>
            </tr>)}</tbody></table>
        </div>
        {selectedRows.length > 0 && <section className="space-y-2">
          <div><h3 className="font-semibold text-sm">Review every change</h3><p className="text-xs text-muted-foreground">Untick a category above to remove all of its changes.</p></div>
          <div className="management-table border overflow-x-auto max-h-80"><table className="w-full text-sm"><thead className="sticky top-0 bg-card"><tr className="border-b"><th className="text-left">Category</th><th className="text-left">Hire length</th><th className="text-right">Current</th><th className="text-right">New rate</th></tr></thead>
            <tbody>{selectedRows.flatMap(row => row.changes.map(change => <tr key={`${row.watch.id}|${change.band_id}`} className="border-b last:border-0"><td>{categoryName(row.watch.category_id)}</td><td>{bands.find(b => b.id === change.band_id)?.name}</td><td className="text-right tabular-nums">{money(row.grid[change.band_id]?.value)}</td><td className="text-right tabular-nums font-semibold">{money(change.daily_rate)}</td></tr>))}</tbody></table></div>
        </section>}
      </>}
      <DialogFooter className="items-center gap-3 border-t pt-4">
        <p className="text-xs text-muted-foreground sm:mr-auto">{selectedRows.length} categor{selectedRows.length === 1 ? 'y' : 'ies'} · {changes.length} rate{changes.length === 1 ? '' : 's'} selected</p>
        <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button onClick={apply} disabled={!changes.length || saving}>{saving ? 'Applying…' : <><Check className="h-4 w-4 mr-2" />Apply {changes.length || ''} rate{changes.length === 1 ? '' : 's'}</>}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
