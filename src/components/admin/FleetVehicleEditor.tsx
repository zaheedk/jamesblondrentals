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
import { Loader2, Save, Car, Fingerprint, Settings2, MapPin, ShieldCheck, CalendarDays, FileText } from 'lucide-react';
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
  const group = (title: string, icon: React.ReactNode, children: React.ReactNode) => <section className="management-form-section"><div className="management-section-heading">{icon}<h3>{title}</h3></div><div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">{children}</div></section>;
  return <Dialog open onOpenChange={o => { if (!o && !saving) onClose(); }}>
    <DialogContent className="management-theme fleet-editor max-w-4xl p-0 gap-0 overflow-hidden max-h-[92dvh] flex flex-col">
      <DialogHeader className="management-editor-header text-left">
        <div className="flex items-start gap-4"><span className="management-editor-icon"><Car className="h-6 w-6"/></span><div><p className="text-xs font-semibold text-muted-foreground mb-1">VEHICLE REGISTER</p><DialogTitle className="text-2xl font-semibold">{vehicle ? vehicle.rego + ' · Vehicle details' : 'Add vehicle'}</DialogTitle>{vehicle && <p className="text-sm text-muted-foreground mt-1">{[vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(' ')}{vehicle.branch ? ' / ' + vehicle.branch : ''}</p>}</div></div>
      </DialogHeader>
      <Tabs defaultValue="vehicle" className="flex flex-col min-h-0 flex-1">
        <TabsList className="management-editor-tabs w-full justify-start rounded-none h-14 shrink-0 px-6 sm:px-8 bg-card border-b">
          <TabsTrigger value="vehicle"><Car className="h-4 w-4 mr-2 hidden sm:block"/>Vehicle</TabsTrigger>
          <TabsTrigger value="compliance"><ShieldCheck className="h-4 w-4 mr-2 hidden sm:block"/>Compliance</TabsTrigger>
          <TabsTrigger value="fleet"><FileText className="h-4 w-4 mr-2 hidden sm:block"/>Fleet & notes</TabsTrigger>
        </TabsList>
        <div className="management-form-scroll overflow-y-auto min-h-0 px-6 sm:px-8 bg-card">
          <TabsContent value="vehicle" className="mt-0">
            {group('Vehicle identity', <Fingerprint className="h-4 w-4"/>, <>{field('rego', 'Registration *')}{field('fleet_number', 'Fleet number')}{field('make', 'Make')}{field('model', 'Model')}{field('year', 'Year', 'number')}{field('category', 'Category', 'text', categories.map(c => c.name))}</>)}
            {group('Specifications', <Settings2 className="h-4 w-4"/>, <>{field('transmission', 'Transmission', 'text', ['Automatic', 'Manual', 'Other'])}{field('fuel_type', 'Fuel type', 'text', ['Petrol', 'Diesel', 'Hybrid', 'Electric', 'Other'])}{field('tank_capacity', 'Tank capacity (litres)', 'number')}{field('colour', 'Colour')}{field('vin', 'VIN')}{field('engine_number', 'Engine number')}{field('key_number', 'Key number')}</>)}
            {group('Location assignment', <MapPin className="h-4 w-4"/>, <>{field('branch', 'Current location', 'text', branches.map(b => b.code))}{field('owning_branch', 'Owning location', 'text', branches.map(b => b.code))}</>)}
          </TabsContent>
          <TabsContent value="compliance" className="mt-0">
            {group('Registration & inspection', <ShieldCheck className="h-4 w-4"/>, <>{field('inspection_due', 'WOF / COF due', 'date')}{field('registration_due', 'Registration due', 'date')}</>)}
            {group('Odometer & servicing', <Settings2 className="h-4 w-4"/>, <>{field('odometer', 'Current odometer (km)', 'number')}{field('ruc_due_km', 'RUC due at (km)', 'number')}{field('service_due_km', 'Service due at (km)', 'number')}</>)}
          </TabsContent>
          <TabsContent value="fleet" className="mt-0">
            {group('Fleet lifecycle', <CalendarDays className="h-4 w-4"/>, <>{field('on_fleet_date', 'On fleet date', 'date')}{field('off_fleet_date', 'Off fleet date', 'date')}<div className="sm:col-span-2 flex gap-3 items-center py-3"><Checkbox id="fleet-active" checked={active} onCheckedChange={v => setActive(v === true)}/><Label htmlFor="fleet-active">Active in vehicle register</Label></div></>)}
            <section className="management-form-section"><div className="management-section-heading"><FileText className="h-4 w-4"/><h3>Internal notes</h3></div><Label htmlFor="fleet-notes">Staff notes</Label><Textarea className="mt-2 min-h-32" id="fleet-notes" maxLength={4000} value={form.notes || ''} onChange={e => setForm({ ...form, notes: e.target.value })}/></section>
          </TabsContent>
        </div>
      </Tabs>
      <div className="management-editor-footer flex flex-wrap items-center justify-between gap-3 px-6 sm:px-8 py-4 border-t shrink-0 bg-muted/30"><span className="text-xs text-muted-foreground hidden sm:block">{vehicle ? 'Vehicle record' : 'New vehicle record'}</span><div className="flex justify-end gap-3 ml-auto"><Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button onClick={save} disabled={saving}>{saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin"/> : <Save className="h-4 w-4 mr-2"/>}Save vehicle</Button></div></div>
    </DialogContent>
  </Dialog>;
}
