import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Input } from '@/components/ui/input';
import type { Database } from '@/integrations/supabase/types';

export type CustomerMatch = Database['public']['Functions']['booking_customer_search']['Returns'][number];
type Props = { id: string; value: string; onChange: (v: string) => void; onPick: (c: CustomerMatch) => void; type?: string; disabled?: boolean; maxLength?: number; placeholder?: string };

/** Text field that offers existing customers matching surname, email or mobile. */
export default function CustomerLookupInput({ id, value, onChange, onPick, type = 'text', disabled, maxLength, placeholder = 'Search' }: Props) {
  const [matches, setMatches] = useState<CustomerMatch[]>([]); const [open, setOpen] = useState(false); const [active, setActive] = useState(-1);
  const seq = useRef(0); const typed = useRef(false);
  useEffect(() => {
    if (!typed.current || value.trim().length < 2) { setMatches([]); return; }
    const n = ++seq.current;
    const t = setTimeout(async () => { const r = await supabase.rpc('booking_customer_search', { _q: value.trim() }); if (n === seq.current) { setMatches(r.data || []); setOpen(true); setActive(-1); } }, 300);
    return () => clearTimeout(t);
  }, [value]);
  const pick = (c: CustomerMatch) => { typed.current = false; setOpen(false); setMatches([]); onPick(c); };
  return <div className="relative">
    <Input id={id} type={type} disabled={disabled} maxLength={maxLength} placeholder={placeholder} autoComplete="off" role="combobox" aria-expanded={open && matches.length > 0} aria-controls={id + '-list'} value={value}
      onChange={e => { typed.current = true; onChange(e.target.value); }} onBlur={() => setTimeout(() => setOpen(false), 150)}
      onKeyDown={e => { if (!open || !matches.length) return; if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(matches.length - 1, a + 1)); } else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(0, a - 1)); } else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); pick(matches[active]); } else if (e.key === 'Escape') setOpen(false); }} />
    {open && matches.length > 0 && <ul id={id + '-list'} role="listbox" className="absolute z-50 mt-1 w-full max-h-64 overflow-auto rounded-md border bg-popover shadow-lg text-sm">
      {matches.map((c, i) => <li key={c.id} role="option" aria-selected={i === active} className={`px-3 py-2 cursor-pointer ${i === active ? 'bg-accent' : 'hover:bg-accent'}`} onMouseDown={e => { e.preventDefault(); pick(c); }}>
        <span className="font-medium">{c.last_name?.toUpperCase()}, {c.first_name}</span><span className="block text-xs text-muted-foreground truncate">{[c.email, c.mobile || c.phone, c.city].filter(Boolean).join(' · ')}</span>
      </li>)}
    </ul>}
  </div>;
}
