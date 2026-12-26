import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bug, Loader2, Plus, Save, Search } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { defectAreas, defectError, defectNumber, defectOutstanding, defectPayload, defectReview, defectSeverities, defectSeverityLabels, defectSeverityShort, defectStatuses, defectStatusLabels, emptyDefect, type DefectInput, type DefectSeverity, type DefectStatus } from '@/lib/booking-defects';

type Defect = Tables<'booking_defects'>;
const when = (value: string) => new Intl.DateTimeFormat('en-NZ', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Pacific/Auckland' }).format(new Date(value));
const severityVariant = (severity: string) => severity === 'critical' || severity === 'high' ? 'destructive' : severity === 'medium' ? 'secondary' : 'outline';
const statusVariant = (status: string) => status === 'open' ? 'destructive' : status === 'in_progress' ? 'secondary' : 'outline';

export default function BookingDefectLog({ userId, canManage }: { userId: string; canManage: boolean }) {
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const show = params.get('defect-status') || 'outstanding';
  const search = params.get('defect-search') || '';
  const setParam = (key: string, value: string) => setParams(previous => { const next = new URLSearchParams(previous); if (value) next.set(key, value); else next.delete(key); return next; }, { replace: true });
  const [form, setForm] = useState<DefectInput | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [review, setReview] = useState<{ status: string; resolution: string }>({ status: 'open', resolution: '' });

  const query = useQuery({ queryKey: ['booking-defects', userId], queryFn: async () => {
    const result = await supabase.from('booking_defects').select('*').order('defect_number', { ascending: false }).limit(1000);
    if (result.error) throw result.error;
    return result.data;
  } });
  const defects = query.data || [];
  const opened = defects.find(d => d.id === openId) || null;
  const filtered = defects.filter(d => (show === 'all' || (show === 'outstanding' ? defectOutstanding(d.status) : d.status === show)) && [defectNumber(d.defect_number), d.title, d.area, d.booking_reference, d.reporter_name, d.steps, d.actual].join(' ').toLowerCase().includes(search.toLowerCase()));
  const outstanding = defects.filter(d => defectOutstanding(d.status)).length;

  const saveDefect = useMutation({
    mutationFn: async (input: DefectInput) => {
      const payload = defectPayload(input);
      const result = editingId
        ? await supabase.from('booking_defects').update(payload).eq('id', editingId).select('defect_number').single()
        : await supabase.from('booking_defects').insert(payload).select('defect_number').single();
      if (result.error) throw result.error;
      return result.data.defect_number;
    },
    onSuccess: number => { toast.success(`${defectNumber(number)} ${editingId ? 'updated' : 'logged'}`); setForm(null); setEditingId(null); client.invalidateQueries({ queryKey: ['booking-defects', userId] }); },
    onError: (cause: Error) => setFormError(cause.message || 'The defect could not be saved. Please try again.'),
  });
  const saveReview = useMutation({
    mutationFn: async () => {
      if (!opened) throw new Error('Open a defect first');
      const result = await supabase.from('booking_defects').update(defectReview(review.status, review.resolution)).eq('id', opened.id).select('defect_number').single();
      if (result.error) throw result.error;
      return result.data.defect_number;
    },
    onSuccess: number => { toast.success(`${defectNumber(number)} updated`); setOpenId(null); client.invalidateQueries({ queryKey: ['booking-defects', userId] }); },
    onError: (cause: Error) => toast.error(cause.message || 'The defect could not be updated.'),
  });

  const startNew = () => { setEditingId(null); setFormError(''); setForm({ ...emptyDefect }); };
  const startEdit = (d: Defect) => { setOpenId(null); setEditingId(d.id); setFormError(''); setForm({ title: d.title, area: d.area, severity: d.severity, booking_reference: d.booking_reference, steps: d.steps, expected: d.expected, actual: d.actual }); };
  const openDefect = (d: Defect) => { setReview({ status: d.status, resolution: d.resolution }); setOpenId(d.id); };
  const submit = (event: FormEvent) => { event.preventDefault(); if (!form) return; const problem = defectError(form); if (problem) { setFormError(problem); return; } setFormError(''); saveDefect.mutate(form); };
  const field = (key: keyof DefectInput, value: string) => { setFormError(''); setForm(current => current ? { ...current, [key]: value } : current); };

  if (query.isLoading) return <Skeleton className="h-72 w-full" />;
  if (query.error) return <div role="alert" className="management-alert"><p className="text-destructive">The defect log could not be loaded. {query.error.message}</p><Button variant="outline" className="mt-3" onClick={() => query.refetch()}>Try again</Button></div>;

  return <section aria-label="Defect log">
    <div className="management-toolbar flex flex-wrap items-end gap-3">
      <div className="w-full sm:w-72"><label htmlFor="defect-search" className="management-filter-label">Search defects</label><div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input id="defect-search" className="pl-9" placeholder="Number, title, booking or reporter" value={search} onChange={e => setParam('defect-search', e.target.value)} /></div></div>
      <div><label htmlFor="defect-status-filter" className="management-filter-label">Show</label><select id="defect-status-filter" className="management-native-select" value={show} onChange={e => setParam('defect-status', e.target.value === 'outstanding' ? '' : e.target.value)}><option value="outstanding">Open and in progress</option><option value="all">All defects</option>{defectStatuses.map(s => <option key={s} value={s}>{defectStatusLabels[s]}</option>)}</select></div>
      <span className="management-record-count">{outstanding} outstanding · {defects.length} logged</span>
      <Button onClick={startNew}><Plus className="mr-2 h-4 w-4" />Log a defect</Button>
    </div>
    <div className="management-table management-table-frame overflow-x-auto bg-card">
      <Table><TableHeader><TableRow><TableHead>No.</TableHead><TableHead>Logged</TableHead><TableHead>Defect</TableHead><TableHead>Area</TableHead><TableHead>Severity</TableHead><TableHead>Status</TableHead><TableHead>Reported by</TableHead><TableHead className="text-right">Open</TableHead></TableRow></TableHeader>
        <TableBody>{filtered.map(d => <TableRow key={d.id}>
          <TableCell><span className="management-code">{defectNumber(d.defect_number)}</span></TableCell>
          <TableCell className="whitespace-nowrap">{when(d.created_at)}</TableCell>
          <TableCell className="min-w-[220px] font-medium">{d.title}{d.booking_reference && <span className="block text-xs font-normal text-muted-foreground">Booking {d.booking_reference}</span>}</TableCell>
          <TableCell>{d.area || '—'}</TableCell>
          <TableCell><Badge variant={severityVariant(d.severity)}>{defectSeverityShort[d.severity as DefectSeverity] || d.severity}</Badge></TableCell>
          <TableCell><Badge variant={statusVariant(d.status)}>{defectStatusLabels[d.status as DefectStatus] || d.status}</Badge></TableCell>
          <TableCell>{d.reporter_name || '—'}</TableCell>
          <TableCell className="text-right"><Button size="sm" variant="outline" aria-label={'Open ' + defectNumber(d.defect_number)} onClick={() => openDefect(d)}>Open</Button></TableCell>
        </TableRow>)}</TableBody></Table>
      {!filtered.length && <div className="py-12 text-center text-muted-foreground"><Bug className="mx-auto mb-3 h-6 w-6" /><p>{defects.length ? 'No defects match this view.' : 'No defects have been logged yet.'}</p></div>}
      <div className="management-table-footer"><span>{filtered.length} defect{filtered.length === 1 ? '' : 's'} shown</span><span>Booking system defect log</span></div>
    </div>

    <Dialog open={!!form} onOpenChange={next => { if (!next && !saveDefect.isPending) { setForm(null); setEditingId(null); } }}>
      <DialogContent className="management-theme max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle>{editingId ? 'Edit defect' : 'Log a defect'}</DialogTitle><DialogDescription>Describe one problem per entry, with enough detail for someone else to repeat it.</DialogDescription></DialogHeader>
        {form && <form className="space-y-4" onSubmit={submit} noValidate>
          <div className="space-y-2"><Label htmlFor="defect-title">Short title</Label><Input id="defect-title" maxLength={150} placeholder="e.g. Booking form will not save after changing the vehicle" value={form.title} onChange={e => field('title', e.target.value)} /></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="defect-area">Part of the system</Label><select id="defect-area" className="management-native-select w-full" value={form.area} onChange={e => field('area', e.target.value)}><option value="">Select…</option>{defectAreas.map(a => <option key={a}>{a}</option>)}{form.area && !(defectAreas as readonly string[]).includes(form.area) && <option>{form.area}</option>}</select></div>
            <div className="space-y-2"><Label htmlFor="defect-severity">How serious is it?</Label><select id="defect-severity" className="management-native-select w-full" value={form.severity} onChange={e => field('severity', e.target.value)}>{defectSeverities.map(s => <option key={s} value={s}>{defectSeverityLabels[s]}</option>)}</select></div>
          </div>
          <div className="space-y-2"><Label htmlFor="defect-booking">Booking number (if it relates to one)</Label><Input id="defect-booking" maxLength={40} className="sm:max-w-xs" value={form.booking_reference} onChange={e => field('booking_reference', e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="defect-steps">What were you doing? (step by step)</Label><Textarea id="defect-steps" rows={4} maxLength={4000} placeholder={'1. Opened Reservations\n2. Searched for the booking\n3. Pressed Save'} value={form.steps} onChange={e => field('steps', e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="defect-expected">What did you expect to happen?</Label><Textarea id="defect-expected" rows={2} maxLength={2000} value={form.expected} onChange={e => field('expected', e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="defect-actual">What actually happened? (include any error message)</Label><Textarea id="defect-actual" rows={3} maxLength={4000} value={form.actual} onChange={e => field('actual', e.target.value)} /></div>
          {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
          <footer className="flex justify-end gap-3 border-t pt-4"><Button type="button" variant="outline" disabled={saveDefect.isPending} onClick={() => { setForm(null); setEditingId(null); }}>Cancel</Button><Button type="submit" disabled={saveDefect.isPending}>{saveDefect.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}{editingId ? 'Save changes' : 'Log defect'}</Button></footer>
        </form>}
      </DialogContent>
    </Dialog>

    <Dialog open={!!opened} onOpenChange={next => { if (!next && !saveReview.isPending) setOpenId(null); }}>
      <DialogContent className="management-theme max-h-[92vh] max-w-2xl overflow-y-auto">
        {opened && <>
          <DialogHeader><DialogTitle>{defectNumber(opened.defect_number)} · {opened.title}</DialogTitle><DialogDescription>Logged {when(opened.created_at)} by {opened.reporter_name || 'staff'}</DialogDescription></DialogHeader>
          <div className="flex flex-wrap gap-2"><Badge variant={statusVariant(opened.status)}>{defectStatusLabels[opened.status as DefectStatus] || opened.status}</Badge><Badge variant={severityVariant(opened.severity)}>{defectSeverityShort[opened.severity as DefectSeverity] || opened.severity} severity</Badge>{opened.area && <Badge variant="outline">{opened.area}</Badge>}{opened.booking_reference && <Badge variant="outline">Booking {opened.booking_reference}</Badge>}</div>
          <dl className="space-y-3 text-sm">
            <div><dt className="management-filter-label">What they were doing</dt><dd className="whitespace-pre-wrap">{opened.steps}</dd></div>
            <div><dt className="management-filter-label">Expected</dt><dd className="whitespace-pre-wrap">{opened.expected || '—'}</dd></div>
            <div><dt className="management-filter-label">What happened</dt><dd className="whitespace-pre-wrap">{opened.actual}</dd></div>
            {!canManage && <div><dt className="management-filter-label">Resolution notes</dt><dd className="whitespace-pre-wrap">{opened.resolution || 'None yet.'}{opened.resolved_at && <span className="block text-xs text-muted-foreground">Resolved {when(opened.resolved_at)}</span>}</dd></div>}
          </dl>
          {canManage && <form className="space-y-3 border-t pt-4" onSubmit={e => { e.preventDefault(); saveReview.mutate(); }}>
            <div className="space-y-2"><Label htmlFor="defect-review-status">Status</Label><select id="defect-review-status" className="management-native-select w-full sm:w-60" value={review.status} onChange={e => setReview({ ...review, status: e.target.value })}>{defectStatuses.map(s => <option key={s} value={s}>{defectStatusLabels[s]}</option>)}</select></div>
            <div className="space-y-2"><Label htmlFor="defect-review-resolution">Resolution notes</Label><Textarea id="defect-review-resolution" rows={3} maxLength={4000} value={review.resolution} onChange={e => setReview({ ...review, resolution: e.target.value })} /></div>
            {opened.resolved_at && <p className="text-xs text-muted-foreground">Resolved {when(opened.resolved_at)}</p>}
            <footer className="flex justify-end gap-3"><Button type="button" variant="outline" onClick={() => startEdit(opened)}>Edit details</Button><Button type="submit" disabled={saveReview.isPending}>{saveReview.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}Save status</Button></footer>
          </form>}
          {!canManage && opened.reported_by === userId && opened.status === 'open' && <footer className="flex justify-end border-t pt-4"><Button variant="outline" onClick={() => startEdit(opened)}>Edit details</Button></footer>}
        </>}
      </DialogContent>
    </Dialog>
  </section>;
}
