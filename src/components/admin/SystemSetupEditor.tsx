import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Save, Loader2, ExternalLink, History } from 'lucide-react';
import { toast } from 'sonner';
import { configDefaults, validateConfig, type ConfigField, type ConfigModule, type SetupConfigRecord } from '@/lib/booking-system-setup';
export type SetupOption = { id: string; name: string; code?: string };
export type SetupDirectories = { locations: SetupOption[]; categories: SetupOption[]; types: SetupOption[]; records: SetupConfigRecord[] };
export default function SystemSetupEditor({ module, entry, directories, userId, onClose, onSaved }: { module: ConfigModule; entry: SetupConfigRecord | null; directories: SetupDirectories; userId: string; onClose: () => void; onSaved: () => void }) {
 const [id] = useState(() => entry?.id ?? crypto.randomUUID());
 const [name, setName] = useState(entry?.name || '');
 const [code, setCode] = useState(entry?.code || '');
 const [rcmId, setRcmId] = useState<number | null>(entry?.rcm_id ?? null);
 const [active, setActive] = useState(entry?.active ?? true);
 const [notes, setNotes] = useState(entry?.notes || '');
 const [data, setData] = useState<Record<string, unknown>>({ ...configDefaults(module.key), ...entry?.data });
 const [saving, setSaving] = useState(false);
 const [error, setError] = useState('');
 const [uncertain, setUncertain] = useState(false);
 const [tab, setTab] = useState('details');
 const set = (key: string, value: unknown) => { setError(''); setData(d => {
  const next = { ...d, [key]: value };
  if (key === 'location_id' && module.key === 'rate') next.season_id = null;
  if (key === 'apply_merchant_fee' && !value) next.merchant_fee_id = null;
  if (key === 'date_range' && !value) for (const date of ['pickup_from','dropoff_to','booking_from','booking_to']) next[date] = '';
  return next;
 }); };
 const { data: history, error: historyError, isLoading: historyLoading } = useQuery({ queryKey: ['system-setup-history', userId, id], enabled: !!entry && tab === 'history', queryFn: async () => {
  const r = await supabase.from('booking_system_setup_history').select('id,created_at,before_record,after_record').eq('setup_id', id).order('created_at', { ascending: false }).limit(50);
  if (r.error) throw r.error; return r.data;
 } });
 const options = (f: ConfigField): SetupOption[] => {
  if (f.type === 'location') return directories.locations;
  if (f.type === 'category') return directories.categories;
  if (f.type === 'categoryType') return directories.types;
  if (f.type === 'feeGroup') return directories.records.filter(r => r.kind === 'extra_fee_group' && r.active).sort((a,b) => Number(a.data.order_number ?? 1000000) - Number(b.data.order_number ?? 1000000) || a.name.localeCompare(b.name)).map(r => ({ id: r.name, name: r.name }));
  if (f.type === 'select') return (f.options || []).map(name => ({ id: name, name }));
  const kind = f.type === 'band' ? 'rate_band' : f.type === 'fee' ? 'extra_fee' : 'season';
  return directories.records.filter(r => r.kind === kind && r.active && (f.type !== 'season' || (r.data.location_id === data.location_id && (data.location_id || r.data.source_location === data.source_location))) && (f.type !== 'fee' || !r.data.bond)).map(r => ({ id: r.id, name: r.name }));
 };
 const render = (f: ConfigField) => {
  const key = 'system-' + f.key; const label = f.label + (f.required ? ' *' : '');
  if (module.key === 'rate_discount' && ['pickup_location','dropoff_location','category_name'].includes(f.key)) {
   const values = [...new Set([...(f.key === 'category_name' ? directories.categories.map(r=>r.name) : ['All',...directories.locations.map(r=>r.code || r.name)]),...directories.records.filter(r=>r.kind==='rate_discount').map(r=>String(r.data[f.key] || ''))])].filter(Boolean).sort();
   return <div key={key} className="space-y-2"><Label htmlFor={key}>{label}</Label><Input id={key} list={key+'-choices'} maxLength={500} value={String(data[f.key] || '')} onChange={e=>set(f.key,e.target.value)}/><datalist id={key+'-choices'}>{values.map(v=><option key={v} value={v}/>)}</datalist></div>;
  }
  if (f.type === 'boolean' && (module.key === 'extra_fee' || f.nullable)) return <div key={key} className="space-y-2"><Label id={key+'-label'}>{label}</Label><RadioGroup aria-labelledby={key+'-label'} className="flex flex-wrap gap-5" value={data[f.key] == null ? 'unset' : data[f.key] ? 'yes' : 'no'} onValueChange={v=>set(f.key,v==='unset'?null:v==='yes')}>{(f.nullable ? ['yes','no','unset'] : ['yes','no']).map(v=><div key={v} className="flex gap-2 items-center"><RadioGroupItem id={key+'-'+v} value={v}/><Label htmlFor={key+'-'+v}>{v==='unset'?'Not supplied':v==='yes'?'Yes':'No'}</Label></div>)}</RadioGroup></div>;
  if (f.type === 'boolean') return <div key={key} className="flex items-start gap-3 py-2"><Checkbox id={key} checked={data[f.key] === true} onCheckedChange={v => set(f.key, v === true)}/><Label className="leading-5" htmlFor={key}>{label}</Label></div>;
  if (['select','location','category','categoryType','season','band','fee','feeGroup'].includes(f.type)) {
   const choices = options(f);
   return <div key={key} className="space-y-2"><Label htmlFor={key}>{label}</Label><Select value={String(data[f.key] || 'none')} onValueChange={v => set(f.key, v === 'none' ? null : v)}><SelectTrigger id={key}><SelectValue/></SelectTrigger><SelectContent><SelectItem value="none">{f.type === 'season' ? 'Default' : f.required ? 'Select…' : ['location','category','categoryType'].includes(f.type) ? 'All' : f.type === 'feeGroup' ? 'No group' : f.key === 'trackable_group' ? 'None' : 'Not set'}</SelectItem>{choices.map(o => <SelectItem key={o.id} value={o.id}>{o.name}{o.code ? ' · ' + o.code : ''}</SelectItem>)}</SelectContent></Select></div>;
  }
  return <div key={key} className={`space-y-2 ${f.type === 'textarea' ? 'sm:col-span-2' : ''}`}><Label htmlFor={key}>{label}</Label>{f.type === 'textarea' ? <Textarea id={key} maxLength={4000} value={String(data[f.key] || '')} onChange={e => set(f.key, e.target.value)}/> : <Input id={key} disabled={module.key === 'rate_discount' && ['source_row','source_year'].includes(f.key)} type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : f.key === 'email' ? 'email' : 'text'} min={f.min} max={f.max} step={f.type === 'number' ? f.integer ? '1' : '0.01' : undefined} maxLength={500} value={data[f.key] == null ? '' : String(data[f.key])} onChange={e => set(f.key, f.type === 'number' ? e.target.value === '' ? null : Number(e.target.value) : e.target.value)}/>}</div>;
 };
 const save = async () => {
  const payload = { name: name.trim(), code: code.trim(), rcm_id: rcmId, active, notes, data };
  try { validateConfig(module.key, payload); } catch (e) { setError(e instanceof Error ? e.message : 'Check the setup details'); return; }
  setSaving(true); setError('');
  try {
   const r = await supabase.rpc('booking_system_setup_save', { _kind: module.key, _id: id, _revision: entry?.revision ?? 0, _payload: payload as Json });
   if (r.error) {
    if (!r.status || r.status >= 500) { setUncertain(true); setError('Save could not be confirmed. Close and refresh the list before trying again.'); return; }
    throw r.error;
   }
   // A write response is not a read-back; require the actual saved revision.
   const read = await supabase.from('booking_system_setup').select('id,revision,name').eq('id', id).single();
   if (read.error || read.data.revision !== (entry?.revision ?? 0) + 1 || read.data.name !== payload.name) { setUncertain(true); setError('Save returned, but the record could not be verified. Close and refresh the list.'); return; }
   toast.success('Setup record saved'); onSaved(); onClose();
  } catch (e) {
   if (e instanceof TypeError) { setUncertain(true); setError('Save could not be confirmed. Close and refresh the list before trying again.'); }
   else setError(e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String(e.message) : 'Unable to save');
  } finally { setSaving(false); }
 };
 const isFee = module.key === 'extra_fee'; const isDiscount = module.key === 'rate_discount'; const structured = isFee || isDiscount;
 const fields = module.fields.filter(f => f.type !== 'boolean'); const flags = module.fields.filter(f => f.type === 'boolean');
 return <Dialog open onOpenChange={o => { if (!o && !saving) onClose(); }}><DialogContent className="management-theme max-w-4xl p-0 gap-0 max-h-[92dvh] overflow-hidden flex flex-col"><DialogHeader className="management-editor-header text-left"><div className="flex justify-between items-start gap-3"><div><DialogTitle>{entry ? 'Edit record' : 'Add record'} · {module.label}</DialogTitle><DialogDescription className="mt-2">{entry?.name || 'New configuration record'}</DialogDescription></div><Badge variant="outline">Draft setup</Badge></div></DialogHeader><Tabs value={tab} onValueChange={setTab} className="flex flex-col flex-1 min-h-0"><TabsList className="rounded-none bg-card border-b h-auto shrink-0 p-2 flex flex-wrap justify-start"><TabsTrigger value="details">Details</TabsTrigger>{!structured && fields.length > 0 && <TabsTrigger value="rules">Settings</TabsTrigger>}{!structured && flags.length > 0 && <TabsTrigger value="flags">Options</TabsTrigger>}<TabsTrigger value="notes">Notes</TabsTrigger>{entry && <TabsTrigger value="history"><History className="h-3 w-3 mr-1.5"/>History</TabsTrigger>}</TabsList><div className="overflow-y-auto px-6 sm:px-8 min-h-0 flex-1"><TabsContent value="details" className="py-6"><div className="grid sm:grid-cols-2 gap-5"><div className="sm:col-span-2 space-y-2"><Label htmlFor="system-name">{isFee ? 'Extra fee *' : isDiscount ? 'Discount name *' : 'Name *'}</Label><Input id="system-name" maxLength={120} value={name} onChange={e => setName(e.target.value)}/></div><div className="space-y-2"><Label htmlFor="system-code">Code{module.codeRequired ? ' *' : ''}</Label><Input id="system-code" maxLength={30} value={code} onChange={e => setCode(e.target.value)}/></div><div className="space-y-2"><Label htmlFor="system-rcm-id">Original RCM ID</Label><Input id="system-rcm-id" type="number" min={1} max={2147483647} step={1} disabled={entry?.rcm_id != null} value={rcmId ?? ''} onChange={e => setRcmId(e.target.value === '' ? null : Number(e.target.value))}/></div><div className="flex items-center gap-3 pt-2"><Checkbox id="system-active" checked={active} onCheckedChange={v => setActive(v === true)}/><Label htmlFor="system-active">Active in setup</Label></div></div>{isDiscount && <div className="mt-6 border-t pt-5 grid sm:grid-cols-2 gap-5">{module.fields.map(render)}</div>}{isFee && <div className="mt-6 space-y-5 border-t pt-5"><h3 className="font-semibold text-primary">Extra fee settings</h3>{module.fields.filter(f=>!['source_type','source_category','trackable_item'].includes(f.key)).map(render)}{(data.source_type || data.source_category) && <p className="text-sm text-muted-foreground">Imported scope: {String(data.source_type || 'All category types')} · {String(data.source_category || 'All categories')}. Select matching categories before saving.</p>}<p className="text-sm text-muted-foreground">Max price applies to Daily or Percentage fees. Fields marked Not supplied require review before use.</p></div>}</TabsContent><TabsContent value="rules" className="py-6"><div className="grid sm:grid-cols-2 gap-x-6 gap-y-5">{fields.map(render)}</div></TabsContent><TabsContent value="flags" className="py-6"><div className="grid sm:grid-cols-2 gap-x-6 gap-y-3">{flags.map(render)}</div></TabsContent><TabsContent value="notes" className="py-6 space-y-3"><Label htmlFor="system-notes">Internal notes</Label><Textarea id="system-notes" rows={6} maxLength={4000} value={notes} onChange={e => setNotes(e.target.value)}/></TabsContent><TabsContent value="history" className="py-6 space-y-4">{historyError ? <p role="alert" className="text-destructive">History could not be loaded.</p> : historyLoading ? <Loader2 className="h-5 w-5 animate-spin"/> : !history?.length ? <p className="text-muted-foreground">No recorded changes.</p> : history.map(h => {
 const after = h.after_record && typeof h.after_record === 'object' && !Array.isArray(h.after_record) ? h.after_record : {};
 const before = h.before_record && typeof h.before_record === 'object' && !Array.isArray(h.before_record) ? h.before_record : null;
 const keys = ['name','code','rcm_id','active','data','notes'].filter(k => JSON.stringify(before?.[k]) !== JSON.stringify(after[k]));
 return <div key={h.id} className="border-b pb-4"><p className="text-sm font-medium">{before ? 'Record updated' : 'Record created'} <span className="text-muted-foreground font-normal">· {new Date(h.created_at).toLocaleString('en-NZ')}</span></p><p className="text-sm text-muted-foreground mt-1">{keys.map(k => k === 'data' ? 'Settings' : k === 'rcm_id' ? 'RCM ID' : k[0].toUpperCase() + k.slice(1)).join(', ')}</p></div>;
 })}</TabsContent></div></Tabs>{error && <p role="alert" className="text-destructive text-sm px-6 py-3 border-t">{error}</p>}<div className="flex flex-wrap justify-between gap-3 border-t bg-muted/30 px-6 py-4 shrink-0"><Button asChild variant="ghost" size="sm"><a href={'https://support.rentalcarmanager.com/portal/en/kb/articles/' + module.source} target="_blank" rel="noopener noreferrer">RCM reference<ExternalLink className="h-3.5 w-3.5 ml-2"/></a></Button><div className="flex gap-3"><Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button onClick={save} disabled={saving || uncertain}>{saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin"/> : <Save className="h-4 w-4 mr-2"/>}Save record</Button></div></div></DialogContent></Dialog>;
}
