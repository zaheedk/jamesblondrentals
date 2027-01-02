import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { GatewayError } from 'npm:@lovable.dev/ai-gateway@0.4.1';
import { extractInvoice } from '../_shared/vehicle-invoices/reader.ts';
import { fileExtension, readableTypes, readableLimit } from '../_shared/vehicle-invoices/reading.ts';
import { paidMessagesPath, paidAttachmentsPath } from '../_shared/vehicle-invoices/folder.ts';
import { classifyInvoice, receivedFilter, scope } from './policy.ts';
const Body = z.object({ action: z.enum(['status','start','step','pause']) });
const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const hash = async (value: Uint8Array) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(value).buffer))].map(n => n.toString(16).padStart(2,'0')).join('');
const checked = (result: any) => { if (result.error) throw new Error(result.error.message); return result.data; };
Deno.serve(async req => {
 if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
 if (req.method !== 'POST') return json({error:'Use POST'},405);
 const auth = req.headers.get('Authorization');
 if (!auth?.startsWith('Bearer ')) return json({error:'Sign in to the booking system'},401);
 const client = createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:auth}}});
 let job: any, lease: string | undefined;
 try {
  const identity = await client.auth.getUser();
  if (identity.error || !identity.data.user) return json({error:'Sign in to the booking system'},401);
  const user = identity.data.user;
  if (checked(await client.rpc('booking_staff_company_admin',{_user:user.id})) !== true) return json({error:'Only company administrators can import invoices'},403);
  const body = Body.safeParse(await req.json().catch(()=>null));
  if (!body.success) return json({error:'Invalid request'},400);
  const action = body.data.action;
  job = checked(await client.from('booking_vehicle_invoice_imports').select('*').eq('scope',scope).maybeSingle());
  const snapshot = async () => {
   const current = checked(await client.from('booking_vehicle_invoice_imports').select('*').eq('scope',scope).maybeSingle());
   const counts: Record<string,number> = {}; const review: any[] = [];
   if(current) for(let offset=0;;offset+=1000) {
    const rows = checked(await client.from('booking_vehicle_invoice_items').select('id,status,file_name,subject,reason,reading,cost_id,message_id,attachment_id').eq('import_id',current.id).order('created_at').order('id').range(offset,offset+999));
    for(const row of rows) { counts[row.status]=(counts[row.status]||0)+1; if(row.status==='review') review.push(row); }
    if(rows.length<1000) break;
   }
   return {job:current,counts,review:review.map(row => ({...row,suggestion:classifyInvoice(row.reading,new Intl.DateTimeFormat('en-CA',{timeZone:'Pacific/Auckland'}).format(new Date())).reading}))};
  };
  if(action==='status') return json(await snapshot());
  if(action==='pause') {
   if(job) checked(await client.from('booking_vehicle_invoice_imports').update({status:'paused',pause_reason:'Paused by administrator'}).eq('id',job.id));
   return json(await snapshot());
  }
  if(action==='start') {
   if(!job) { checked(await client.from('booking_vehicle_invoice_imports').upsert({scope,created_by:user.id},{onConflict:'scope',ignoreDuplicates:true})); job=checked(await client.from('booking_vehicle_invoice_imports').select('*').eq('scope',scope).single()); }
   if(job.status==='completed') return json(await snapshot());
   if(job.lease_until && new Date(job.lease_until)>new Date()) return json({error:'Another import request is still running. Check progress before resuming.'},409);
   checked(await client.from('booking_vehicle_invoice_imports').update({status:'ready',pause_reason:''}).eq('id',job.id));
   return json(await snapshot());
  }
  if(!job || !['ready','running'].includes(job.status)) return json(await snapshot());
  lease=crypto.randomUUID();
  if(!checked(await client.rpc('booking_invoice_import_claim',{_id:job.id,_lease:lease}))) return json({error:'Another import request is running. Check progress before resuming.'},409);
  const updateJob = async (change: object) => checked(await client.from('booking_vehicle_invoice_imports').update(change).eq('id',job.id).eq('lease',lease!).in('status',['ready','running']));
  const outlookKey=Deno.env.get('MICROSOFT_OUTLOOK_API_KEY_1'), gatewayKey=Deno.env.get('LOVABLE_API_KEY');
  if(!outlookKey || !gatewayKey) throw new Error('The accounts Outlook connection is unavailable.');
  const graph = async (path: string) => {
   const response=await fetch('https://connector-gateway.lovable.dev/microsoft_outlook'+path,{headers:{Authorization:`Bearer ${gatewayKey}`,'X-Connection-Api-Key':outlookKey,Prefer:'IdType="ImmutableId"'},signal:AbortSignal.timeout(30000)});
   if(!response.ok) { const details=await response.text(); console.error('Outlook import',response.status,details); throw new Error(`Outlook could not read invoices (${response.status}). Import paused.`); }
   return await response.json();
  };
  if(!job.listed) {
   const query=new URLSearchParams({'$filter':receivedFilter,'$top':'50','$skip':String(job.message_offset),'$orderby':'receivedDateTime asc','$select':'id,subject,receivedDateTime,isDraft','$expand':'attachments($select=id,name,size,isInline)'});
   const page=await graph(paidMessagesPath()+'?'+query);
   const items=[];
   for(const message of page.value||[]) {
    if(message.isDraft) continue;
    // Expanded collections can be truncated: never silently skip the rest of an email's attachments.
    if(message['attachments@odata.nextLink']) throw new Error('An email has too many attachments for a safe bulk read. Import paused for manual review.');
    for(const a of message.attachments||[]) {
     if(a.isInline) continue;
     items.push({import_id:job.id,message_id:message.id,attachment_id:a.id,file_name:String(a.name||'attachment').slice(0,255),received_at:message.receivedDateTime,subject:String(message.subject||'').slice(0,500),source_key:'outlook:'+await hash(new TextEncoder().encode(message.id+':'+a.id))});
    }
   }
   if(items.length) checked(await client.from('booking_vehicle_invoice_items').upsert(items,{onConflict:'source_key',ignoreDuplicates:true}));
   await updateJob({message_offset:job.message_offset+(page.value||[]).length,listed:!page['@odata.nextLink'],status:'running'});
  } else {
   // A lost response never automatically replays a paid read. Existing result/cost is recovered without another AI call.
   const item=checked(await client.from('booking_vehicle_invoice_items').select('*').eq('import_id',job.id).in('status',['queued','processing','read']).order('created_at').order('id').limit(1).maybeSingle());
   if(!item) { await updateJob({status:'completed'}); }
   else {
    const mark=async(change:object)=>checked(await client.from('booking_vehicle_invoice_items').update(change).eq('id',item.id));
    const old=checked(await client.from('booking_vehicle_costs').select('id').eq('source_key',item.source_key).maybeSingle());
    if(old) await mark({status:'duplicate',cost_id:old.id,reason:'Already recorded'});
    else if(item.attempts>0 && !item.reading) await mark({status:'review',reason:'Earlier read did not save a result; inspect manually. No automatic retry.'});
    else {
     const a=await graph(paidAttachmentsPath(item.message_id,item.attachment_id));
     const mime=readableTypes[fileExtension(item.file_name)];
     if(!mime || !a.contentBytes || a.size>readableLimit || a.size<=0 || a.contentBytes.length>Math.ceil(readableLimit/3)*4+4) await mark({status:'review',reason:'Unsupported or oversized attachment; open from Outlook manually'});
     else {
      const bytes=Uint8Array.from(atob(a.contentBytes),c=>c.charCodeAt(0)); const contentHash=await hash(bytes);
      const duplicate=checked(await client.from('booking_vehicle_invoice_items').select('id,cost_id').eq('content_hash',contentHash).neq('id',item.id).in('status',['imported','duplicate','review','not_invoice']).limit(1).maybeSingle());
      if(duplicate) await mark({status:'duplicate',content_hash:contentHash,cost_id:duplicate.cost_id,reason:'Identical attachment already processed'});
      else {
       let raw=item.reading;
       if(!raw) {
        if(!checked(await client.rpc('booking_invoice_import_attempt',{_id:job.id,_item:item.id,_lease:lease}))) throw new Error('The 5,000 paid-read limit was reached. Import paused.');
        raw=await extractInvoice(mime,a.contentBytes);
        await mark({status:'read',reading:raw,content_hash:contentHash});
       }
       const result=classifyInvoice(raw,new Intl.DateTimeFormat('en-CA',{timeZone:'Pacific/Auckland'}).format(new Date()));
       if(result.status!=='assignable') await mark({status:result.status,reason:result.reason});
       else {
        const r=result.reading;
        const register=checked(await client.from('vehicles').select('id,rego').ilike('rego',r.rego).limit(2));
        if(register.length!==1) await mark({status:'review',reason:'Rego not matched uniquely to the vehicle register'});
        else {
         let duplicateInvoice=null;
         if(r.invoice_number) duplicateInvoice=checked(await client.from('booking_vehicle_costs').select('id').eq('rego',r.rego).eq('invoice_date',r.invoice_date).eq('amount',Number(r.amount)).eq('invoice_number',r.invoice_number).ilike('supplier',r.supplier.replace(/[%_]/g,'')).limit(1).maybeSingle());
         if(duplicateInvoice) await mark({status:'duplicate',cost_id:duplicateInvoice.id,reason:'Same supplier invoice already recorded'});
         else {
          const path=`${user.id}/bulk-${item.id}.${fileExtension(item.file_name)}`;
          const existingFiles=checked(await client.storage.from('vehicle-invoices').list(user.id,{search:`bulk-${item.id}.`,limit:100}));
          if(!existingFiles.some((f:any)=>f.name===path.split('/')[1])) checked(await client.storage.from('vehicle-invoices').upload(path,bytes,{contentType:mime}));
          const cost=checked(await client.from('booking_vehicle_costs').insert({rego:r.rego,invoice_date:r.invoice_date,amount:Number(r.amount),supplier:r.supplier,summary:r.summary,invoice_number:r.invoice_number,source_key:item.source_key,file_path:path,file_name:item.file_name,created_by:user.id}).select('id').single());
          if(!cost) throw new Error('The invoice was not saved. Check the cost list before resuming.');
          await mark({status:'imported',cost_id:cost.id,reason:''});
         }
        }
       }
      }
     }
    }
   }
  }
  return json(await snapshot());
 } catch(e) {
  const message=e instanceof GatewayError ? `Invoice reading paused (${e.code}). Check AI credits or access before resuming. Earlier reads are not retried.` : e instanceof Error?e.message:'Import paused';
  console.error('Vehicle invoice import',message);
  if(job && lease) await client.from('booking_vehicle_invoice_imports').update({status:'paused',pause_reason:message}).eq('id',job.id).eq('lease',lease);
  return json({error:message},502);
 } finally {
  if(job && lease) await client.from('booking_vehicle_invoice_imports').update({lease:null,lease_until:null}).eq('id',job.id).eq('lease',lease);
 }
});
