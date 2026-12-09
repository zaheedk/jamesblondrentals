import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';

export default function AdminBookingCardReturn() {
  const [params] = useSearchParams();
  const attempt = params.get('attempt') || '';
  const result = params.get('result') || '';
  const started = useRef(false);
  const [state, setState] = useState<'checking' | 'active' | 'pending' | 'failed'>('checking');
  const [message, setMessage] = useState('Checking the card result with the payment provider…');

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!attempt) { setState('failed'); setMessage('This card-saving link is incomplete.'); return; }
    void (async () => {
      const { data, error } = await supabase.functions.invoke('booking-save-card', { body: { action: 'confirm', attemptId: attempt, ...(result ? { result } : {}) } });
      if (error) {
        const details = error instanceof FunctionsHttpError ? await error.context.text() : error.message;
        setState('failed'); setMessage(details || 'The card result could not be checked.'); return;
      }
      const status = data?.status === 'active' ? 'active' : data?.status === 'failed' ? 'failed' : 'pending';
      setState(status);
      setMessage(status === 'active' ? 'The card has been verified and saved to the booking. No payment was taken.' : status === 'failed' ? data?.error || 'The card was not saved.' : 'The provider has not finished yet. Close this window and use Check card status in the booking.');
    })();
  }, [attempt, result]);

  return <main className="management-theme min-h-screen bg-background p-6 text-foreground"><section className="mx-auto mt-16 max-w-md border bg-card p-8 text-center shadow-sm">
    {state === 'checking' ? <Loader2 className="mx-auto mb-4 h-9 w-9 animate-spin text-primary" /> : state === 'active' ? <CheckCircle2 className="mx-auto mb-4 h-9 w-9 text-primary" /> : <XCircle className="mx-auto mb-4 h-9 w-9 text-destructive" />}
    <h1 className="text-xl">{state === 'active' ? 'Card saved' : state === 'checking' ? 'Checking card' : state === 'pending' ? 'Still processing' : 'Card not saved'}</h1>
    <p className="mt-3 text-sm text-muted-foreground">{message}</p>
    <div className="mt-6 flex justify-center gap-3"><Button type="button" onClick={() => window.close()}>Close window</Button><Button asChild variant="outline"><Link to="/admin/management">Booking desk</Link></Button></div>
  </section></main>;
}
