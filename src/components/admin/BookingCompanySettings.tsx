import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';

type Field = { key: string; label: string; type?: 'boolean' | 'textarea' | 'email' };
const groups: { title: string; fields: Field[] }[] = [
  { title: 'Company', fields: [{ key: 'company_name', label: 'Company name *' }, { key: 'trading_name', label: 'Trading name' }, { key: 'business_registration', label: 'Business registration number' }, { key: 'licence_number', label: 'Operator licence number' }, { key: 'currency', label: 'Currency code' }, { key: 'insurance_hires', label: 'Insurance hires', type: 'boolean' }] },
  { title: 'Address', fields: [{ key: 'address', label: 'Street address' }, { key: 'suburb', label: 'Suburb / town' }, { key: 'city', label: 'City' }, { key: 'region', label: 'State / province' }, { key: 'postcode', label: 'Postcode' }, { key: 'country', label: 'Country' }] },
  { title: 'Contact', fields: [{ key: 'phone', label: 'Phone' }, { key: 'free_phone', label: 'Freephone' }, { key: 'mobile', label: 'Mobile' }, { key: 'fax', label: 'Fax' }, { key: 'email', label: 'Email', type: 'email' }, { key: 'cc_email', label: 'Copy email (cc)', type: 'email' }] },
  { title: 'Online & documents', fields: [{ key: 'website', label: 'Website' }, { key: 'terms_url', label: 'Terms & conditions link (https)' }, { key: 'privacy_url', label: 'Privacy link (https)' }, { key: 'map_url', label: 'Map link (https)' }, { key: 'payment_details', label: 'Account payment details', type: 'textarea' }] },
  { title: 'Brand', fields: [{ key: 'brand_enabled', label: 'Brand enabled', type: 'boolean' }, { key: 'brand_logo', label: 'Brand logo file' }, { key: 'banner_image', label: 'Booking banner image' }, { key: 'slogan', label: 'Slogan' }, { key: 'web_colour', label: 'Web colour (e.g. #1F2A44)' }, { key: 'notes', label: 'Internal notes', type: 'textarea' }] },
];

export default function BookingCompanySettings({ userId }: { userId: string }) {
  const client = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: ['booking-company', userId], queryFn: async () => {
    const r = await supabase.from('booking_company_settings' as never).select('*').eq('id', 'main').maybeSingle();
    if (r.error) throw r.error;
    return (r.data || {}) as Record<string, unknown>;
  } });
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (data) setValues(data); }, [data]);
  const set = (k: string, v: unknown) => setValues(x => ({ ...x, [k]: v }));
  const save = async () => {
    if (!String(values.company_name || '').trim()) { toast.error('Enter the company name'); return; }
    setSaving(true);
    const payload = Object.fromEntries(groups.flatMap(g => g.fields).map(f => [f.key, f.type === 'boolean' ? values[f.key] === true : String(values[f.key] ?? '').trim()]));
    const r = await supabase.from('booking_company_settings' as never).upsert({ id: 'main', ...payload } as never);
    setSaving(false);
    if (r.error) { toast.error(r.error.message.includes('HTTPS') ? 'Links must start with https://' : 'Company details could not be saved. Check emails, links and colour.'); return; }
    toast.success('Company details saved');
    client.invalidateQueries({ queryKey: ['booking-company', userId] });
  };
  if (isLoading) return <Loader2 className="h-6 w-6 animate-spin" />;
  if (error) return <p role="alert" className="text-destructive">{error.message}</p>;
  return <section className="space-y-6">
    {groups.map(g => <div key={g.title} className="bg-card border rounded-md p-5 sm:p-6"><h2 className="text-lg font-semibold mb-4">{g.title}</h2><div className="grid sm:grid-cols-2 gap-x-6 gap-y-5">{g.fields.map(f => {
      const id = 'company-' + f.key;
      if (f.type === 'boolean') return <div key={f.key} className="flex items-center gap-3 py-2"><Checkbox id={id} checked={values[f.key] === true} onCheckedChange={v => set(f.key, v === true)} /><Label htmlFor={id}>{f.label}</Label></div>;
      return <div key={f.key} className={`space-y-2 ${f.type === 'textarea' ? 'sm:col-span-2' : ''}`}><Label htmlFor={id}>{f.label}</Label>{f.type === 'textarea' ? <Textarea id={id} maxLength={2000} value={String(values[f.key] ?? '')} onChange={e => set(f.key, e.target.value)} /> : <Input id={id} type={f.type === 'email' ? 'email' : 'text'} maxLength={500} value={String(values[f.key] ?? '')} onChange={e => set(f.key, e.target.value)} />}</div>;
    })}</div></div>)}
    <div className="flex justify-end"><Button onClick={save} disabled={saving}>{saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}Save company details</Button></div>
  </section>;
}
