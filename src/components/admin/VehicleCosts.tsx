import { useRef, useState, type FormEvent } from 'react';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Loader2, Mail, Paperclip, Plus, Receipt, Save, Search, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { nzTodayKey } from '@/lib/nz-date-time';
import { applyInvoiceReading, canReadInvoice, clearInvoiceReading, costInDateRange, costMoney, costSum, emptyVehicleCost, invoiceFileAccept, invoiceFileError, invoiceFilePath, normaliseRego, vehicleCostError, vehicleCostPayload, vehicleCostTotals, type InvoiceReading, type VehicleCostInput } from '@/lib/vehicle-costs';

import VehicleCostImport from './VehicleCostImport';
import VehicleCostInbox, { type InboxFile } from '@/components/admin/VehicleCostInbox';

type Cost = Tables<'booking_vehicle_costs'>;
type RegisterVehicle = { id: string; rego: string; make?: string | null; model?: string | null };
const day = (value: string) => value ? new Intl.DateTimeFormat('en-NZ', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value + 'T00:00:00Z')) : '—';
const bucket = 'vehicle-invoices';
const fieldNames: Record<keyof VehicleCostInput, string> = { rego: 'rego', invoice_date: 'invoice date', amount: 'total', supplier: 'supplier', summary: 'work done', invoice_number: 'invoice number' };
type ReadState = { status: 'idle' } | { status: 'reading' } | { status: 'failed'; message: string } | { status: 'done'; filled: (keyof VehicleCostInput)[]; regos: string[]; isInvoice: boolean };

async function readInvoice(file: File) {
  const content = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1] || ''); reader.onerror = () => reject(new Error('The file could not be opened.')); reader.readAsDataURL(file); });
  const { data, error } = await supabase.functions.invoke('vehicle-cost-reader', { body: { name: file.name, content } });
  if (error) {
    let message = '';
    if (error instanceof FunctionsHttpError) { try { message = JSON.parse(await error.context.text()).error || ''; } catch { /* Plain-text error */ } }
    throw new Error(message || 'The invoice could not be read. Enter the details yourself.');
  }
  return data as { reading: InvoiceReading; isInvoice: boolean };
}

export default function VehicleCosts({ userId, canManage, vehicles }: { userId: string; canManage: boolean; vehicles: RegisterVehicle[] }) {
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const search = params.get('cost-search') || '';
  const rego = params.get('cost-rego') || '';
  const from = params.get('cost-from') || '';
  const to = params.get('cost-to') || '';
  const byVehicle = params.get('cost-view') === 'vehicles';
  const setParam = (key: string, value: string) => setParams(previous => { const next = new URLSearchParams(previous); if (value) next.set(key, value); else next.delete(key); return next; }, { replace: true });
  const [form, setForm] = useState<VehicleCostInput | null>(null);
  const [editing, setEditing] = useState<Cost | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [formError, setFormError] = useState('');
  const [opening, setOpening] = useState('');
  const [inboxOpen, setInboxOpen] = useState(false);
  const [sourceKey, setSourceKey] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const [read, setRead] = useState<ReadState>({ status: 'idle' });
  const opened = useRef<VehicleCostInput>(emptyVehicleCost);
  const readRun = useRef(0);
  const readValues = useRef<Partial<VehicleCostInput>>({});
  // A replaced or removed invoice takes its read values with it, so one invoice's details never sit beside another's file.
  const dropReading = () => { const values = readValues.current; readValues.current = {}; setForm(current => current ? clearInvoiceReading(current, opened.current, values) : current); };
  const latestForm = useRef(form);
  latestForm.current = form;
  // Reads a newly chosen invoice and fills only the fields staff have not touched; an older read never lands on a newer form.
  const startRead = (chosen: File) => {
    const run = ++readRun.current;
    if (!canReadInvoice(chosen)) { setRead({ status: 'failed', message: 'This kind of file is not read automatically. Enter the details yourself.' }); return; }
    setRead({ status: 'reading' });
    readInvoice(chosen).then(result => {
      if (run !== readRun.current) return;
      if (!latestForm.current) return;
      const applied = applyInvoiceReading(latestForm.current, opened.current, result.reading);
      readValues.current = Object.fromEntries(applied.filled.map(key => [key, applied.form[key]]));
      setForm(applied.form);
      setRead({ status: 'done', filled: applied.filled, regos: result.reading.regos, isInvoice: result.isInvoice });
    }).catch((cause: Error) => { if (run === readRun.current) setRead({ status: 'failed', message: cause.message }); });
  };

  const query = useQuery({ queryKey: ['booking-vehicle-costs', userId], queryFn: async () => {
    const rows: Cost[] = [];
    for (let offset = 0; ; offset += 1000) {
      const result = await supabase.from('booking_vehicle_costs').select('*').order('invoice_date', { ascending: false }).order('id').range(offset, offset + 999);
      if (result.error) throw result.error;
      rows.push(...result.data);
      if (result.data.length < 1000) break;
    }
    return rows;
  } });
  const costs = query.data || [];
  const register = new Map(vehicles.map(v => [normaliseRego(v.rego), v]));
  const vehicleName = (value: string) => { const v = register.get(value); return v ? [v.make, v.model].filter(Boolean).join(' ') : ''; };
  const regos = [...new Set([...costs.map(c => c.rego), ...(rego ? [rego] : [])])].sort();
  const filtered = costs.filter(c => (!rego || c.rego === rego) && costInDateRange(c.invoice_date, from, to) && [c.rego, vehicleName(c.rego), c.supplier, c.summary, c.invoice_number, c.created_by_name].join(' ').toLowerCase().includes(search.toLowerCase()));
  const totals = vehicleCostTotals(filtered);
  const typedRego = form ? normaliseRego(form.rego) : '';

  const save = useMutation({
    mutationFn: async (input: VehicleCostInput) => {
      const payload = vehicleCostPayload(input, nzTodayKey());
      let upload: { file_path: string; file_name: string } | null = null;
      if (file) {
        const path = invoiceFilePath(userId, crypto.randomUUID(), file.name);
        const stored = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type || 'application/octet-stream' });
        if (stored.error) throw new Error('The invoice file could not be uploaded. ' + stored.error.message);
        upload = { file_path: path, file_name: file.name.slice(0, 255) };
      }
      const record = { ...payload, ...(upload || {}), ...(sourceKey ? { source_key: sourceKey } : file ? { source_key: '' } : {}) };
      const result = editing
        ? await supabase.from('booking_vehicle_costs').update(record).eq('id', editing.id).select('id').single()
        : await supabase.from('booking_vehicle_costs').insert(record).select('id').single();
      if (result.error) { if (upload) await supabase.storage.from(bucket).remove([upload.file_path]); throw new Error(result.error.code === '23505' ? 'This Outlook attachment has already been recorded. Find the original cost instead of adding it again.' : result.error.message); }
      if (upload && editing?.file_path) await supabase.storage.from(bucket).remove([editing.file_path]);
      if (sourceKey && canManage) {
        const marked = await supabase.from('booking_vehicle_invoice_items').update({status: 'imported', cost_id: result.data.id, reason: ''}).eq('source_key', sourceKey);
        if (marked.error) toast.warning('The cost is saved, but its import review status could not be updated.');
        client.invalidateQueries({queryKey: ['vehicle-invoice-import', userId]});
      }
      return payload.rego;
    },
    onSuccess: saved => { toast.success(`Cost ${editing ? 'updated' : 'recorded'} for ${saved}`); close(); client.invalidateQueries({ queryKey: ['booking-vehicle-costs', userId] }); },
    onError: (cause: Error) => setFormError(cause.message || 'The cost could not be saved. Please try again.'),
  });
  const remove = useMutation({
    mutationFn: async (cost: Cost) => {
      const result = await supabase.from('booking_vehicle_costs').delete().eq('id', cost.id).select('id');
      if (result.error) throw result.error;
      if (!result.data.length) throw new Error('Only administrators can delete a cost.');
      if (cost.file_path) await supabase.storage.from(bucket).remove([cost.file_path]);
    },
    onSuccess: () => { toast.success('Cost deleted'); close(); client.invalidateQueries({ queryKey: ['booking-vehicle-costs', userId] }); },
    onError: (cause: Error) => setFormError(cause.message || 'The cost could not be deleted.'),
  });
  const busy = save.isPending || remove.isPending;

  function close() { readValues.current = {}; readRun.current++; setRead({ status: 'idle' }); setForm(null); setEditing(null); setFile(null); setFormError(''); setSourceKey(''); }
  const startNew = () => { readValues.current = {}; readRun.current++; setRead({ status: 'idle' }); setSourceKey(''); setEditing(null); setFile(null); setFormError(''); const blank = { ...emptyVehicleCost, rego, invoice_date: nzTodayKey() }; opened.current = blank; setForm(blank); };
  const startEdit = (c: Cost) => { readValues.current = {}; readRun.current++; setRead({ status: 'idle' }); setSourceKey(''); setEditing(c); setFile(null); setFormError(''); setForm({ rego: c.rego, invoice_date: c.invoice_date, amount: Number(c.amount).toFixed(2), supplier: c.supplier, summary: c.summary, invoice_number: c.invoice_number }); };
  const field = (key: keyof VehicleCostInput, value: string) => { setFormError(''); setForm(current => current ? { ...current, [key]: value } : current); };
  const chooseFile = (chosen: File | null) => { readRun.current++; dropReading(); setRead({ status: 'idle' }); setSourceKey(''); if (!chosen) { setFile(null); return; } const problem = invoiceFileError(chosen); if (problem) { setFormError(problem); setFile(null); if (fileInput.current) fileInput.current.value = ''; return; } setFormError(''); setFile(chosen); if (!editing) startRead(chosen); };
  const submit = (event: FormEvent) => { event.preventDefault(); if (!form) return; const problem = vehicleCostError(form, nzTodayKey()); if (problem) { setFormError(problem); return; } setFormError(''); save.mutate(form); };
  const openFile = async (c: Cost) => {
    setOpening(c.id);
    const link = await supabase.storage.from(bucket).createSignedUrl(c.file_path, 120, { download: c.file_name || true });
    setOpening('');
    if (link.error || !link.data?.signedUrl) { toast.error('The invoice could not be opened.'); return; }
    window.location.assign(link.data.signedUrl);
  };
  const downloadChosenFile = () => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const a = document.createElement('a'); a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  };
  const canEdit = (c: Cost) => canManage || c.created_by === userId;

  if (query.isLoading) return <Skeleton className="h-72 w-full" />;
  if (query.error) return <div role="alert" className="management-alert"><p className="text-destructive">Vehicle costs could not be loaded. {query.error.message}</p><Button variant="outline" className="mt-3" onClick={() => query.refetch()}>Try again</Button></div>;

  return <section aria-label="Vehicle costs">
    {canManage && <VehicleCostImport userId={userId} onReview={({file: chosen,sourceKey:key},reading) => { startNew(); setFile(chosen); setSourceKey(key); setForm({...reading}); }} />}
    <div className="mb-3 flex flex-wrap gap-4 text-sm" aria-label="Vehicle cost totals">
      <p>All-time{rego ? ` · ${rego}` : ''}: <strong>{costMoney(costSum(costs.filter(c => !rego || c.rego === rego)))}</strong></p>
      <p>Current view{from || to ? ` · ${from || 'earliest'} to ${to || 'latest'}` : ''}: <strong>{costMoney(costSum(filtered))}</strong></p>
      <p className="text-muted-foreground">Choose “Totals by vehicle” for a breakdown. Leave dates blank for all time.</p>
    </div>
    <div className="management-toolbar flex flex-wrap items-end gap-3">
      <div className="w-full sm:w-64"><label htmlFor="cost-search" className="management-filter-label">Search costs</label><div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input id="cost-search" className="pl-9" placeholder="Rego, supplier or work done" value={search} onChange={e => setParam('cost-search', e.target.value)} /></div></div>
      <div><label htmlFor="cost-rego-filter" className="management-filter-label">Vehicle</label><select id="cost-rego-filter" className="management-native-select" value={rego} onChange={e => setParam('cost-rego', e.target.value)}><option value="">All vehicles</option>{regos.map(r => <option key={r} value={r}>{r}{vehicleName(r) ? ' · ' + vehicleName(r) : ''}</option>)}</select></div>
      <div><label htmlFor="cost-from" className="management-filter-label">Invoices from</label><Input id="cost-from" type="date" className="w-40" value={from} onChange={e => setParam('cost-from', e.target.value)} /></div>
      <div><label htmlFor="cost-to" className="management-filter-label">To</label><Input id="cost-to" type="date" className="w-40" value={to} onChange={e => setParam('cost-to', e.target.value)} /></div>
      <div><label htmlFor="cost-view" className="management-filter-label">Show</label><select id="cost-view" className="management-native-select" value={byVehicle ? 'vehicles' : ''} onChange={e => setParam('cost-view', e.target.value)}><option value="">Every invoice</option><option value="vehicles">Totals by vehicle</option></select></div>
      <span className="management-record-count">{costMoney(costSum(filtered))} across {filtered.length} invoice{filtered.length === 1 ? '' : 's'}</span>
      {canManage && <Button variant="outline" onClick={() => setInboxOpen(true)}><Mail className="mr-2 h-4 w-4" />Outlook invoices</Button>}
      <Button onClick={startNew}><Plus className="mr-2 h-4 w-4" />Add a cost</Button>
    </div>
    <div className="management-table management-table-frame overflow-x-auto bg-card">
      {byVehicle
        ? <Table><TableHeader><TableRow><TableHead>Registration</TableHead><TableHead>Vehicle</TableHead><TableHead>Invoices</TableHead><TableHead>Latest invoice</TableHead><TableHead className="text-right">Total cost</TableHead><TableHead className="text-right">Open</TableHead></TableRow></TableHeader>
          <TableBody>{totals.map(t => <TableRow key={t.rego}>
            <TableCell><span className="management-rego">{t.rego}</span></TableCell>
            <TableCell>{vehicleName(t.rego) || <span className="text-muted-foreground">Not in the vehicle register</span>}</TableCell>
            <TableCell>{t.invoices}</TableCell>
            <TableCell className="whitespace-nowrap">{day(t.latest)}</TableCell>
            <TableCell className="text-right font-medium tabular-nums">{costMoney(t.total)}</TableCell>
            <TableCell className="text-right"><Button size="sm" variant="outline" aria-label={'Show invoices for ' + t.rego} onClick={() => setParams(previous => { const next = new URLSearchParams(previous); next.set('cost-rego', t.rego); next.delete('cost-view'); return next; }, { replace: true })}>Invoices</Button></TableCell>
          </TableRow>)}</TableBody></Table>
        : <Table><TableHeader><TableRow><TableHead>Invoice date</TableHead><TableHead>Registration</TableHead><TableHead>Supplier / repairer</TableHead><TableHead>Work done</TableHead><TableHead className="text-right">Invoice total</TableHead><TableHead>Invoice</TableHead><TableHead>Recorded by</TableHead><TableHead className="text-right">Edit</TableHead></TableRow></TableHeader>
          <TableBody>{filtered.map(c => <TableRow key={c.id}>
            <TableCell className="whitespace-nowrap">{day(c.invoice_date)}</TableCell>
            <TableCell><span className="management-rego">{c.rego}</span><span className="block text-xs text-muted-foreground">{vehicleName(c.rego) || 'Not in the vehicle register'}</span></TableCell>
            <TableCell className="font-medium">{c.supplier}{c.invoice_number && <span className="block text-xs font-normal text-muted-foreground">Invoice {c.invoice_number}</span>}</TableCell>
            <TableCell className="min-w-[240px] max-w-[420px] whitespace-pre-wrap">{c.summary}</TableCell>
            <TableCell className="text-right font-medium tabular-nums">{costMoney(Number(c.amount))}</TableCell>
            <TableCell>{c.file_path ? <Button size="sm" variant="outline" disabled={opening === c.id} aria-label={'Open invoice for ' + c.rego + ' from ' + c.supplier} onClick={() => void openFile(c)}>{opening === c.id ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <FileText className="mr-1.5 h-3.5 w-3.5" />}Open</Button> : <span className="text-xs text-muted-foreground">None attached</span>}</TableCell>
            <TableCell>{c.created_by_name || '—'}</TableCell>
            <TableCell className="text-right">{canEdit(c) && <Button size="sm" variant="outline" aria-label={'Edit cost for ' + c.rego + ' from ' + c.supplier} onClick={() => startEdit(c)}>Edit</Button>}</TableCell>
          </TableRow>)}</TableBody></Table>}
      {!filtered.length && <div className="py-12 text-center text-muted-foreground"><Receipt className="mx-auto mb-3 h-6 w-6" /><p>{costs.length ? 'No costs match this view.' : 'No vehicle costs have been recorded yet.'}</p></div>}
      <div className="management-table-footer"><span>{byVehicle ? `${totals.length} vehicle${totals.length === 1 ? '' : 's'}` : `${filtered.length} invoice${filtered.length === 1 ? '' : 's'}`} shown · {costMoney(costSum(filtered))}</span><span>Invoice totals as shown on each invoice</span></div>
    </div>

    {canManage && inboxOpen && <VehicleCostInbox userId={userId} open={inboxOpen} onClose={() => setInboxOpen(false)} onChoose={({ file: chosen, sourceKey: key }: InboxFile) => { const exists = costs.some(c => c.source_key === key); if (exists) { toast.error('This Outlook attachment has already been recorded.'); return; } startNew(); setFile(chosen); setSourceKey(key); startRead(chosen); }} />}
    <Dialog open={!!form} onOpenChange={next => { if (!next && !busy) close(); }}>
      <DialogContent className="management-theme max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle>{editing ? 'Edit vehicle cost' : 'Add a vehicle cost'}</DialogTitle><DialogDescription>Record one invoice per entry. Attach a PDF or photo of the invoice and its details are filled in for you to check.</DialogDescription></DialogHeader>
        {form && <form className="space-y-4" onSubmit={submit} noValidate>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2"><Label htmlFor="cost-rego">Vehicle rego</Label><Input id="cost-rego" list="cost-rego-list" maxLength={12} autoComplete="off" className="uppercase" value={form.rego} onChange={e => field('rego', e.target.value)} /><datalist id="cost-rego-list">{vehicles.map(v => <option key={v.id} value={v.rego}>{[v.make, v.model].filter(Boolean).join(' ')}</option>)}</datalist></div>
            <div className="space-y-2"><Label htmlFor="cost-date">Invoice date</Label><Input id="cost-date" type="date" max={nzTodayKey()} value={form.invoice_date} onChange={e => field('invoice_date', e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="cost-amount">Invoice total ($)</Label><Input id="cost-amount" inputMode="decimal" placeholder="0.00" value={form.amount} onChange={e => field('amount', e.target.value)} /></div>
          </div>
          {typedRego.length >= 2 && <p className="text-xs text-muted-foreground">{vehicleName(typedRego) ? `${typedRego} · ${vehicleName(typedRego)}` : `${typedRego} is not in the vehicle register. You can still record the cost.`}</p>}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="cost-supplier">Supplier / repairer</Label><Input id="cost-supplier" maxLength={150} list="cost-supplier-list" autoComplete="off" value={form.supplier} onChange={e => field('supplier', e.target.value)} /><datalist id="cost-supplier-list">{[...new Set(costs.map(c => c.supplier))].sort().map(s => <option key={s} value={s} />)}</datalist></div>
            <div className="space-y-2"><Label htmlFor="cost-invoice-number">Invoice number (optional)</Label><Input id="cost-invoice-number" maxLength={60} value={form.invoice_number} onChange={e => field('invoice_number', e.target.value)} /></div>
          </div>
          <div className="space-y-2"><Label htmlFor="cost-summary">Summary of work done</Label><Textarea id="cost-summary" rows={3} maxLength={4000} placeholder="e.g. Replaced front brake pads and rotors, WOF check" value={form.summary} onChange={e => field('summary', e.target.value)} /></div>
          {sourceKey && file && <p className="rounded border bg-muted p-3 text-sm"><Paperclip className="mr-2 inline h-4 w-4" />From Outlook: {file.name}. Check the details above against the invoice before saving.</p>}
          <div className="space-y-2"><Label htmlFor="cost-file">Invoice or email</Label><Input id="cost-file" ref={fileInput} type="file" accept={invoiceFileAccept} onChange={e => chooseFile(e.target.files?.[0] || null)} /><p className="text-xs text-muted-foreground">{editing?.file_path && !file ? <><Paperclip className="mr-1 inline h-3 w-3" />Currently attached: {editing.file_name || 'invoice'}. Choose a file to replace it.</> : 'PDF, photo or a saved email (.eml or .msg), up to 20 MB.'}</p></div>
          {read.status === 'reading' && <p role="status" className="flex items-center rounded border bg-muted p-3 text-sm"><Loader2 className="mr-2 h-4 w-4 animate-spin" />Reading the invoice… You can keep typing; your own entries are kept.</p>}
          {read.status === 'done' && <div role="status" className="rounded border bg-muted p-3 text-sm"><p><Sparkles className="mr-2 inline h-4 w-4" />{read.filled.length ? `Filled in from the invoice: ${read.filled.map(k => fieldNames[k]).join(', ')}. Check each one against the invoice before saving.` : 'Nothing new could be filled in from this invoice. Enter the details yourself.'}</p>
            {!read.isInvoice && <p className="mt-2">This may not be an invoice (it looks like a statement, quote or other document).</p>}
            {read.regos.length > 1 && <div className="mt-2 flex flex-wrap items-center gap-2"><span>This invoice mentions several vehicles. Choose the one this cost is for:</span>{read.regos.map(r => <Button key={r} type="button" size="sm" variant="outline" onClick={() => field('rego', r)}>{r}</Button>)}</div>}
            {!read.regos.length && <p className="mt-2">No vehicle rego was found on the invoice.</p>}</div>}
          {read.status === 'failed' && <p role="status" className="rounded border bg-muted p-3 text-sm">{read.message}</p>}
          {file && <Button type="button" variant="outline" size="sm" onClick={downloadChosenFile}><FileText className="mr-2 h-4 w-4" />Open selected invoice</Button>}
          {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
          <footer className="flex flex-wrap justify-end gap-3 border-t pt-4">{editing && canManage && <Button type="button" variant="outline" className="mr-auto text-destructive" disabled={busy} onClick={() => { if (window.confirm(`Delete this ${costMoney(Number(editing.amount))} cost for ${editing.rego}? The attached invoice is removed too.`)) remove.mutate(editing); }}><Trash2 className="mr-2 h-4 w-4" />Delete</Button>}<Button type="button" variant="outline" disabled={busy} onClick={close}>Cancel</Button><Button type="submit" disabled={busy}>{save.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}{editing ? 'Save changes' : 'Save cost'}</Button></footer>
        </form>}
      </DialogContent>
    </Dialog>
  </section>;
}
