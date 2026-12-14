import type { PaymentDb, RcmPayment } from './interim-payment-service.ts';
import { airwallexRequest } from './airwallex.ts';
import { pxPostCredentials, pxPostRequest } from './windcave.ts';
import { windcavePxPostRefund, windcavePxPostOutcome, windcavePxPostStatus } from './booking-card-policy.ts';
import { alertRcmStaff } from './rcm-booking.ts';

type Refund = {id:string;amount:number;currency:string;provider_reference?:string;status:string};
type Dependencies = {windcave:typeof pxPostRequest;airwallex:typeof airwallexRequest};
const defaults:Dependencies={windcave:pxPostRequest,airwallex:airwallexRequest};
const checked=(error:{message:string}|null)=>{if(error)throw new Error(error.message);};

/** Only called after verified payment and failed RCM creation. Persistent claim prevents repeat refunds. */
export async function refundFailedRcmBooking(db:PaymentDb,p:RcmPayment,reason:string,deps:Dependencies=defaults) {
  const provider=p.provider==='windcave'?'windcave':'airwallex';
  const claim=await db.rpc('interim_claim_rcm_refund',{_payment:p.id,_provider:provider,_reason:reason});
  if(claim.error){
    await alertRcmStaff(`refund-claim-${p.id}`,'RCM failure — cancellation/refund claim needs retry',[`Payment: ${p.id}`,`Reason: ${claim.error.message}`,'No refund has been confirmed. Retry reconciliation; never repeat the RCM booking write.']);
    throw new Error(claim.error.message);
  }
  if(!claim.data?.created)return;
  const f=claim.data.refund as Refund;
  try {
    if(provider==='windcave') {
      const txnId=f.id.replaceAll('-','').slice(0,16).toUpperCase();
      const xml=await deps.windcave(windcavePxPostRefund({...pxPostCredentials(),originalReference:String(p.intent_id),amount:Number(f.amount),txnId,merchantReference:`RCM refund ${p.id.slice(0,8)}`}));
      const outcome=windcavePxPostOutcome(xml,{txnId,amount:Number(f.amount),type:'Refund'});
      if(outcome.status!=='succeeded')throw new Error(outcome.reason);
      checked((await db.rpc('interim_finish_rcm_refund',{_refund:f.id,_reference:outcome.reference})).error);
    } else {
      const result=await deps.airwallex<{id:string;status:string;amount:number;currency:string;payment_intent_id:string}>('POST','/api/v1/pa/refunds/create',{request_id:`jb-rcm-refund-${f.id}`,payment_intent_id:p.intent_id,amount:Number(f.amount),reason:'requested_by_customer'});
      if(!result.id||result.payment_intent_id!==p.intent_id||Number(result.amount)!==Number(f.amount)||result.currency!=='NZD')throw new Error('Refund response did not match the verified payment; check the provider before retrying.');
      checked((await db.from('interim_rcm_refunds').update({provider_reference:result.id,status:['ACCEPTED','SETTLED'].includes(result.status)?'sending':'pending'}).eq('id',f.id)).error);
      if(['ACCEPTED','SETTLED'].includes(result.status))checked((await db.rpc('interim_finish_rcm_refund',{_refund:f.id,_reference:result.id})).error);
      else if(['FAILED','CANCELLED'].includes(result.status))throw new Error('The provider did not complete the refund.');
      else await alertRcmStaff(`refund-${f.id}`,'RCM booking cancelled — refund pending',[`Payment: ${p.id}`,`Refund: ${result.id}`,`Amount: NZ$${Number(f.amount).toFixed(2)}`]);
    }
  } catch(e) {
    const message=e instanceof Error?e.message:'Refund outcome unclear';
    checked((await db.from('interim_rcm_refunds').update({status:'review',error:message.slice(0,500)}).eq('id',f.id).neq('status','succeeded')).error);
    await alertRcmStaff(`refund-${f.id}`,'Cancelled booking — refund needs checking',[`Payment: ${p.id}`,`Amount: NZ$${Number(f.amount).toFixed(2)}`,`Reason: ${message}`,'Do not send another refund before checking the original transaction.']);
  }
}

/** Provider-signed successful refund event; match all saved financial fields before settling. */
export async function settleAirwallexRcmRefund(db:PaymentDb,object:Record<string,unknown>) {
  if(!['ACCEPTED','SETTLED'].includes(String(object.status))||typeof object.id!=='string')throw new Error('Successful refund required');
  const saved=await db.from('interim_rcm_refunds').select('*').eq('provider','airwallex').eq('provider_reference',object.id).maybeSingle();checked(saved.error);
  if(!saved.data)return false;
  const payment=await db.from('interim_payment_attempts').select('intent_id').eq('id',saved.data.payment_id).single();checked(payment.error);
  if(object.payment_intent_id!==payment.data.intent_id||Number(object.amount)!==Number(saved.data.amount)||object.currency!==saved.data.currency)throw new Error('Refund event does not match the saved payment');
  checked((await db.rpc('interim_finish_rcm_refund',{_refund:saved.data.id,_reference:object.id})).error);
  return true;
}
/** Read-only recovery of pending/unclear refunds; never repeats a provider write. */
export async function refreshRcmRefunds(db:PaymentDb,reservationId:string,deps:Dependencies=defaults) {
  const rows=await db.from('interim_rcm_refunds').select('*').eq('reservation_id',reservationId).in('status',['sending','pending','review']).limit(20);checked(rows.error);
  for(const f of rows.data||[])try {
    if(f.provider==='windcave'){
      const txnId=f.id.replaceAll('-','').slice(0,16).toUpperCase();
      const xml=await deps.windcave(windcavePxPostStatus({...pxPostCredentials(),txnId}));
      const outcome=windcavePxPostOutcome(xml,{txnId,amount:Number(f.amount),type:'Refund'});
      if(outcome.status==='succeeded')checked((await db.rpc('interim_finish_rcm_refund',{_refund:f.id,_reference:outcome.reference})).error);
    }else{
      const original=await db.from('interim_payment_attempts').select('intent_id').eq('id',f.payment_id).single();checked(original.error);
      let result:Record<string,unknown>|undefined;
      if(f.provider_reference)result=await deps.airwallex('GET',`/api/v1/pa/refunds/${encodeURIComponent(f.provider_reference)}`);
      else {
        const found=await deps.airwallex<{items:Record<string,unknown>[]}>('GET',`/api/v1/pa/refunds?payment_intent_id=${encodeURIComponent(original.data.intent_id)}&page_size=100`);
        result=found.items?.find(x=>x.request_id===`jb-rcm-refund-${f.id}`);
      }
      if(!result||result.payment_intent_id!==original.data.intent_id||Number(result.amount)!==Number(f.amount)||result.currency!==f.currency||typeof result.id!=='string')continue;
      checked((await db.from('interim_rcm_refunds').update({provider_reference:result.id}).eq('id',f.id)).error);
      if(['ACCEPTED','SETTLED'].includes(String(result.status)))checked((await db.rpc('interim_finish_rcm_refund',{_refund:f.id,_reference:result.id})).error);
    }
  }catch(e){console.error('RCM failure refund status read needs review',f.id,e instanceof Error?e.message:'Unknown error');}
}
