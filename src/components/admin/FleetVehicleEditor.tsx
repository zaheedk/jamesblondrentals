import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';
export type FleetVehicle = Tables<'vehicles'> & { details?: Tables<'fleet_vehicle_details'> };
export function FleetVehicleEditor({ vehicle, branches, categories, onClose, onSaved }: { vehicle: FleetVehicle | null; branches: Tables<'branches'>[]; categories: Tables<'vehicle_categories'>[]; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState<Record<string, string>>(() => {
    const merged = { ...vehicle, ...vehicle?.details };
    return Object.fromEntries(Object.entries(merged).filter(([key]) => key !== 'details').map(([k, v]) => [k, v == null ? '' : String(v)]));
  });
  const [active, setActive] = useState(vehicle?.active ?? true);
  const [saving, setSaving] = useState(false);
  const field = (key: string, label: string, type = 'text', choices?: string[]) => <div key={key} className="space-y-1.5"><Label htmlFor={'fleet-' + key}>{label}</Label>{choices ? <select id={'fleet-' + key} className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={form[key] || ''} onChange={e => setForm({ ...form, [key]: e.target.value })}><option value="">Not recorded</option>{form[key] && !choices.includes(form[key]) && <option>{form[key]}</option>}{choices.map(c => <option key={c}>{c}</option>)}</select> : <Input id={'fleet-' + key} type={type} min={type === 'number' ? 0 : undefined} maxLength={type === 'text' ? (key === 'rego' ? 12 : 60) : undefined} value={form[key] || ''} onChange={e => setForm({ ...form, [key]: key === 'rego' ? e.target.value.toUpperCase() : e.target.value })}/>}</div>;
  const save = async () => {
    if (!form.rego?.trim()) return toast.error('Enter a registration');
    const num = (k: string) => form[k] ? Number(form[k]) : null;
    const date = (k: string) => form[k] || null;
    setSaving(true);
    const { error } = await supabase.rpc('fleet_save_vehicle', { _id: vehicle?.id ?? null, _vehicle: { rego: form.rego.trim(), make: form.make || null, model: form.model || null, year: num('year'), category: form.category || null, branch: form.branch || null, active }, _details: { fleet_number: form.fleet_number || '', vin: form.vin || '', engine_number: form.engine_number || '', key_number: form.key_number || '', owning_branch: form.owning_branch || '', transmission: form.transmission || '', fuel_type: form.fuel_type || '', tank_capacity: num('tank_capacity'), colour: form.colour || '', odometer: num('odometer'), inspection_due: date('inspection_due'), registration_due: date('registration_due'), ruc_due_km: num('ruc_due_km'), service_due_km: num('service_due_km'), on_fleet_date: date('on_fleet_date'), off_fleet_date: date('off_fleet_date'), notes: form.notes || '' } });
    setSaving(false);
    if (error) return toast.error(error.code === '23505' ? 'That registration already exists' : error.message);
    toast.success('Vehicle saved'); onSaved(); onClose();
  };
  return <Dialog open onOpenChange={o => { if (!o && !saving) onClose(); }}><DialogContent className="max-w-3xl max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>{vehicle ? vehicle.rego + ' · Vehicle details' : 'Add vehicle'}</DialogTitle></DialogHeader><Tabs defaultValue="vehicle"><TabsList className="w-full"><TabsTrigger value="vehicle">Vehicle</TabsTrigger><TabsTrigger value="compliance">Compliance</TabsTrigger><TabsTrigger value="fleet">Fleet & notes</TabsTrigger></TabsList><TabsContent value="vehicle" className="grid gap-4 sm:grid-cols-2 pt-3">{field('rego', 'Registration *')}{field('fleet_number', 'Fleet number')}{field('make', 'Make')}{field('model', 'Model')}{field('year', 'Year', 'number')}{field('category', 'Category', 'text', categories.map(c => c.name))}{field('branch', 'Current location', 'text', branches.map(b => b.code))}{field('owning_branch', 'Owning location', 'text', branches.map(b => b.code))}{field('transmission', 'Transmission', 'text', ['Automatic', 'Manual', 'Other'])}{field('fuel_type', 'Fuel type', 'text', ['Petrol', 'Diesel', 'Hybrid', 'Electric', 'Other'])}{field('tank_capacity', 'Tank capacity (litres)', 'number')}{field('colour', 'Colour')}{field('vin', 'VIN')}{field('engine_number', 'Engine number')}{field('key_number', 'Key number')}</TabsContent><TabsContent value="compliance" className="grid gap-4 sm:grid-cols-2 pt-3">{field('odometer', 'Current odometer (km)', 'number')}{field('inspection_due', 'WOF / COF due', 'date')}{field('registration_due', 'Registration due', 'date')}{field('ruc_due_km', 'RUC due at (km)', 'number')}{field('service_due_km', 'Service due at (km)', 'number')}</TabsContent><TabsContent value="fleet" className="space-y-4 pt-3"><div className="grid gap-4 sm:grid-cols-2">{field('on_fleet_date', 'On fleet date', 'date')}{field('off_fleet_date', 'Off fleet date', 'date')}</div><div className="flex gap-2 items-center"><Checkbox id="fleet-active" checked={active} onCheckedChange={v => setActive(v === true)}/><Label htmlFor="fleet-active">Active in vehicle register</Label></div><Label htmlFor="fleet-notes">Staff notes</Label><Textarea id="fleet-notes" maxLength={4000} value={form.notes || ''} onChange={e => setForm({ ...form, notes: e.target.value })}/></TabsContent></Tabs><div className="flex justify-end gap-2 border-t pt-4"><Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button onClick={save} disabled={saving}>{saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin"/> : <Save className="h-4 w-4 mr-2"/>}Save vehicle</Button></div></DialogContent></Dialog>;
}
