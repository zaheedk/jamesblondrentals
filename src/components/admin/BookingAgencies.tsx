import { useState } from 'react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2, Save } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AGENT_COLLECTS, agentCollectLabels, useAgencies, type Agency } from '@/lib/agencies';

const commission = (a: Agency) => a.commission_type === 'percent' ? `${Number(a.commission_rate)}%` : `$${Number(a.commission_rate).toFixed(2)}`;

export default function BookingAgencies() {
  const query = useAgencies();
  const client = useQueryClient();
  const [editing, setEditing] = useState<Agency | null>(null);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!editing) return;
    setSaving(true);
    const { id, code, name, inactive, commission_type, commission_rate, rate_type, wholesale, collects } = editing;
    const result = await supabase.from('booking_agencies' as never).update({ code, name, inactive, commission_type, commission_rate, rate_type, wholesale, collects } as never).eq('id', id);
    setSaving(false);
    if (result.error) { toast.error(result.error.message); return; }
    toast.success('Agency saved'); setEditing(null); client.invalidateQueries({ queryKey: ['booking-agencies'] });
  };
  if (query.isLoading) return <Loader2 className="h-5 w-5 animate-spin" />;
  if (query.error) return <p role="alert" className="text-destructive">Agencies could not be loaded. {query.error.message}</p>;
  return <section className="space-y-4" aria-label="Agencies">
    <Table><TableHeader><TableRow><TableHead>Code</TableHead><TableHead>Agency name</TableHead><TableHead>Inactive</TableHead><TableHead>Commission</TableHead><TableHead>Rate type</TableHead><TableHead>Wholesale</TableHead><TableHead>Agent collects</TableHead><TableHead>API bookings</TableHead><TableHead>Booking system</TableHead><TableHead /></TableRow></TableHeader>
      <TableBody>{(query.data || []).map(a => <TableRow key={a.id}><TableCell className="font-medium text-destructive">{a.code}</TableCell><TableCell>{a.name}</TableCell><TableCell>{a.inactive ? 'Yes' : ''}</TableCell><TableCell>{commission(a)}</TableCell><TableCell>{a.rate_type}</TableCell><TableCell>{a.wholesale ? 'Yes' : 'No'}</TableCell><TableCell>{a.collects.length ? a.collects.map(c => agentCollectLabels[c]).join(', ') : 'Nothing'}</TableCell><TableCell>{a.api_bookings}</TableCell><TableCell>{a.api_backend === 'rcm' ? 'RCM' : 'James Blond'}</TableCell><TableCell><Button size="sm" variant="outline" onClick={() => setEditing({ ...a })}>Edit</Button></TableCell></TableRow>)}</TableBody></Table>
    {editing && <div className="grid max-w-2xl gap-3 border p-4 text-sm">
      <h3 className="font-semibold">Edit {editing.name}</h3>
      <label className="grid gap-1">Agency code<Input value={editing.code} maxLength={30} onChange={e => setEditing({ ...editing, code: e.target.value })} /></label>
      <label className="grid gap-1">Agency name<Input value={editing.name} maxLength={120} onChange={e => setEditing({ ...editing, name: e.target.value })} /></label>
      <div className="flex gap-3"><label className="grid gap-1">Commission<Input type="number" min={0} step="0.01" value={editing.commission_rate} onChange={e => setEditing({ ...editing, commission_rate: Number(e.target.value) })} /></label>
        <label className="grid gap-1">Commission type<select className="h-10 border px-2" value={editing.commission_type} onChange={e => setEditing({ ...editing, commission_type: e.target.value as Agency['commission_type'] })}><option value="percent">%</option><option value="amount">$</option></select></label>
        <label className="grid gap-1">Rate type<select className="h-10 border px-2" value={editing.rate_type} onChange={e => setEditing({ ...editing, rate_type: e.target.value })}><option value="">—</option><option>Full Payment</option></select></label></div>
      <label className="flex items-center gap-2"><input type="checkbox" checked={editing.wholesale} onChange={e => setEditing({ ...editing, wholesale: e.target.checked })} />Wholesale agent (rates hidden on invoices, confirmations and agreements)</label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={editing.inactive} onChange={e => setEditing({ ...editing, inactive: e.target.checked })} />Inactive</label>
      <fieldset className="grid gap-1"><legend className="font-medium">Usually collected by the agent (the booking can override this; security bond is always collected at the desk)</legend>{AGENT_COLLECTS.map(item => <label key={item} className="flex items-center gap-2"><input type="checkbox" checked={editing.collects.includes(item)} onChange={e => setEditing({ ...editing, collects: e.target.checked ? [...editing.collects, item] : editing.collects.filter(c => c !== item) })} />{agentCollectLabels[item]}</label>)}</fieldset>
      <div className="flex gap-2"><Button onClick={save} disabled={saving}>{saving ? <Loader2 className="animate-spin" /> : <Save />}Save agency</Button><Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button></div>
    </div>}
  </section>;
}
