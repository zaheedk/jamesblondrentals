import { useEffect, useRef, useState } from 'react';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import type { InvoiceReading } from '@/lib/vehicle-costs';
import type { InboxFile } from './VehicleCostInbox';
type Review = { id: string; file_name: string; reason: string; message_id: string; attachment_id: string; suggestion: InvoiceReading };
type Snapshot = { job: null | { status: string; message_offset: number; listed: boolean; calls: number; call_limit: number; pause_reason: string }; counts: Record<string, number>; review: Review[] };
async function request(action: string): Promise<Snapshot> {
 const {data,error}=await supabase.functions.invoke('vehicle-cost-import',{body:{action}});
 if(error) { let details=error.message; if(error instanceof FunctionsHttpError) { try { details=JSON.parse(await error.context.text()).error||details; } catch { /* retain failure */ } } throw new Error(details); }
 return data;
}
export default function VehicleCostImport({userId,onReview}:{userId:string;onReview:(file:InboxFile,reading:InvoiceReading)=>void}) {
 const client=useQueryClient(); const [running,setRunning]=useState(false); const [error,setError]=useState(''); const [page,setPage]=useState(0);
 const stopped=useRef(true); const mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;stopped.current=true;};},[]);
 const key=['vehicle-invoice-import',userId];
 const query=useQuery({queryKey:key,queryFn:()=>request('status')}); const s=query.data;
 const refreshCosts=()=>client.invalidateQueries({queryKey:['booking-vehicle-costs',userId]});
 async function run() {
  stopped.current=false; setRunning(true); setError('');
  try {
   let current=await request('start'); client.setQueryData(key,current);
   // Sequential, bounded server steps. Opening the screen never starts paid work.
   while(!stopped.current && current.job && ['ready','running'].includes(current.job.status)) {
    current=await request('step'); client.setQueryData(key,current); await refreshCosts();
   }
  } catch(e) { if(mounted.current) setError(e instanceof Error?e.message:'Import paused'); }
  finally { stopped.current=true; if(mounted.current) {setRunning(false); await query.refetch();} await refreshCosts(); }
 }
 async function pause() {stopped.current=true;try{client.setQueryData(key,await request('pause'));}catch(e){setError(e instanceof Error?e.message:'Could not pause');}}
 async function review(item:Review) {
  setError('');
  try {
   const {data,error}=await supabase.functions.invoke('vehicle-cost-inbox',{body:{action:'file',messageId:item.message_id,attachmentId:item.attachment_id}});
   if(error) throw error;
   const bytes=Uint8Array.from(atob(data.content),c=>c.charCodeAt(0));
   onReview({file:new File([bytes],data.name,{type:data.type}),sourceKey:data.sourceKey},item.suggestion);
  }catch(e){setError(e instanceof Error?e.message:'Could not open this invoice');}
 }
 return <div className="mb-4 rounded-lg border bg-card p-4" aria-label="Invoice backlog import">
  <h3 className="font-semibold">Paid-folder import · November 2023–December 2026</h3>
  <p className="mt-1 text-sm text-muted-foreground">Reads attachments from accounts@jamesblond.co.nz. One clear rego matching the register is recorded automatically; missing regos, several vehicles or uncertain details stay below for review. Duplicates and non-invoices are excluded.</p>
  <p className="mt-1 text-sm text-muted-foreground">Uses AI credits (up to 5,000 reads). Keep this screen open while running. Pause stops after the current read; progress is saved. Dates select when emails arrived; cost totals use the printed invoice date.</p>
  {query.isLoading && <p role="status">Loading import progress…</p>}
  {query.error && <p role="alert" className="text-destructive">{query.error.message}</p>}
  {s?.job && <p role="status" className="my-3 text-sm">{s.job.status==='completed'?'Import finished':running?'Import running':s.job.status==='paused'?'Import paused':'Ready to continue'} · {s.job.message_offset} emails checked · {s.counts.imported||0} costs recorded · {s.counts.review||0} need review · {s.counts.duplicate||0} duplicates · {s.counts.not_invoice||0} non-invoices · {s.job.calls} AI reads</p>}
  {s?.job?.pause_reason && <p className="my-2 text-sm">{s.job.pause_reason}</p>}
  {error && <p role="alert" className="my-2 text-sm text-destructive">{error}</p>}
  <div className="mt-3 flex gap-2">{running?<Button variant="outline" onClick={()=>void pause()}>Pause import</Button>:<Button disabled={query.isLoading || !!query.error || s?.job?.status==='completed'} onClick={()=>void run()}>{s?.job?'Continue invoice import':'Import Nov 2023–Dec 2026'}</Button>}<Button variant="outline" disabled={running} onClick={()=>void query.refetch()}>Refresh progress</Button></div>
  {!!s?.review.length && <div className="mt-4"><h4 className="font-medium">Invoices / attachments needing review ({s.review.length})</h4><ul className="divide-y">{s.review.slice(page*20,page*20+20).map(item=><li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"><div><span className="font-medium">{item.file_name}</span><p className="text-muted-foreground">{item.suggestion.regos.join(', ') || 'No rego'} · {item.reason}</p></div><Button size="sm" variant="outline" disabled={running} onClick={()=>void review(item)}>Review {item.file_name}</Button></li>)}</ul><div className="mt-2 flex gap-2"><Button size="sm" variant="outline" disabled={!page} onClick={()=>setPage(p=>p-1)}>Previous reviews</Button><Button size="sm" variant="outline" disabled={(page+1)*20>=s.review.length} onClick={()=>setPage(p=>p+1)}>Next reviews</Button></div></div>}
 </div>;
}
