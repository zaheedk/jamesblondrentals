import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Loader2, Lock, XCircle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';

type Info = { reservationNo: string; firstName: string };
type Result = { status: string; error?: string; card?: { brand: string | null; last4: string | null } };

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('booking-save-card', { body });
  if (data?.error) throw new Error(String(data.error));
  if (error) {
    const text = 'context' in error ? await (error as { context: Response }).context.json().catch(() => null) : null;
    throw new Error(text?.error || 'The secure card service could not be reached. Please try again.');
  }
  return data as T;
}

/** Public page a customer reaches from the "Credit Card Link" email. The card is saved by Windcave against their customer record. */
export default function CardVault() {
  const [params] = useSearchParams();
  const token = params.get('t') || '';
  const attempt = params.get('attempt') || '';
  const result = params.get('result') || '';
  const [consent, setConsent] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState('');
  const info = useQuery({ queryKey: ['card-vault-info', token], enabled: !!token && !attempt, retry: false, queryFn: () => call<Info>({ action: 'customer-info', token }) });
  const outcome = useQuery({ queryKey: ['card-vault-result', attempt], enabled: !!token && !!attempt, retry: false, queryFn: () => call<Result>({ action: 'customer-confirm', token, attemptId: attempt, ...(result ? { result } : {}) }) });

  const start = async () => {
    setStarting(true); setStartError('');
    try {
      const r = await call<{ checkoutUrl: string }>({ action: 'customer-start', token, consent: true, returnOrigin: window.location.origin });
      window.location.assign(r.checkoutUrl);
    } catch (e) { setStartError(e instanceof Error ? e.message : 'Please try again.'); setStarting(false); }
  };

  let body: JSX.Element;
  if (!token) body = <p className="text-destructive">This card link is incomplete. Please use the link from your email.</p>;
  else if (attempt) {
    if (outcome.isLoading) body = <p className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Checking your card with Windcave…</p>;
    else if (outcome.data?.status === 'active') body = <div className="space-y-2"><p className="flex items-center gap-2 font-semibold text-green-700"><CheckCircle2 className="h-5 w-5" /> Thank you, your card has been saved.</p><p>{outcome.data.card?.brand} ending {outcome.data.card?.last4}. It has not been charged. You can close this page.</p></div>;
    else if (outcome.data?.status === 'pending') body = <p>Windcave is still confirming your card. Please refresh this page in a minute.</p>;
    else body = <p className="flex items-center gap-2 text-destructive"><XCircle className="h-5 w-5" /> {outcome.data?.error || (outcome.error as Error)?.message || 'Your card could not be saved.'}</p>;
  } else if (info.isLoading) body = <p className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>;
  else if (info.error) body = <p className="text-destructive">{(info.error as Error).message}</p>;
  else body = <div className="space-y-4">
    <p>Booking # {info.data?.reservationNo}</p>
    <p>Dear {info.data?.firstName}, please enter your credit card details into our secure Windcave vault. Your card is saved for this and future rentals with James Blond and is not charged now.</p>
    <label className="flex items-start gap-2 text-sm"><Checkbox checked={consent} onCheckedChange={v => setConsent(v === true)} className="mt-0.5" /> I authorise James Blond to securely store this card and charge it for amounts owing on my rentals, as set out in the rental agreement.</label>
    {startError && <p className="text-sm text-destructive">{startError}</p>}
    <Button onClick={start} disabled={!consent || starting}>{starting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Lock className="mr-2 h-4 w-4" />}Enter card details</Button>
  </div>;

  return <main className="min-h-screen bg-muted/40 px-4 py-16"><section className="mx-auto max-w-lg rounded-lg border bg-background p-8 shadow-sm"><h1 className="mb-6 text-2xl font-bold">Secure card authorisation</h1>{body}</section></main>;
}
