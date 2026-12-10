import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { Loader2, RefreshCw, RotateCcw, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { deskBalance, nzd, refundableAmount, type DeskPayment } from '@/lib/reservation-pricing';

type Card = { id: string; label: string };
const errorText = async (error: unknown) => error instanceof FunctionsHttpError ? (await error.context.json().catch(() => ({ error: 'Payment failed' }))).error : error instanceof Error ? error.message : 'Payment failed';
const label: Record<string, string> = { succeeded: 'Approved', failed: 'Declined', review: 'Check status', processing: 'Processing', creating: 'Processing', ready: 'Processing' };

export default function ReservationCardPayments({ reservationId, total, cards, disabled }: { reservationId?: string; total: number | null; cards: Card[]; disabled: boolean }) {
  const client = useQueryClient();
  const payments = useQuery({ queryKey: ['booking-desk-payments', reservationId], enabled: !!reservationId, queryFn: async () => {
    const result = await supabase.from('booking_payment_operations').select('id,kind,parent_id,amount,status,provider_reference,reason,failure_reason,created_at').eq('reservation_id', reservationId!).order('created_at');
    if (result.error) throw result.error;
    return result.data as DeskPayment[];
  } });
  const list = payments.data || [];
  const balance = deskBalance(total, list);
  const [dialog, setDialog] = useState<{ kind: 'charge' } | { kind: 'refund'; payment: DeskPayment } | null>(null);
  const [amount, setAmount] = useState('');
  const [cardId, setCardId] = useState('');
  const [reason, setReason] = useState('');
  const [requestId, setRequestId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const open = (next: NonNullable<typeof dialog>) => {
    setDialog(next); setError(''); setReason(''); setRequestId(crypto.randomUUID()); setCardId(cards[0]?.id || '');
    setAmount(next.kind === 'charge' ? (balance && balance > 0 ? balance.toFixed(2) : '') : refundableAmount(next.payment, list).toFixed(2));
  };
  const value = Number(amount);
  const limit = dialog?.kind === 'refund' ? refundableAmount(dialog.payment, list) : 20000;
  const valid = Number.isFinite(value) && value > 0 && value <= limit && /^\d+(\.\d{1,2})?$/.test(amount.trim()) && (dialog?.kind !== 'charge' || !!cardId) && (dialog?.kind !== 'refund' || reason.trim().length >= 3);

  const submit = async () => {
    if (!dialog || !valid || !reservationId) return;
    setBusy(true); setError('');
    const body = dialog.kind === 'charge' ? { action: 'charge', requestId, reservationId, cardId, amount: value } : { action: 'refund', requestId, paymentId: dialog.payment.id, amount: value, reason: reason.trim() };
    const { data, error: invokeError } = await supabase.functions.invoke('booking-payments', { body });
    await payments.refetch();
    await client.invalidateQueries({ queryKey: ['desk-invoice-payments', reservationId] });
    setBusy(false);
    if (invokeError) { setError(await errorText(invokeError)); return; }
    const status = data?.payment?.status;
    if (status === 'succeeded') { toast.success(dialog.kind === 'charge' ? `Charged ${nzd(value)}` : `Refunded ${nzd(value)}`); setDialog(null); }
    else if (status === 'failed') setError(data.payment.failure_reason || 'Windcave declined this transaction.');
    else { setError('Windcave has not confirmed the result. Do not try again: use Check status in the payment list.'); }
  };
  const check = async (payment: DeskPayment) => {
    const { error: invokeError } = await supabase.functions.invoke('booking-payments', { body: { action: 'status', paymentId: payment.id } });
    if (invokeError) toast.error(await errorText(invokeError)); await payments.refetch();
    await client.invalidateQueries({ queryKey: ['desk-invoice-payments', reservationId] });
  };

  return <>
    <section className="mt-3 border-t pt-3" aria-label="Windcave payments">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="flex items-center gap-2"><Wallet className="h-4 w-4" />Windcave payments</h3><p className="mt-1 text-xs text-muted-foreground">Balance owing after these payments: <strong>{nzd(balance)}</strong></p></div>
        <Button type="button" size="sm" disabled={disabled || !reservationId || !cards.length} onClick={() => open({ kind: 'charge' })}>Charge card</Button></div>
      {!cards.length && reservationId && <p className="mt-2 text-xs text-muted-foreground">Add a Windcave card below before charging.</p>}
      {list.length > 0 && <div className="mt-2 grid gap-1 text-sm">{list.map(payment => <div key={payment.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b py-1">
        <span className="w-28">{new Date(payment.created_at).toLocaleString('en-NZ', { dateStyle: 'short', timeStyle: 'short' })}</span>
        <strong className="w-16 capitalize">{payment.kind}</strong><span className="w-24">{payment.kind === 'refund' ? '−' : ''}{nzd(payment.amount)}</span>
        <span className={payment.status === 'failed' ? 'text-destructive' : ''}>{label[payment.status] || payment.status}{payment.failure_reason ? ` · ${payment.failure_reason}` : ''}</span>
        {payment.provider_reference && <span className="text-xs text-muted-foreground">Ref {payment.provider_reference}</span>}
        <span className="ml-auto flex gap-1">{['review', 'processing', 'creating'].includes(payment.status) && <Button type="button" size="sm" variant="outline" onClick={() => check(payment)}><RefreshCw />Check status</Button>}
          {payment.kind === 'charge' && refundableAmount(payment, list) > 0 && <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => open({ kind: 'refund', payment })}><RotateCcw />Refund</Button>}</span>
      </div>)}</div>}
      {payments.error && <p role="alert" className="mt-2 text-xs text-destructive">Payments could not be loaded.</p>}
    </section>
    <Dialog open={!!dialog} onOpenChange={next => { if (!next && !busy) setDialog(null); }}>
      <DialogContent className="management-theme max-w-md">
        <DialogHeader><DialogTitle>{dialog?.kind === 'refund' ? 'Refund payment' : 'Charge saved card'}</DialogTitle>
          <DialogDescription>{dialog?.kind === 'refund' ? `Refund to the card used for the ${nzd(dialog.payment.amount)} payment. Up to ${nzd(limit)} can be refunded.` : `Balance owing: ${nzd(balance)}. You can change the amount.`}</DialogDescription></DialogHeader>
        {dialog?.kind === 'charge' && <label className="grid gap-1 text-sm">Card<select className="h-9 border bg-background px-2" value={cardId} onChange={e => setCardId(e.target.value)}>{cards.map(card => <option key={card.id} value={card.id}>{card.label}</option>)}</select></label>}
        <label className="grid gap-1 text-sm">Amount (NZD)<Input inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} aria-invalid={!!amount && !valid} /></label>
        {dialog?.kind === 'refund' && <label className="grid gap-1 text-sm">Reason<Input value={reason} maxLength={500} onChange={e => setReason(e.target.value)} placeholder="e.g. Bond returned" /></label>}
        {amount && value > limit && <p className="text-sm text-destructive">The amount is more than {nzd(limit)}.</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter className="gap-2 sm:space-x-0"><Button type="button" variant="ghost" disabled={busy} onClick={() => setDialog(null)}>Cancel</Button>
          <Button type="button" disabled={busy || !valid} onClick={submit}>{busy && <Loader2 className="animate-spin" />}{dialog?.kind === 'refund' ? `Refund ${valid ? nzd(value) : ''}` : `Charge ${valid ? nzd(value) : ''}`}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
