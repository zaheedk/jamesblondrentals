import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Table, TableHeader, TableHead, TableBody, TableCell, TableRow } from '@/components/ui/table';
import { Plus, Pencil, Package, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
const blank = { name: '', serial_number: '', branch: '', status: 'available', notes: '' };
export default function FleetExtraItems({ branches, userId }: { branches: Tables<'branches'>[]; userId: string }) {
  const client = useQueryClient();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [id, setId] = useState<string | null>(null);
  const [form, setForm] = useState(blank);
  const [saving, setSaving] = useState(false);
  const { data: rows = [], isLoading, error } = useQuery({ queryKey: ['fleet-extras', userId], queryFn: async () => {
    const all: Tables<'fleet_extra_items'>[] = [];
    for (let offset = 0; ; offset += 500) { const { data, error } = await supabase.from('fleet_extra_items').select('*').order('name').order('id').range(offset, offset + 499); if (error) throw error; all.push(...data); if (data.length < 500) return all; }
  } });
  const save = async () => {
    if (!form.name.trim()) return toast.error('Enter an item name');
    setSaving(true);
    const payload = { ...form, name: form.name.trim() };
    const result = id ? await supabase.from('fleet_extra_items').update(payload).eq('id', id).select('id').single() : await supabase.from('fleet_extra_items').insert(payload).select('id').single();
    setSaving(false); if (result.error) return toast.error(result.error.message);
    toast.success('Item saved'); setOpen(false); client.invalidateQueries({ queryKey: ['fleet-extras', userId] });
  };
  const filtered = rows.filter(r => [r.name, r.serial_number, r.branch, r.status].join(' ').toLowerCase().includes(query.toLowerCase()));
  return <section className="space-y-5"><div className="management-toolbar flex flex-wrap gap-3 justify-between"><Input className="max-w-sm" aria-label="Search extra items" placeholder="Search items, serial or location" value={query} onChange={e => setQuery(e.target.value)}/><Button onClick={() => { setForm(blank); setId(null); setOpen(true); }}><Plus className="h-4 w-4 mr-2"/>Add item</Button></div>{error ? <p role="alert" className="text-destructive">Unable to load items. {error.message}</p> : isLoading ? <Loader2 className="h-6 w-6 animate-spin"/> : filtered.length ? <div className="management-table overflow-x-auto border rounded-md bg-card"><Table><TableHeader><TableRow><TableHead>Item</TableHead><TableHead>Serial number</TableHead><TableHead>Location</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Edit</TableHead></TableRow></TableHeader><TableBody>{filtered.map(r => <TableRow key={r.id}><TableCell className="font-medium">{r.name}</TableCell><TableCell>{r.serial_number || '—'}</TableCell><TableCell>{r.branch || '—'}</TableCell><TableCell><Badge variant={r.status === 'maintenance' ? 'destructive' : 'secondary'}>{r.status.replace('_', ' ')}</Badge></TableCell><TableCell className="text-right"><Button size="icon" variant="ghost" aria-label={'Edit ' + r.name} onClick={() => { setId(r.id); setForm({ name: r.name, serial_number: r.serial_number, branch: r.branch, status: r.status, notes: r.notes }); setOpen(true); }}><Pencil className="h-4 w-4"/></Button></TableCell></TableRow>)}</TableBody></Table></div> : <div className="py-16 text-center border-y"><Package className="h-10 w-10 mx-auto mb-3 text-muted-foreground"/><h3 className="font-semibold">{query ? 'No matching items' : 'No extra items recorded'}</h3></div>}<Dialog open={open} onOpenChange={o => { if (!saving) setOpen(o); }}><DialogContent className="management-theme management-item-editor max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>{id ? 'Edit extra item' : 'Add extra item'}</DialogTitle></DialogHeader><div className="grid gap-4">{(['name', 'serial_number'] as const).map(k => <div key={k}><Label htmlFor={'extra-' + k}>{k === 'name' ? 'Item name *' : 'Serial number'}</Label><Input id={'extra-' + k} maxLength={k === 'name' ? 120 : 80} value={form[k]} onChange={e => setForm({ ...form, [k]: e.target.value })}/></div>)}<div><Label htmlFor="extra-branch">Location</Label><select id="extra-branch" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={form.branch} onChange={e => setForm({ ...form, branch: e.target.value })}><option value="">Not recorded</option>{branches.map(b => <option key={b.id} value={b.code}>{b.name}</option>)}</select></div><div><Label htmlFor="extra-status">Status</Label><select id="extra-status" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>{['available','on_hire','maintenance','retired'].map(s => <option key={s} value={s}>{s.replace('_',' ')}</option>)}</select></div><div><Label htmlFor="extra-notes">Notes</Label><Textarea id="extra-notes" maxLength={4000} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })}/></div><Button onClick={save} disabled={saving}>{saving && <Loader2 className="h-4 w-4 mr-2 animate-spin"/>}Save item</Button></div></DialogContent></Dialog></section>;
}
