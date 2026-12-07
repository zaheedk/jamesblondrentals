import { useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';
import { draftSchema, instant, localTime, draftVehicles, type DeskReservation, type DeskVehicle, type DeskLocation, type DeskCategory } from '@/lib/reservation-desk';
import type { Json, Tables } from '@/integrations/supabase/types';

type Props = { entry: Partial<DeskReservation> | null; kind: 'reservation' | 'quotation'; locations: DeskLocation[]; categories: DeskCategory[]; vehicles: DeskVehicle[]; reservations: DeskReservation[]; settings: Tables<'booking_location_settings'>[]; onClose: () => void; onSaved: (id: string) => void };
export default function ReservationDraftEditor({ entry, kind, locations, categories, vehicles, reservations, settings, onClose, onSaved }: Props) {
  const zone = (id: string) => settings.find(s => s.location_id === id)?.timezone || 'Pacific/Auckland';
  const [values, setValues] = useState({ status: entry?.status || kind, pickup_location_id: entry?.pickup_location_id || '', return_location_id: entry?.return_location_id || '', category_id: entry?.category_id || '', vehicle_id: entry?.vehicle_id || null,
    customer_first_name: entry?.customer_first_name || '', customer_last_name: entry?.customer_last_name || '', customer_email: entry?.customer_email || '', customer_phone: entry?.customer_phone || '', driver_age: entry?.driver_age ?? null,
    agent_name: entry?.agent_name || '', agent_reference: entry?.agent_reference || '', flight_number: entry?.flight_number || '', notes: entry?.notes || '', cancel_reason: entry?.cancel_reason || '', request_id: entry?.request_id || crypto.randomUUID(), revision: entry?.revision || 1 });
  const [pickup, setPickup] = useState(entry?.pickup_at ? localTime(entry.pickup_at, zone(entry.pickup_location_id || '')) : '');
  const [end, setEnd] = useState(entry?.return_at ? localTime(entry.return_at, zone(entry.return_location_id || '')) : '');
  const [saving, setSaving] = useState(false); const [error, setError] = useState('');
  const readOnly = entry?.status === 'cancelled';
  const set = (key: string, value: unknown) => { setError(''); setValues(v => ({ ...v, [key]: value })); };
  const available = useMemo(() => {
    const c = categories.find(c => c.id === values.category_id); const l = locations.find(l => l.id === values.pickup_location_id);
    if (!c || !l || !pickup || !end || !values.return_location_id) return [];
    try { return draftVehicles(vehicles, reservations, c, l, values.return_location_id, instant(pickup, zone(l.id)), instant(end, zone(values.return_location_id)), entry?.id, Math.max(0, ...settings.map(s => s.turnaround_hours || 0))); } catch { return []; }
  }, [values.category_id, values.pickup_location_id, values.return_location_id, pickup, end, vehicles, reservations, settings]);
  const save = async () => {
    setError('');
    try {
      const parsed = draftSchema.parse({ ...values, pickup_at: instant(pickup, zone(values.pickup_location_id)), return_at: instant(end, zone(values.return_location_id)) });
      setSaving(true);
      const r = await supabase.rpc('booking_reservation_save', { _id: entry?.id || null, _data: parsed as Json });
      if (r.error) throw r.error;
      toast.success('Draft saved'); onSaved(r.data); onClose();
    } catch (e) {
      const message = e && typeof e === 'object' && 'issues' in e ? (e as { issues: { message: string }[] }).issues[0]?.message : e && typeof e === 'object' && 'message' in e ? String(e.message) : 'Unable to save draft';
      setError(message || 'Check the draft details');
    } finally { setSaving(false); }
  };
  const input = (key: keyof typeof values, label: string, type = 'text') => <div className="space-y-2" key={key}><Label htmlFor={'draft-' + key}>{label}</Label><Input id={'draft-' + key} type={type} disabled={readOnly} maxLength={key === 'agent_reference' ? 60 : key === 'customer_email' ? 254 : 80} value={values[key] == null ? '' : String(values[key])} onChange={e => set(key, key === 'driver_age' ? (e.target.value ? Number(e.target.value) : null) : e.target.value)} /></div>;
  const select = (key: string, label: string, options: { id: string; name: string }[], none = 'Choose') => <div className="space-y-2"><Label htmlFor={'draft-' + key}>{label}</Label><Select disabled={readOnly} value={String(values[key as keyof typeof values] || 'none')} onValueChange={v => { set(key, v === 'none' ? null : v); if (key !== 'vehicle_id') set('vehicle_id', null); }}><SelectTrigger id={'draft-' + key}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">{none}</SelectItem>{options.map(o => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}</SelectContent></Select></div>;
  return <Dialog open onOpenChange={o => { if (!o && !saving) onClose(); }}><DialogContent className="management-theme max-w-4xl p-0 gap-0 max-h-[92dvh] overflow-hidden flex flex-col"><DialogHeader className="management-editor-header text-left"><DialogTitle>{entry?.reservation_no || (kind === 'quotation' ? 'New quotation draft' : 'New reservation draft')}</DialogTitle><DialogDescription>Unpriced draft{entry?.id ? ' · revision ' + entry.revision : ''}</DialogDescription></DialogHeader>
    <Tabs defaultValue="driver" className="flex flex-col flex-1 min-h-0"><TabsList className="rounded-none border-b bg-card p-2 h-auto justify-start shrink-0"><TabsTrigger value="driver">Driver details</TabsTrigger><TabsTrigger value="booking">Booking details</TabsTrigger><TabsTrigger value="notes">Notes</TabsTrigger></TabsList><div className="overflow-y-auto px-6 sm:px-8 min-h-0 flex-1">
      <TabsContent value="driver" className="py-6 space-y-6"><div className="grid sm:grid-cols-2 gap-5">{input('customer_first_name', 'First name')}{input('customer_last_name', 'Surname *')}{input('customer_email', 'Customer email', 'email')}{input('customer_phone', 'Phone / mobile')}{input('driver_age', 'Youngest driver age', 'number')}</div><div className="border-t pt-5"><h3 className="font-semibold mb-4">Agent reference</h3><div className="grid sm:grid-cols-2 gap-5">{input('agent_name', 'Agent / company')}{input('agent_reference', 'Agent booking reference')}</div></div></TabsContent>
      <TabsContent value="booking" className="py-6 space-y-5"><div className="grid sm:grid-cols-2 gap-5">{select('pickup_location_id', 'Pickup location *', locations)}{select('return_location_id', 'Return location *', locations)}<div className="space-y-2"><Label htmlFor="draft-pickup">Pickup date & time *</Label><Input disabled={readOnly} id="draft-pickup" type="datetime-local" value={pickup} onChange={e => { setPickup(e.target.value); set('vehicle_id', null); }} /><p className="text-xs text-muted-foreground">{zone(values.pickup_location_id)}</p></div><div className="space-y-2"><Label htmlFor="draft-return">Return date & time *</Label><Input disabled={readOnly} id="draft-return" type="datetime-local" value={end} onChange={e => { setEnd(e.target.value); set('vehicle_id', null); }} /><p className="text-xs text-muted-foreground">{zone(values.return_location_id)}</p></div>{select('category_id', 'Vehicle category *', categories)}{input('flight_number', 'Flight number')}</div>
        {values.status === 'reservation' && <div className="border-t pt-5 space-y-3"><h3 className="font-semibold">Draft vehicle allocation</h3>{select('vehicle_id', 'Vehicle', available.map(v => ({ id: v.id, name: `${v.rego} · ${[v.make, v.model].filter(Boolean).join(' ')}` })), 'Unallocated')}<p className="text-xs text-muted-foreground">{available.length} vehicles without a draft conflict</p></div>}
      </TabsContent>
      <TabsContent value="notes" className="py-6 space-y-5"><div className="space-y-2"><Label htmlFor="draft-notes">Internal notes</Label><Textarea disabled={readOnly} id="draft-notes" maxLength={4000} value={values.notes} onChange={e => set('notes', e.target.value)} /></div>{entry?.id && !readOnly && <div className="border-t pt-5 space-y-3"><Label htmlFor="draft-cancel-reason">Cancellation reason</Label><Textarea id="draft-cancel-reason" maxLength={500} value={values.cancel_reason} onChange={e => set('cancel_reason', e.target.value)} /><Button variant={values.status === 'cancelled' ? 'destructive' : 'outline'} disabled={!values.cancel_reason.trim()} onClick={() => set('status', values.status === 'cancelled' ? entry.status : 'cancelled')}>{values.status === 'cancelled' ? 'Marked for cancellation' : 'Mark draft for cancellation'}</Button></div>}{readOnly && <p>{entry?.cancel_reason}</p>}</TabsContent>
    </div></Tabs>{error && <p role="alert" className="text-destructive text-sm border-t px-6 py-3">{error}</p>}<div className="flex justify-end gap-3 border-t bg-muted/30 px-6 py-4 shrink-0"><Button variant="outline" disabled={saving} onClick={onClose}>{readOnly ? 'Close' : 'Cancel'}</Button>{!readOnly && <Button disabled={saving} onClick={save}>{saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}Save draft</Button>}</div>
  </DialogContent></Dialog>;
}