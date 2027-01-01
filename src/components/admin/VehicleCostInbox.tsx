import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { Loader2, Mail, Paperclip, RefreshCw } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';

type Message = { id: string; subject: string; sender: string; received: string };
type Attachment = { id: string; name: string; size: number; type: string };
export type InboxFile = { file: File; sourceKey: string };
async function inbox<T>(body: object): Promise<T> {
  const { data, error } = await supabase.functions.invoke('vehicle-cost-inbox', { body });
  if (error) {
    const details = error instanceof FunctionsHttpError ? await error.context.text() : error.message;
    let message = details;
    try { const parsed = JSON.parse(details); message = [parsed.error, parsed.details].filter(Boolean).join(': '); } catch { /* Plain-text error */ }
    throw new Error(message || 'The Outlook invoice inbox could not be read');
  }
  return data as T;
}

export default function VehicleCostInbox({ userId, open, onClose, onChoose }: { userId: string; open: boolean; onClose: () => void; onChoose: (file: InboxFile) => void }) {
  const [skip, setSkip] = useState(0);
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState<Message | null>(null);
  const [choosing, setChoosing] = useState('');
  const [problem, setProblem] = useState('');
  const query = useQuery({ queryKey: ['vehicle-cost-inbox', userId, 'accounts-paid', skip], enabled: open, queryFn: () => inbox<{ messages: Message[]; next: boolean }>({ action: 'list', skip }), staleTime: 0 });
  const attachments = useQuery({ queryKey: ['vehicle-cost-inbox-attachments', userId, 'accounts-paid', message?.id], enabled: open && !!message, queryFn: () => inbox<{ attachments: Attachment[] }>({ action: 'attachments', messageId: message!.id }) });
  const choose = async (attachment: Attachment) => {
    if (!message) return;
    setChoosing(attachment.id); setProblem('');
    try {
      const data = await inbox<{ name: string; type: string; content: string; sourceKey: string }>({ action: 'file', messageId: message.id, attachmentId: attachment.id });
      const bytes = Uint8Array.from(atob(data.content), c => c.charCodeAt(0));
      onChoose({ file: new File([bytes], data.name, { type: data.type }), sourceKey: data.sourceKey });
      onClose();
    } catch (e) { setProblem(e instanceof Error ? e.message : 'The attachment could not be opened.'); }
    finally { setChoosing(''); }
  };
  const messages = (query.data?.messages || []).filter(m => [m.subject, m.sender].join(' ').toLowerCase().includes(search.toLowerCase()));
  return <Dialog open={open} onOpenChange={next => { if (!next && !choosing) onClose(); }}>
    <DialogContent className="management-theme max-h-[92vh] max-w-3xl overflow-y-auto">
      <DialogHeader><DialogTitle>Outlook invoice inbox</DialogTitle><DialogDescription>Invoice emails from accounts@jamesblond.co.nz · Paid folder. Choose the attachment, then record its rego, date, total and work done. Nothing is added until you save the cost.</DialogDescription></DialogHeader>
      {message ? <>
        <Button variant="outline" className="w-fit" disabled={!!choosing} onClick={() => { setMessage(null); setProblem(''); }}>Back to emails</Button>
        <div><h3 className="font-semibold">{message.subject}</h3><p className="text-sm text-muted-foreground">From {message.sender}</p></div>
        {attachments.isLoading ? <Skeleton className="h-24 w-full" /> : attachments.error ? <p role="alert" className="text-sm text-destructive">{attachments.error.message}</p> : <div className="space-y-2">{attachments.data?.attachments.map(a => <div key={a.id} className="flex items-center justify-between gap-3 rounded border p-3"><div className="min-w-0"><p className="break-all text-sm font-medium"><Paperclip className="mr-1 inline h-4 w-4" />{a.name}</p><p className="text-xs text-muted-foreground">{(a.size / 1024).toFixed(0)} KB</p></div><Button variant="outline" disabled={!!choosing} onClick={() => void choose(a)}>{choosing === a.id && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Use attachment</Button></div>)}{!attachments.data?.attachments.length && <p className="py-6 text-sm text-muted-foreground">No supported invoice attachments. Choose another email or upload the invoice yourself.</p>}</div>}
        {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
      </> : <>
        <div className="flex items-end gap-3"><div className="flex-1 space-y-2"><Label htmlFor="inbox-search">Search this page of emails</Label><Input id="inbox-search" placeholder="Subject or sender" value={search} onChange={e => setSearch(e.target.value)} /></div><Button size="icon" variant="outline" aria-label="Refresh invoice inbox" disabled={query.isFetching} onClick={() => query.refetch()}><RefreshCw className="h-4 w-4" /></Button></div>
        {query.isLoading ? <Skeleton className="h-48 w-full" /> : query.error ? <p role="alert" className="text-sm text-destructive">{query.error.message}</p> : <div className="max-h-[55vh] space-y-2 overflow-y-auto">{messages.map(m => <button type="button" key={m.id} className="block w-full rounded border p-3 text-left transition-colors hover:bg-accent" onClick={() => { setMessage(m); setProblem(''); }}><p className="text-sm font-semibold"><Mail className="mr-2 inline h-4 w-4" />{m.subject}</p><p className="mt-1 text-xs text-muted-foreground">{m.sender} · {new Intl.DateTimeFormat('en-NZ', { dateStyle: 'medium', timeZone: 'Pacific/Auckland' }).format(new Date(m.received))}</p></button>)}{!messages.length && <p className="py-8 text-center text-sm text-muted-foreground">{search ? 'No emails on this page match your search.' : 'No emails with attachments in this inbox yet.'}</p>}</div>}
        <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground"><span>Paid folder emails with attachments · 25 per page</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={!skip || query.isFetching} onClick={() => { setSkip(Math.max(0, skip - 25)); setSearch(''); }}>Newer</Button><Button size="sm" variant="outline" disabled={!query.data?.next || query.isFetching} onClick={() => { setSkip(skip + 25); setSearch(''); }}>Older</Button></div></div>
      </>}
      <footer className="flex justify-end border-t pt-3"><Button variant="outline" disabled={!!choosing} onClick={onClose}>Close</Button></footer>
    </DialogContent>
  </Dialog>;
}
