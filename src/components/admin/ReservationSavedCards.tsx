import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { CheckCircle2, CreditCard, ExternalLink, Loader2, LockKeyhole, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

type Provider = 'windcave';
type SavedCard = { id: string; provider: string; status: string; card_brand: string | null; card_last4: string | null; card_expiry_month: number | null; card_expiry_year: number | null; failure_reason: string | null; created_at: string; verified_at: string | null };
const providerName = (_provider: Provider) => 'Windcave';
const errorText = async (error: unknown) => error instanceof FunctionsHttpError ? (await error.context.json().catch(() => ({ error: 'Card setup failed' }))).error : error instanceof Error ? error.message : 'Card setup failed';

export default function ReservationSavedCards({ reservationId, reservationNumber, customerEmail, disabled, onCards }: { reservationId?: string; reservationNumber?: string; customerEmail?: string; disabled: boolean; onCards?: (cards: { id: string; label: string }[]) => void }) {
  const [provider, setProvider] = useState<Provider | null>(null);
  const [consent, setConsent] = useState(false);
  const [attemptId, setAttemptId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const cards = useQuery({ queryKey: ['booking-saved-cards', reservationId], enabled: !!reservationId, queryFn: async () => {
    const owner = await supabase.from('booking_reservations').select('customer_id').eq('id', reservationId!).maybeSingle();
    const customerId = owner.data?.customer_id;
    const scope = customerId ? `reservation_id.eq.${reservationId},and(customer_id.eq.${customerId},status.eq.active)` : `reservation_id.eq.${reservationId}`;
    const result = await supabase.from('booking_payment_methods').select('id,provider,status,card_brand,card_last4,card_expiry_month,card_expiry_year,failure_reason,created_at,verified_at').or(scope).order('created_at', { ascending: false });
    if (result.error) throw result.error;
    return result.data as SavedCard[];
  } });
  useEffect(() => { setConsent(false); setAttemptId(''); setError(''); }, [provider]);
  const active = (cards.data || []).filter(card => card.status === 'active');
  const chargeable = active.filter(card => card.provider === 'windcave').map(card => ({ id: card.id, label: `${card.card_brand || 'Card'} ${card.card_last4 ? `•••• ${card.card_last4}` : ''}${card.card_expiry_month ? ` · ${String(card.card_expiry_month).padStart(2, '0')}/${card.card_expiry_year}` : ''}` }));
  const chargeKey = chargeable.map(card => card.id).join(',');
  useEffect(() => { onCards?.(chargeable); }, [chargeKey]);

  const start = async () => {
    if (!provider || !reservationId || !consent) return;
    setBusy(true); setError('');
    const { data, error: invokeError } = await supabase.functions.invoke('booking-save-card', { body: { action: 'start', provider, reservationId, consent: true, returnOrigin: window.location.origin } });
    if (invokeError || !data?.checkoutUrl) { setError(invokeError ? await errorText(invokeError) : data?.error || 'The secure card form could not be opened.'); setBusy(false); return; }
    setAttemptId(data.attemptId);
    const popup = window.open(data.checkoutUrl, `${provider}-add-card`, 'popup=yes,width=640,height=780');
    if (popup) popup.opener = null;
    else setError('Your browser blocked the secure card window. Allow popups, then try again.');
    await cards.refetch(); setBusy(false);
  };
  const check = async () => {
    if (!attemptId) return;
    setBusy(true); setError('');
    const { data, error: invokeError } = await supabase.functions.invoke('booking-save-card', { body: { action: 'confirm', attemptId } });
    if (invokeError) setError(await errorText(invokeError));
    else if (data?.status === 'active') { toast.success('Card verified and saved to this booking'); setAttemptId(''); await cards.refetch(); }
    else if (data?.status === 'failed') setError(data.error || 'The card was not accepted.');
    else toast.info('The provider has not finished the card form yet.');
    setBusy(false);
  };

  return <>
    <section className="mt-3 border-t pt-3" aria-label="Saved cards">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="flex items-center gap-2"><CreditCard className="h-4 w-4" />Saved cards for later charges</h3><p className="mt-1 text-xs text-muted-foreground">No payment is taken when the card is added. Use Charge card above to take a payment.</p></div><div className="flex gap-2"><Button type="button" size="sm" variant="outline" disabled={disabled || !reservationId} onClick={() => setProvider('windcave')}>Add Windcave card</Button></div></div>
      {!reservationId && <p className="mt-2 text-xs text-muted-foreground">Save the booking before adding a card.</p>}
      {active.length > 0 && <div className="mt-2 grid gap-1">{active.map(card => <p key={card.id} className="flex items-center gap-2 text-sm"><CheckCircle2 className="h-4 w-4 text-primary" /><span className="capitalize">{card.provider}</span><strong>{card.card_brand || 'Card'} {card.card_last4 ? `•••• ${card.card_last4}` : ''}</strong>{card.card_expiry_month && <span>expires {String(card.card_expiry_month).padStart(2, '0')}/{card.card_expiry_year}</span>}</p>)}</div>}
      {cards.error && <p role="alert" className="mt-2 text-xs text-destructive">Saved cards could not be loaded.</p>}
    </section>

    <Dialog open={!!provider} onOpenChange={open => { if (!open && !busy) setProvider(null); }}>
      <DialogContent className="management-theme max-w-lg">
        <DialogHeader><DialogTitle>{provider ? `${providerName(provider)} Add Card` : 'Add Card'}</DialogTitle><DialogDescription>Credit Card Payment · save for later charges</DialogDescription></DialogHeader>
        <div className="grid grid-cols-[130px_1fr] gap-x-3 gap-y-2 border bg-muted/30 p-4 text-sm"><span className="text-muted-foreground">Booking</span><strong>{reservationNumber || 'Saved booking'}</strong><span className="text-muted-foreground">Customer email</span><strong className="break-all">{customerEmail || 'Not supplied'}</strong><span className="text-muted-foreground">Amount now</span><strong>NZD $0.00</strong></div>
        <p className="flex gap-2 text-sm text-muted-foreground"><LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" />The secure {provider ? providerName(provider) : 'provider'} window collects the card number, expiry and security code directly. James Blond never sees or stores those details.</p>
        <label className="flex cursor-pointer items-start gap-3 border p-3 text-sm"><Checkbox checked={consent} onCheckedChange={value => setConsent(value === true)} /><span>The customer has agreed to save this card on their customer record for later staff-authorised charges. Staff may enter it with the customer by phone or at the counter.</span></label>
        {attemptId && <p className="border bg-muted/30 p-3 text-sm">The secure form was opened. Complete it there, then come back and check the result. A card is saved only after provider verification.</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter className="gap-2 sm:space-x-0"><Button type="button" variant="ghost" disabled={busy} onClick={() => setProvider(null)}>Cancel</Button>{attemptId ? <Button type="button" disabled={busy} onClick={check}>{busy ? <Loader2 className="animate-spin" /> : <RefreshCw />}Check card status</Button> : <Button type="button" disabled={busy || !consent} onClick={start}>{busy ? <Loader2 className="animate-spin" /> : <ExternalLink />}Open secure card form</Button>}</DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
