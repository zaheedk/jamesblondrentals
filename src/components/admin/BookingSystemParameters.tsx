import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { SYSTEM_PARAM_GROUPS, useSystemParams, type ParamValue, type SystemParam } from '@/lib/system-parameters';

function Value({ p, value, onChange }: { p: SystemParam; value: ParamValue; onChange: (v: ParamValue) => void }) {
  const id = `param-${p.key}`;
  if (typeof p.default === 'boolean') return <div role="radiogroup" aria-label={p.label} className="flex gap-4 text-sm">{[true, false].map(v => <label key={String(v)} className="flex items-center gap-1.5 cursor-pointer"><input type="radio" name={id} checked={value === v} onChange={() => onChange(v)} className="accent-primary" />{v ? 'Yes' : 'No'}</label>)}</div>;
  if (p.options) return <select id={id} aria-label={p.label} className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={String(value)} onChange={e => onChange(e.target.value)}>{p.options.map(o => <option key={o}>{o}</option>)}</select>;
  if (typeof p.default === 'number') return <Input id={id} aria-label={p.label} type="number" min={0} max={p.max} value={String(value)} onChange={e => onChange(Math.min(p.max ?? 1e6, Math.max(0, Math.round(Number(e.target.value) || 0))))} />;
  return <Input id={id} aria-label={p.label} maxLength={300} value={String(value)} onChange={e => onChange(e.target.value)} />;
}

export default function BookingSystemParameters({ userId }: { userId: string }) {
  const client = useQueryClient();
  const query = useSystemParams();
  const [values, setValues] = useState<Record<string, ParamValue>>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (query.data) setValues(query.data); }, [query.data]);
  const save = async () => {
    setSaving(true);
    const r = await supabase.from('booking_system_parameters' as never).upsert({ id: 'main', params: values, updated_by: userId } as never);
    setSaving(false);
    if (r.error) { toast.error('System parameters could not be saved.'); return; }
    toast.success('System parameters saved');
    client.invalidateQueries({ queryKey: ['booking-system-parameters'] });
  };
  if (query.isLoading) return <Loader2 className="h-6 w-6 animate-spin" />;
  if (query.error) return <p role="alert" className="text-destructive">{(query.error as Error).message}</p>;
  return <section className="space-y-4">
    <p className="text-sm text-muted-foreground">Settings marked <Badge variant="secondary">In use</Badge> already change how the booking system behaves. The rest are saved now and will be followed as those features are built.</p>
    <Accordion type="multiple" className="space-y-3">
      {SYSTEM_PARAM_GROUPS.map(g => <AccordionItem key={g.title} value={g.title} className="border rounded-md bg-card">
        <AccordionTrigger className="px-4 text-primary">{g.title}</AccordionTrigger>
        <AccordionContent className="px-4">
          <div className="border rounded-sm divide-y text-sm"><div className="grid grid-cols-[1fr_200px] bg-muted/50 font-semibold"><span className="p-2">Description</span><span className="p-2 border-l">Value</span></div>
            {g.params.map((p, i) => <div key={p.key} className={`grid grid-cols-[1fr_200px] ${i % 2 ? '' : 'bg-muted/30'}`}><div className="p-2"><span>{p.label}</span>{p.active && <Badge variant="secondary" className="ml-2">In use</Badge>}{p.help && <p className="text-xs text-muted-foreground mt-1">{p.help}</p>}</div><div className="p-2 border-l">{values[p.key] !== undefined && <Value p={p} value={values[p.key]} onChange={v => setValues(x => ({ ...x, [p.key]: v }))} />}</div></div>)}
          </div>
        </AccordionContent>
      </AccordionItem>)}
    </Accordion>
    <div className="flex justify-end sticky bottom-2"><Button onClick={save} disabled={saving}>{saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}Save system parameters</Button></div>
  </section>;
}
