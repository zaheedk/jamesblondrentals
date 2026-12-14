import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { verifyWebhook } from '../_shared/interim-payment-policy.ts';
import { settleAirwallexRcmRefund } from '../_shared/interim-rcm-refund.ts';
import { check, reconcile, type Attempt } from '../_shared/interim-payment-service.ts';
const respond=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...corsHeaders,"Content-Type":"application/json"}});
Deno.serve(async req=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:corsHeaders});
  if(req.method!=="POST")return respond({error:"Method not allowed"},405);
  const secret=Deno.env.get("AIRWALLEX_WEBHOOK_SECRET");if(!secret)return respond({error:"Webhook signing secret is not configured"},503);
  try {
    const raw=await req.text();if(raw.length>1000000)return respond({error:"Event too large"},413);
    if(!await verifyWebhook(raw,req.headers.get("x-timestamp"),req.headers.get("x-signature"),secret))return respond({error:"Invalid webhook signature"},401);
    const event=JSON.parse(raw);
    if(typeof event.id!=="string"||event.id.length>128||typeof event.name!=="string"||typeof event.data?.object?.id!=="string")return respond({error:"Invalid payment event"},400);
    if(!["payment_intent.succeeded","payment_intent.cancelled","payment_intent.requires_capture","refund.accepted","refund.settled"].includes(event.name))return respond({ignored:true});
    const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(!url||!key)throw new Error("Payment store unavailable");
    const db=createClient(url,key,{auth:{persistSession:false}});
    if(["refund.accepted","refund.settled"].includes(event.name)){if(!await settleAirwallexRcmRefund(db,event.data.object))return respond({error:"Refund record not ready; retry"},503);return respond({received:true});}
    const seen=await db.from("interim_payment_events").select("id").eq("id",event.id).maybeSingle();check(seen.error);if(seen.data)return respond({duplicate:true});
    const saved=await db.from("interim_payment_attempts").select("*").eq("intent_id",event.data.object.id).maybeSingle();check(saved.error);if(!saved.data)return respond({ignored:true});
    await reconcile(db,saved.data as Attempt);
    const fresh=await db.from("interim_payment_attempts").select("notification_status,status").eq("id",saved.data.id).single();check(fresh.error);
    if(fresh.data.status==="succeeded"&&!["sent","manual_review"].includes(fresh.data.notification_status))return respond({error:"Payment saved; staff notification will be retried"},503);
    check((await db.from("interim_payment_events").upsert({id:event.id,intent_id:event.data.object.id},{onConflict:"id",ignoreDuplicates:true})).error);
    return respond({received:true});
  }catch(e){console.error("Airwallex JB webhook failed",e instanceof Error?e.message:"Unknown error");return respond({error:"Payment event requires retry"},503);}
});