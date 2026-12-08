import { useState } from 'react';
import { Search, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { hasReservationSearch, reservationSearchFields, type ReservationSearch } from '@/lib/reservation-search';

export default function ReservationQuickSearch({ onClose, onSearch }: { onClose: () => void; onSearch: (search: ReservationSearch) => void }) {
  const [values, setValues] = useState<ReservationSearch>({});
  const [error, setError] = useState('');
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="management-theme w-[calc(100%-2rem)] max-w-lg max-h-[90dvh] overflow-y-auto rounded-md p-0 gap-0">
      <DialogHeader className="border-b px-6 py-5 text-left">
        <div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center bg-secondary text-primary"><Search className="h-5 w-5" /></span><DialogTitle className="text-base tracking-normal">Reservation quick search</DialogTitle></div>
        <DialogDescription className="pt-2">All saved bookings · All dates · All locations</DialogDescription>
      </DialogHeader>
      <form onSubmit={event => { event.preventDefault(); if (!hasReservationSearch(values)) { setError('Enter at least one search field.'); return; } onSearch(values); }}>
        <div className="space-y-4 px-6 py-5">{reservationSearchFields.map(({ key, label }) => <div key={key} className="space-y-1.5"><Label htmlFor={'quick-' + key} className="text-xs font-medium">{label}</Label><Input id={'quick-' + key} autoFocus={key === 'reference'} autoComplete="off" type="text" inputMode={key === 'mobile' ? 'tel' : key === 'email' ? 'email' : 'text'} value={values[key] || ''} onChange={event => { setValues(previous => ({ ...previous, [key]: event.target.value })); setError(''); }} /></div>)}{error && <p role="alert" className="text-sm text-destructive">{error}</p>}</div>
        <div className="flex justify-between gap-2 border-t bg-muted/30 px-6 py-4"><Button type="button" variant="ghost" size="sm" onClick={() => { setValues({}); setError(''); }}><RotateCcw className="mr-2 h-4 w-4" />Clear</Button><div className="flex gap-2"><Button type="button" variant="outline" size="sm" onClick={onClose}>Close</Button><Button type="submit" size="sm"><Search className="mr-2 h-4 w-4" />Search</Button></div></div>
      </form>
    </DialogContent>
  </Dialog>;
}