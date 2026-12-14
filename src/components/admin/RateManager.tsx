import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Pencil, Save, X, Copy, Percent, AlertTriangle, ArrowRight, Grid3X3, Search } from 'lucide-react';
import { toast } from 'sonner';
import type { SetupConfigRecord } from '@/lib/booking-system-setup';
import { compareBookingCategories } from '@/lib/booking-category-order';
import { buildRateGrid, rateChanges, adjustRate, parseRateInput, rateOrderWarnings, manageableLocations, type ManagedStaff } from '@/lib/rate-grid';

type Dir = { id: string; name: string; code?: string | null };
type Draft = Record<string, Record<string, number | null>>;
const money = (v: number | null | undefined) => v == null ? '—' : new Intl.NumberFormat('en-NZ', { style: 'currency', currency: 'NZD' }).format(v);
const fmtDate = (d: unknown) => d ? new Date(String(d) + 'T00:00:00').toLocaleDateString('en-NZ', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

export default function RateManager({ records, locations, categories, staff, onSaved }: { records: SetupConfigRecord[]; locations: Dir[]; categories: Dir[]; staff: ManagedStaff; onSaved: () => void }) {
  const [params, setParams] = useSearchParams();
  const allowed = useMemo(() => manageableLocations(locations, staff), [locations, staff]);
  const location = allowed.some(l => l.id === params.get('rl')) ? params.get('rl')! : allowed[0]?.id || '';
  const seasons = useMemo(() => records.filter(r => r.kind === 'season' && r.active && r.data.location_id === location).sort((a, b) => String(a.data.start_date).localeCompare(String(b.data.start_date))), [records, location]);
  const today = new Date().toISOString().slice(0, 10);
  const current = seasons.find(s => String(s.data.start_date) <= today && today < String(s.data.end_date)) || seasons.find(s => String(s.data.start_date) > today) || seasons[seasons.length - 1];
  const seasonParam = params.get('rs');
  const season = seasonParam === 'default' ? null : seasons.find(s => s.id === seasonParam)?.id ?? current?.id ?? null;
  const seasonRecord = seasons.find(s => s.id === season);
  const bands = useMemo(() => records.filter(r => r.kind === 'rate_band' && r.active).sort((a, b) => Number(a.data.from_day) - Number(b.data.from_day)), [records]);
  const bandIds = bands.map(b => b.id);
  const saved = useMemo(() => buildRateGrid(records, location, season), [records, location, season]);
  const [showEmpty, setShowEmpty] = useState(false);
  const [filter, setFilter] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [text, setText] = useState<Record<string, string>>({});
  const [single, setSingle] = useState<string | null>(null);
  const [percent, setPercent] = useState('');
  const [copyFrom, setCopyFrom] = useState('');
  const [saving, setSaving] = useState(false);

  const setParam = (k: string, v: string) => { if (draft && !confirm('Discard unsaved rate changes?')) return; setDraft(null); setText({}); setParams(p => { const n = new URLSearchParams(p); n.set(k, v); if (k === 'rl') n.delete('rs'); return n; }); };
  const cats = useMemo(() => categories.filter(c => showEmpty || saved[c.id] || (draft && Object.values(draft[c.id] || {}).some(v => v != null))).filter(c => c.name.toLowerCase().includes(filter.toLowerCase())).sort((a, b) => compareBookingCategories(a.name, b.name)), [categories, saved, showEmpty, draft, filter]);
  const value = (c: string, b: string) => draft ? draft[c]?.[b] ?? null : saved[c]?.[b]?.value ?? null;
  const startEdit = (only?: string) => { const d: Draft = {}; for (const c of categories) { d[c.id] = {}; for (const b of bandIds) d[c.id][b] = saved[c.id]?.[b]?.value ?? null; } setDraft(d); setText({}); if (only) setSingle(only); };
  const changes = draft ? rateChanges(saved, draft) : [];
  const invalid = Object.values(text).some(t => parseRateInput(t) === 'invalid');
  const setCell = (c: string, b: string, t: string) => { setText(x => ({ ...x, [c + '|' + b]: t })); const v = parseRateInput(t); if (v !== 'invalid') setDraft(d => d && ({ ...d, [c]: { ...d[c], [b]: v } })); };
  const bulk = (fn: (c: string, b: string, v: number | null) => number | null, only?: string[]) => { setText({}); setDraft(d => { if (!d) return d; const n: Draft = {}; for (const [c, row] of Object.entries(d)) { n[c] = { ...row }; if (only && !only.includes(c)) continue; for (const b of bandIds) n[c][b] = fn(c, b, row[b] ?? null); } return n; }); };
  const visibleIds = cats.map(c => c.id);
  const applyPercent = () => { const p = Number(percent); if (!percent || !Number.isFinite(p) || Math.abs(p) > 100) return toast.error('Enter a percentage between -100 and 100'); bulk((_c, _b, v) => adjustRate(v, p), visibleIds); toast.success(`Adjusted ${visibleIds.length} categories by ${p}%. Review, then save.`); };
  const applyCopy = () => { if (!copyFrom) return; const src = buildRateGrid(records, location, copyFrom === 'default' ? null : copyFrom); bulk((c, b, v) => src[c]?.[b]?.value ?? v); toast.success('Rates copied into the grid. Review, then save.'); };
  const fillRight = (c: string) => { const d = draft?.[c]?.[bandIds[0]]; if (d == null) return; bulk((_c, _b) => d, [c]); };
  const cancel = () => { setDraft(null); setText({}); setSingle(null); };
  const save = async () => {
    if (!changes.length) return cancel();
    if (invalid) return toast.error('Fix the highlighted amounts first');
    setSaving(true);
    const { data, error } = await supabase.rpc('booking_rate_grid_save' as never, { _location: location, _season: season, _rates: changes } as never);
    setSaving(false);
    if (error) return toast.error(error.message.includes('changed while') ? 'Someone else changed these rates. Reload and try again.' : error.message);
    toast.success(`${data ?? changes.length} rates saved`); cancel(); onSaved();
  };

  if (!allowed.length) return <div role="alert" className="management-alert">You don’t have a location assigned for rate management.</div>;
  const editing = !!draft && !single;
  const locName = allowed.find(l => l.id === location)?.name;

  return <div className="space-y-3">
    <div className="management-toolbar flex flex-wrap gap-3 items-end">
      <div className="w-full sm:w-60"><p className="management-filter-label">Location</p>
        <Select value={location} onValueChange={v => setParam('rl', v)} disabled={allowed.length < 2}><SelectTrigger aria-label="Rate location"><SelectValue /></SelectTrigger><SelectContent>{allowed.map(l => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}</SelectContent></Select></div>
      <div className="w-full sm:w-80"><p className="management-filter-label">Season</p>
        <Select value={season ?? 'default'} onValueChange={v => setParam('rs', v)}><SelectTrigger aria-label="Rate season"><SelectValue /></SelectTrigger><SelectContent>{seasons.map(s => <SelectItem key={s.id} value={s.id}>{s.name} ({fmtDate(s.data.start_date)} – {fmtDate(s.data.end_date)}){s.id === current?.id ? ' · current' : ''}</SelectItem>)}<SelectItem value="default">Default rates (no season)</SelectItem></SelectContent></Select></div>
      <div className="w-full sm:w-56"><p className="management-filter-label">Find category</p><div className="relative"><Search className="h-4 w-4 absolute left-3 top-3 text-muted-foreground" /><Input className="pl-9" aria-label="Find category" value={filter} onChange={e => setFilter(e.target.value)} /></div></div>
      <label className="flex items-center gap-2 text-sm pb-2"><Checkbox checked={showEmpty} onCheckedChange={v => setShowEmpty(v === true)} />Include categories with no rates</label>
      <div className="sm:ml-auto flex gap-2 pb-0.5">{!draft && <Button onClick={() => startEdit()}><Grid3X3 className="h-4 w-4 mr-2" />Update seasonal rates</Button>}</div>
    </div>

    {editing && <div className="border bg-muted/40 p-3 flex flex-wrap items-end gap-3 text-sm">
      <div><p className="management-filter-label">Copy rates from</p><div className="flex gap-2"><Select value={copyFrom} onValueChange={setCopyFrom}><SelectTrigger className="w-64" aria-label="Copy rates from season"><SelectValue placeholder="Choose a season" /></SelectTrigger><SelectContent>{seasons.filter(s => s.id !== season).map(s => <SelectItem key={s.id} value={s.id}>{s.name} ({fmtDate(s.data.start_date)})</SelectItem>)}{season && <SelectItem value="default">Default rates</SelectItem>}</SelectContent></Select><Button variant="outline" onClick={applyCopy} disabled={!copyFrom}><Copy className="h-4 w-4 mr-2" />Copy in</Button></div></div>
      <div><p className="management-filter-label">Adjust shown categories</p><div className="flex gap-2"><div className="relative"><Input className="w-28 pr-7" aria-label="Adjust by percent" placeholder="e.g. 10" value={percent} onChange={e => setPercent(e.target.value)} /><Percent className="h-3.5 w-3.5 absolute right-2.5 top-3 text-muted-foreground" /></div><Button variant="outline" onClick={applyPercent}>Apply</Button></div></div>
      <p className="text-muted-foreground max-w-xs">Nothing is saved until you press Save. Blank a box to remove that rate.</p>
      <div className="ml-auto flex items-center gap-2"><Badge variant={changes.length ? 'default' : 'outline'}>{changes.length} change{changes.length === 1 ? '' : 's'}</Badge><Button variant="outline" onClick={cancel}><X className="h-4 w-4 mr-2" />Cancel</Button><Button onClick={save} disabled={saving || invalid}><Save className="h-4 w-4 mr-2" />{saving ? 'Saving…' : 'Save rates'}</Button></div>
    </div>}

    <div className="management-table bg-card border overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-card z-10"><tr className="border-b">
          <th className="text-left p-2.5 font-semibold min-w-56">{seasonRecord ? `${seasonRecord.name} (${fmtDate(seasonRecord.data.start_date)} – ${fmtDate(seasonRecord.data.end_date)})` : 'Default rates'}<span className="block text-xs font-normal text-muted-foreground">{locName} · per day, GST incl.</span></th>
          {bands.map(b => <th key={b.id} className="text-right p-2.5 font-semibold whitespace-nowrap">{b.name}</th>)}
          {!editing && <th className="w-16" />}
        </tr></thead>
        <tbody>{cats.map(c => { const row = Object.fromEntries(bandIds.map(b => [b, value(c.id, b)])); const warn = rateOrderWarnings(row, bandIds); return <tr key={c.id} className="border-b last:border-0 hover:bg-muted/30">
          <td className="p-2.5 font-medium"><span className="flex items-center gap-2">{c.name}{warn.length > 0 && <AlertTriangle className="h-3.5 w-3.5 text-amber-600" aria-label="A longer hire costs more per day than a shorter one" />}</span></td>
          {bandIds.map(b => { const k = c.id + '|' + b; const changed = editing && (saved[c.id]?.[b]?.value ?? null) !== (draft?.[c.id]?.[b] ?? null); const bad = text[k] !== undefined && parseRateInput(text[k]) === 'invalid';
            return <td key={b} className={`p-1.5 text-right tabular-nums ${warn.includes(b) ? 'text-amber-700' : ''}`}>{editing
              ? <Input inputMode="decimal" aria-label={`${c.name} ${bands.find(x => x.id === b)?.name}`} className={`h-8 text-right tabular-nums ${changed ? 'border-primary bg-primary/5' : ''} ${bad ? 'border-destructive' : ''}`} value={text[k] ?? (draft?.[c.id]?.[b] ?? '').toString()} onChange={e => setCell(c.id, b, e.target.value)} onFocus={e => e.target.select()} />
              : money(row[b])}</td>; })}
          {!editing && <td className="p-1.5 text-right"><Button size="icon" variant="ghost" aria-label={'Update ' + c.name} onClick={() => startEdit(c.id)}><Pencil className="h-4 w-4" /></Button></td>}
          {editing && <td className="p-1.5"><Button size="icon" variant="ghost" title="Copy Daily rate across this row" aria-label={'Fill ' + c.name + ' from daily'} onClick={() => fillRight(c.id)}><ArrowRight className="h-4 w-4" /></Button></td>}
        </tr>; })}</tbody>
      </table>
      {!cats.length && <p className="py-12 text-center text-muted-foreground text-sm">No rates set up for this season. Tick “Include categories with no rates” to add some.</p>}
    </div>

    <Dialog open={!!single} onOpenChange={o => { if (!o) cancel(); }}>
      <DialogContent className="max-w-md"><DialogHeader><DialogTitle>Edit rate</DialogTitle><DialogDescription>{locName} · {seasonRecord?.name || 'Default rates'} · {categories.find(c => c.id === single)?.name}</DialogDescription></DialogHeader>
        {single && <div className="space-y-2">{bands.map(b => { const k = single + '|' + b.id; const bad = text[k] !== undefined && parseRateInput(text[k]) === 'invalid'; return <label key={b.id} className="grid grid-cols-[110px_1fr] items-center gap-3 text-sm"><span>{b.name}</span><div className="relative"><span className="absolute left-3 top-2.5 text-muted-foreground">$</span><Input inputMode="decimal" className={`pl-7 pr-16 text-right tabular-nums ${bad ? 'border-destructive' : ''}`} value={text[k] ?? (draft?.[single]?.[b.id] ?? '').toString()} onChange={e => setCell(single, b.id, e.target.value)} /><span className="absolute right-3 top-2.5 text-xs text-muted-foreground">per day</span></div></label>; })}
          {rateOrderWarnings(draft?.[single] || {}, bandIds).length > 0 && <p className="text-xs text-amber-700 flex gap-1.5 items-center"><AlertTriangle className="h-3.5 w-3.5" />A longer hire is priced higher per day than a shorter one.</p>}</div>}
        <DialogFooter><Button variant="outline" onClick={cancel}>Cancel</Button><Button onClick={save} disabled={saving || invalid}>{saving ? 'Saving…' : 'Save'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </div>;
}
