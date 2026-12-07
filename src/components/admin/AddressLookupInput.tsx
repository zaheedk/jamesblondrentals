import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Input } from '@/components/ui/input';

export type AddressParts = { address: string; suburb: string; city: string; state: string; postcode: string; country: string };
type Props = { id: string; value: string; onChange: (v: string) => void; onPick: (a: AddressParts) => void; disabled?: boolean };

/** Address field backed by Google Maps suggestions through the staff-only address-lookup function. */
export default function AddressLookupInput({ id, value, onChange, onPick, disabled }: Props) {
  const [list, setList] = useState<{ placeId: string; text: string }[]>([]); const [open, setOpen] = useState(false); const [note, setNote] = useState('');
  const session = useRef(crypto.randomUUID()); const seq = useRef(0); const typed = useRef(false);
  useEffect(() => {
    if (!typed.current || value.trim().length < 3) { setList([]); return; }
    const n = ++seq.current;
    const t = setTimeout(async () => {
      const r = await supabase.functions.invoke('address-lookup', { body: { action: 'suggest', input: value.trim(), session: session.current } });
      if (n !== seq.current) return;
      if (r.error) { setNote('Address suggestions unavailable — type the address manually'); setList([]); return; }
      setNote(''); setList(r.data?.suggestions || []); setOpen(true);
    }, 300);
    return () => clearTimeout(t);
  }, [value]);
  const pick = async (placeId: string, text: string) => {
    typed.current = false; setOpen(false); setList([]); onChange(text);
    const r = await supabase.functions.invoke('address-lookup', { body: { action: 'details', placeId, session: session.current } });
    session.current = crypto.randomUUID();
    if (!r.error && r.data) onPick(r.data as AddressParts);
  };
  return <div className="relative">
    <Input id={id} disabled={disabled} maxLength={200} placeholder="Enter a location" autoComplete="off" role="combobox" aria-expanded={open && list.length > 0} aria-controls={id + '-list'} value={value} onChange={e => { typed.current = true; onChange(e.target.value); }} onBlur={() => setTimeout(() => setOpen(false), 150)} />
    {open && list.length > 0 && <ul id={id + '-list'} role="listbox" className="absolute z-50 mt-1 w-full rounded-md border bg-popover shadow-lg text-sm">
      {list.map(s => <li key={s.placeId} role="option" aria-selected={false} className="px-3 py-2 cursor-pointer hover:bg-accent" onMouseDown={e => { e.preventDefault(); pick(s.placeId, s.text); }}>{s.text}</li>)}
      <li className="px-3 py-1 text-[10px] text-muted-foreground text-right">Powered by Google</li>
    </ul>}
    {note && <p className="text-xs text-muted-foreground mt-1">{note}</p>}
  </div>;
}
