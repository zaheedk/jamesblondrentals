import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { RefreshCw, Save, TrendingDown, TrendingUp, Check } from 'lucide-react';
import { toast } from 'sonner';
import type { SetupConfigRecord } from '@/lib/booking-system-setup';
import { searchUrl } from '../../../supabase/functions/_shared/competitor-rates';
import { buildRateGrid, manageableLocations, type ManagedStaff } from '@/lib/rate-grid';
import { adviceChanges, recommendRates, strategyLabels, type BandAdvice, type MarketQuote, type Strategy } from '@/lib/competitor-pricing';

type Dir = { id: string; name: string };
type Watch = { id: string; location_id: string; category_id: string; market_code: string; class_match: string[]; strategy: Strategy; offset_percent: number; floor_rate: number; ceiling_rate: number | null };
type Search = { market_code: string; collected_on: string; status: string; created_at: string };
const money = (v: number | null | undefined, digits = 0) => v == null ? '—' : new Intl.NumberFormat('en-NZ', { style: 'currency', currency: 'NZD', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);
const fmtDate = (d: unknown) => d ? new Date(String(d).slice(0, 10) + 'T00:00:00').toLocaleDateString('en-NZ', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const nzToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Pacific/Auckland' }).format(new Date());

export default function CompetitorRates({ records, locations, categories, staff, onSaved }: { records: SetupConfigRecord[]; locations: Dir[]; categories: Dir[]; staff: ManagedStaff; onSaved: () => void }) {
  const [params, setParams] = useSearchParams();
  const client = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: ['competitor-rates'], queryFn: async () => {
    const w = await supabase.from('competitor_rate_watches').select('*').eq('active', true); if (w.error) throw w.error;
    const s = await supabase.from('competitor_rate_searches').select('market_code,collected_on,status,created_at').order('collected_on', { ascending: false }).order('created_at', { ascending: false }).limit(300); if (s.error) throw s.error;
    // Each market shows the newest day that found prices.
    const latest = new Map<string, string>();
    for (const r of s.data as Search[]) if (r.status === 'done' && !latest.has(r.market_code)) latest.set(r.market_code, r.collected_on);
    const quotes: (MarketQuote & { market_code: string })[] = [];
    for (const [market, day] of latest) {
      const q = await supabase.from('competitor_rate_quotes').select('market_code,pickup_date,days,daily_rate,supplier,vehicle,vehicle_class').eq('market_code', market).eq('collected_on', day).order('pickup_date').order('days').order('daily_rate').limit(1000); if (q.error) throw q.error;
      quotes.push(...q.data.map(x => ({ ...x, daily_rate: Number(x.daily_rate) })));
    }
    return { watches: w.data as unknown as Watch[], searches: s.data as Search[], latest, quotes };
  } });
  const allowed = useMemo(() => manageableLocations(locations, staff).map(l => l.id), [locations, staff]);
  const watches = useMemo(() => (data?.watches || []).filter(w => allowed.includes(w.location_id)), [data, allowed]);
  const watch = watches.find(w => w.id === params.get('cw')) || watches[0];
  const [edit, setEdit] = useState<Partial<Record<'strategy' | 'offset_percent' | 'floor_rate' | 'ceiling_rate', string>>>({});
  const [skip, setSkip] = useState<Record<string, boolean>>({});
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState('');
  const [progress, setProgress] = useState('');
  const [showQuotes, setShowQuotes] = useState(false);

  const bands = useMemo(() => records.filter(r => r.kind === 'rate_band' && r.active).map(b => ({ id: b.id, name: b.name, from: Number(b.data.from_day), to: Number(b.data.to_day) })).sort((a, b) => a.from - b.from), [records]);
  const today = nzToday();
  const seasons = useMemo(() => !watch ? [] : records.filter(r => r.kind === 'season' && r.active && r.data.location_id === watch.location_id && r.data.start_date && String(r.data.end_date) > today).sort((a, b) => String(a.data.start_date).localeCompare(String(b.data.start_date))), [records, watch, today]);
  if (isLoading) return <Skeleton className="h-72 w-full" />;
  if (error || !data) return <div role="alert" className="management-alert">Competitor prices could not be loaded. {error?.message}</div>;
  if (!watch) return <div role="alert" className="management-alert">No competitor price tracking is set up for your location.</div>;

  const name = (id: string, list: Dir[]) => list.find(x => x.id === id)?.name || 'Unknown';
  const settings = {
    strategy: (edit.strategy as Strategy) || watch.strategy,
    offset_percent: edit.offset_percent !== undefined ? Number(edit.offset_percent) : Number(watch.offset_percent),
    floor_rate: edit.floor_rate !== undefined ? Number(edit.floor_rate) : Number(watch.floor_rate),
    ceiling_rate: edit.ceiling_rate !== undefined ? (edit.ceiling_rate.trim() === '' ? null : Number(edit.ceiling_rate)) : watch.ceiling_rate == null ? null : Number(watch.ceiling_rate),
  };
  const settingsValid = settings.offset_percent >= 0 && settings.offset_percent <= 50 && settings.floor_rate >= 1 && settings.floor_rate <= 100000 && (settings.ceiling_rate == null || (settings.ceiling_rate >= settings.floor_rate && settings.ceiling_rate <= 100000));
  const dirty = Object.keys(edit).length > 0;
  const fresh = data.latest.get(watch.market_code) === today;
  const quotes = data.quotes.filter(q => q.market_code === watch.market_code && watch.class_match.some(c => c.toLowerCase() === q.vehicle_class.toLowerCase()));
  const collectedOn = data.latest.get(watch.market_code);
  const failedToday = data.searches.filter(s => s.market_code === watch.market_code && s.collected_on === today && s.status === 'failed').length;
  const choose = (id: string) => { setEdit({}); setSkip({}); setParams(p => { const n = new URLSearchParams(p); n.set('cw', id); return n; }); };
  const reload = () => client.invalidateQueries({ queryKey: ['competitor-rates'] });

  const saveSettings = async () => {
    if (!settingsValid) return toast.error('Check the percentage and the minimum and maximum rates');
    setBusy('settings');
    const { error } = await supabase.from('competitor_rate_watches').update(settings).eq('id', watch.id);
    setBusy('');
    if (error) return toast.error(error.message);
    toast.success('Pricing rule saved'); setEdit({}); reload();
  };
  const collect = async () => {
    setBusy('collect'); setProgress('Checking prices…');
    try {
      // Each call prices a few hires; stop when none remain or a call makes no progress.
      for (let i = 0; i < 12; i++) {
        const { data: r, error } = await supabase.functions.invoke('competitor-rates', { body: { action: 'collect' } });
        if (error) throw new Error(error instanceof FunctionsHttpError ? await error.context.text() : error.message);
        setProgress(`Checked ${r.planned - r.remaining} of ${r.planned} hires…`);
        if (!r.remaining || !r.checked) break;
      }
      toast.success('Competitor prices updated');
    } catch (e) { toast.error('Price check failed: ' + (e as Error).message); }
    setBusy(''); setProgress(''); reload();
  };
  const sections = seasons.map(s => {
    const season = { id: s.id, start: String(s.data.start_date), end: String(s.data.end_date) };
    const grid = buildRateGrid(records, watch.location_id, s.id)[watch.category_id] || {};
    const advice = recommendRates(season, bands, quotes, settings);
    const changes = settingsValid ? adviceChanges(watch.category_id, advice, grid, b => !skip[s.id + '|' + b]) : [];
    return { record: s, season, grid, advice, changes };
  });
  const pending = sections.find(x => x.record.id === confirm);
  const apply = async () => {
    if (!pending?.changes.length) return setConfirm(null);
    setBusy('apply');
    const { error } = await supabase.rpc('booking_rate_grid_save' as never, { _location: watch.location_id, _season: pending.record.id, _rates: pending.changes } as never);
    setBusy('');
    if (error) return toast.error(error.message.includes('changed while') ? 'Someone else changed these rates. Reload and try again.' : error.message);
    toast.success(`${pending.changes.length} rate${pending.changes.length === 1 ? '' : 's'} updated. The website and brokers pick them up within about 5 minutes.`);
    setConfirm(null); onSaved();
  };

  return <div className="space-y-4">
    <div className="management-toolbar flex flex-wrap gap-3 items-end">
      <div className="w-full sm:w-96"><p className="management-filter-label">Location and vehicle</p>
        <Select value={watch.id} onValueChange={choose} disabled={watches.length < 2}><SelectTrigger aria-label="Tracked location and vehicle"><SelectValue /></SelectTrigger><SelectContent>{watches.map(w => <SelectItem key={w.id} value={w.id}>{name(w.location_id, locations)} · {name(w.category_id, categories)}</SelectItem>)}</SelectContent></Select></div>
      <div className="text-sm pb-1.5"><p className="management-filter-label">Competitor prices</p>
        <p>{collectedOn ? <>Last checked {fmtDate(collectedOn)} · {quotes.length} prices for {watch.class_match.join(', ')}</> : 'Not checked yet'}{collectedOn && !fresh && <Badge variant="outline" className="ml-2">Older prices · check again before applying</Badge>}{failedToday > 0 && <Badge variant="outline" className="ml-2">{failedToday} check{failedToday === 1 ? '' : 's'} failed today</Badge>}</p></div>
      <div className="sm:ml-auto flex items-center gap-3"><span className="text-sm text-muted-foreground" role="status">{progress}</span><Button variant="outline" onClick={collect} disabled={!!busy}><RefreshCw className={`h-4 w-4 mr-2 ${busy === 'collect' ? 'animate-spin' : ''}`} />Check prices now</Button></div>
    </div>

    <div className="border bg-card p-3 flex flex-wrap items-end gap-3 text-sm">
      <div className="w-full sm:w-60"><p className="management-filter-label">Pricing position</p>
        <Select value={settings.strategy} onValueChange={v => setEdit(e => ({ ...e, strategy: v }))}><SelectTrigger aria-label="Pricing position"><SelectValue /></SelectTrigger><SelectContent>{(Object.keys(strategyLabels) as Strategy[]).map(k => <SelectItem key={k} value={k}>{strategyLabels[k]}</SelectItem>)}</SelectContent></Select></div>
      {settings.strategy !== 'match_median' && <div><p className="management-filter-label">Percent under</p><Input className="w-24" inputMode="decimal" aria-label="Percent under" value={edit.offset_percent ?? String(watch.offset_percent)} onChange={e => setEdit(x => ({ ...x, offset_percent: e.target.value }))} /></div>}
      <div><p className="management-filter-label">Minimum rate per day ($)</p><Input className="w-32" inputMode="decimal" aria-label="Minimum rate per day" value={edit.floor_rate ?? String(watch.floor_rate)} onChange={e => setEdit(x => ({ ...x, floor_rate: e.target.value }))} /></div>
      <div><p className="management-filter-label">Maximum rate per day ($)</p><Input className="w-32" inputMode="decimal" aria-label="Maximum rate per day" placeholder="No limit" value={edit.ceiling_rate ?? (watch.ceiling_rate == null ? '' : String(watch.ceiling_rate))} onChange={e => setEdit(x => ({ ...x, ceiling_rate: e.target.value }))} /></div>
      {dirty && <div className="flex gap-2"><Button variant="outline" onClick={() => setEdit({})}>Cancel</Button><Button onClick={saveSettings} disabled={busy === 'settings' || !settingsValid}><Save className="h-4 w-4 mr-2" />Save rule</Button></div>}
      <p className="text-muted-foreground max-w-md sm:ml-auto">Recommendations compare your hire rate per day with other suppliers’ listed prices for the same hire. Nothing changes until you apply a season.</p>
    </div>

    {!collectedOn && <p className="border bg-card py-10 text-center text-sm text-muted-foreground">No competitor prices have been collected yet. Press “Check prices now” — it takes a couple of minutes.</p>}
    {collectedOn && sections.map(({ record, grid, advice, changes }) => <div key={record.id} className="management-table bg-card border overflow-x-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 border-b"><div><p className="font-semibold text-sm">{record.name}</p><p className="text-xs text-muted-foreground">{fmtDate(record.data.start_date)} – {fmtDate(record.data.end_date)} · per day, GST incl.</p></div>
        <Button onClick={() => setConfirm(record.id)} disabled={!changes.length || !!busy || !fresh || dirty}><Check className="h-4 w-4 mr-2" />Apply recommended rates{changes.length ? ` (${changes.length})` : ''}</Button></div>
      <table className="w-full text-sm"><thead><tr className="border-b">
        <th className="w-10" /><th className="text-left">Hire length</th><th className="text-right">Our rate</th><th className="text-right">Cheapest</th><th className="text-right">Typical</th><th className="text-right">Prices found</th><th className="text-right">Recommended</th><th className="text-left">Change</th>
      </tr></thead><tbody>{advice.map((a: BandAdvice) => { const ours = grid[a.band]?.value ?? null; const diff = a.recommended != null && ours != null ? a.recommended - ours : null; const key = record.id + '|' + a.band; const band = bands.find(b => b.id === a.band);
        return <tr key={a.band} className="border-b last:border-0">
          <td className="text-center">{a.recommended != null && a.recommended !== ours && <Checkbox aria-label={`Apply ${band?.name} in ${record.name}`} checked={!skip[key]} onCheckedChange={v => setSkip(s => ({ ...s, [key]: v !== true }))} />}</td>
          <td className="font-medium">{band?.name}</td>
          <td className="text-right tabular-nums">{money(ours, 2)}</td>
          <td className="text-right tabular-nums">{money(a.lowest)}</td>
          <td className="text-right tabular-nums">{money(a.median)}</td>
          <td className="text-right tabular-nums">{a.count}</td>
          <td className="text-right tabular-nums font-semibold">{money(a.recommended)}</td>
          <td>{a.recommended == null ? <span className="text-muted-foreground">{a.note}</span> : diff == null ? <span>New rate{a.note && <span className="text-muted-foreground"> · {a.note}</span>}</span> : diff === 0 ? <span className="text-muted-foreground">No change</span> : <span className="inline-flex items-center gap-1.5">{diff < 0 ? <TrendingDown className="h-3.5 w-3.5" /> : <TrendingUp className="h-3.5 w-3.5" />}{diff < 0 ? '−' : '+'}{money(Math.abs(diff), Number.isInteger(diff) ? 0 : 2)}{a.note && <span className="text-muted-foreground"> · {a.note}</span>}</span>}</td>
        </tr>; })}</tbody></table>
    </div>)}
    {collectedOn && !sections.length && <p className="border bg-card py-10 text-center text-sm text-muted-foreground">This location has no current or upcoming seasons to price.</p>}

    <p className="text-xs text-muted-foreground">Source: Rentalcars.com · Christchurch Airport (CHC), age 30, 10am pickup and return. Prices are listed totals divided by days and may include supplier fees. Central uses the airport market as a comparison, not a city pickup quote. Each current and upcoming season is sampled at one hire length per band; these are recommendations, not exact-date quotes.</p>
    {collectedOn && <div className="border bg-card">
      <button type="button" className="w-full text-left p-3 text-sm font-medium flex justify-between" aria-expanded={showQuotes} onClick={() => setShowQuotes(v => !v)}><span>Competitor prices found ({quotes.length})</span><span className="text-muted-foreground">{showQuotes ? 'Hide' : 'Show'}</span></button>
      {showQuotes && <div className="management-table border-t overflow-x-auto max-h-[28rem]"><table className="w-full text-sm"><thead><tr className="border-b"><th className="text-left">Pickup</th><th className="text-right">Days</th><th className="text-left">Supplier</th><th className="text-left">Vehicle</th><th className="text-right">Per day</th><th className="text-left">Source</th></tr></thead>
        <tbody>{quotes.map((q, i) => <tr key={i} className="border-b last:border-0"><td>{fmtDate(q.pickup_date)}</td><td className="text-right tabular-nums">{q.days}</td><td>{q.supplier || '—'}</td><td>{q.vehicle || q.vehicle_class}</td><td className="text-right tabular-nums">{money(q.daily_rate, 2)}</td><td><a className="text-primary underline underline-offset-2" href={searchUrl(watch.market_code, 'suvs', { pickup: q.pickup_date, days: q.days })} target="_blank" rel="noopener noreferrer">View search</a></td></tr>)}</tbody></table></div>}
    </div>}

    <Dialog open={!!pending} onOpenChange={o => { if (!o) setConfirm(null); }}>
      <DialogContent className="max-w-md"><DialogHeader><DialogTitle>Apply recommended rates</DialogTitle><DialogDescription>{name(watch.location_id, locations)} · {name(watch.category_id, categories)} · {pending?.record.name}</DialogDescription></DialogHeader>
        <div className="text-sm divide-y">{pending?.changes.map(c => <div key={c.band_id} className="flex justify-between py-2"><span>{bands.find(b => b.id === c.band_id)?.name}</span><span className="tabular-nums">{money(pending.grid[c.band_id]?.value, 2)} → <strong>{money(c.daily_rate, 2)}</strong></span></div>)}</div>
        <p className="text-xs text-muted-foreground">These become the live hire rates on the website and for brokers within about 5 minutes. Earlier rates are kept in the rate history.</p>
        <DialogFooter><Button variant="outline" onClick={() => setConfirm(null)}>Cancel</Button><Button onClick={apply} disabled={busy === 'apply'}>{busy === 'apply' ? 'Applying…' : 'Apply rates'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </div>;
}
