import { refreshRcmRefunds } from '../_shared/interim-rcm-refund.ts';
import { activeMethods, check, reconcile, type Attempt, type PaymentDb } from '../_shared/interim-payment-service.ts';
import { airwallexRequest, getAirwallexEnv } from '../_shared/airwallex.ts';
import { matchingIntent, type PaymentIntent } from '../_shared/interim-payment-policy.ts';
import { windcavePxPayHostedUrl, windcavePxPayPurchaseRequest } from '../_shared/booking-card-policy.ts';
import { pxPayConfigured, pxPayCredentials, pxPayRequest } from '../_shared/windcave.ts';
import { settleWindcaveCheckout, syncWindcaveRcm } from '../_shared/windcave-checkout.ts';
import { sendBookingConfirmation } from '../_shared/customer-booking-confirmation.ts';
import { customerBookingNumber } from '../_shared/customer-booking-number.ts';
// Card payments use Windcave; Klarna stays on its existing Airwallex checkout.
async function methods() {let klarna:string[]=[];try{klarna=Deno.env.get("AIRWALLEX_WEBHOOK_SECRET")&&(await activeMethods()).includes("klarna")?["klarna"]:[];}catch(e){console.error("Klarna availability unavailable",e instanceof Error?e.message:"");}return [...(pxPayConfigured()?["card"]:[]),...klarna];}
function totalOf(r:any,includes:boolean|null){return Math.round((Number(r.quote.rental)+Number(r.quote.selected_insurance.total)+Number(r.quote.extras_total||0)+Number(r.quote.after_hours_total||0)+Number(r.quote.one_way_fee||0))*(includes===false?1.15:1)*100)/100;}
async function latestCard(db:PaymentDb,id:string){const op=await db.from("booking_payment_operations").select("*").eq("interim_id",id).eq("kind","checkout").order("created_at",{ascending:false}).limit(1).maybeSingle();check(op.error);return op.data;}
const newer=(card:any,attempt:any)=>card&&(!attempt||Date.parse(card.created_at)>Date.parse(attempt.created_at));
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function paymentAction(db:PaymentDb,body:Record<string,unknown>) {
  if(typeof body.request_id!=="string"||!uuid.test(body.request_id)||typeof body.reference!=="string"||!/^JB-[A-Z0-9]{12}$/.test(body.reference))throw new Error("Invalid booking access details.");
  const record=await db.from("interim_reservations").select("*").eq("request_id",body.request_id).eq("reference",body.reference).single();check(record.error);
  let r=record.data;
  if(body.action==="payment_info"&&r.status==="cancelled"){await refreshRcmRefunds(db,r.id);const current=await db.from("interim_reservations").select("*").eq("id",r.id).single();check(current.error);r=current.data;}
  const latest=await db.from("interim_payment_attempts").select("*").eq("reservation_id",r.id).order("created_at",{ascending:false}).limit(1).maybeSingle();check(latest.error);
  if(body.action==="payment_info") {
    const settings=await db.from("interim_settings").select("rates_include_gst,enabled").eq("id","main").single();check(settings.error);
    const includes=settings.data.rates_include_gst;const total=Math.round((Number(r.quote.rental)+Number(r.quote.selected_insurance.total)+Number(r.quote.extras_total||0)+Number(r.quote.after_hours_total||0)+Number(r.quote.one_way_fee||0))*(includes===false?1.15:1)*100)/100;
    const card=await latestCard(db,r.id);const available=await methods();
    const refund=await db.from("interim_rcm_refunds").select("status,amount").eq("reservation_id",r.id).order("created_at",{ascending:false}).limit(1).maybeSingle();check(refund.error);
    return {refund_status:refund.data?.status||null,refund_amount:refund.data?Number(refund.data.amount):0,reference:r.reference,booking_number:r.booking_number,status:r.status,payment_status:r.payment_status,amount_paid:Number(r.amount_paid),total,quote:r.quote,branch:r.branch,payment_ready:available.length>0&&includes!==null&&settings.data.enabled&&!["cancelled","completed"].includes(r.status),methods:available,attempt_status:newer(card,latest.data)?(card.status==="review"?"manual_review":card.status):latest.data?.status||null};
  }
  if(body.action==="payment_verify") {
    const card=await latestCard(db,r.id);
    if(newer(card,latest.data)){
      let op=card;if(op.status==="succeeded")await syncWindcaveRcm(db,op);if(typeof body.result==="string"&&body.result&&body.result.length<=4096&&!["succeeded","failed"].includes(op.status))op=await settleWindcaveCheckout(db,op.id,body.result);
      const fresh=await db.from("interim_reservations").select("status,payment_status,amount_paid,quote").eq("id",r.id).single();check(fresh.error);
      if(op.status==='succeeded')await sendBookingConfirmation(db,r.id);
      return {confirmed:op.status==="succeeded"&&fresh.data.status==="accepted"&&(!fresh.data.quote?.rcm_after_payment||Boolean(fresh.data.quote?.rcm_booking?.reservationref)),payment_status:fresh.data.payment_status,amount_paid:Number(fresh.data.amount_paid),provider_status:op.status==="succeeded"?"SUCCEEDED":op.status==="failed"?"FAILED":op.status==="review"?"REVIEW":"PENDING",intent_id:op.provider_reference||undefined};
    }
    if(!latest.data)return {confirmed:false,payment_status:r.payment_status,amount_paid:Number(r.amount_paid),provider_status:"NOT_STARTED"};
    return await reconcile(db,latest.data as Attempt);
  }
  if(body.action!=="payment_create")throw new Error("Unknown payment action.");
  if(!["deposit","full"].includes(String(body.payment_type))||!["card","klarna"].includes(String(body.payment_method)))throw new Error("Choose an available payment method and amount.");
  if(body.accepted_terms!==true)throw new Error("Accept the hire terms before payment.");
  if(!(await methods()).includes(String(body.payment_method)))throw new Error("That payment method is not available right now. Please choose another option or contact us.");
  const returnUrl=new URL(String(body.return_url||""));
  if(returnUrl.pathname!=="/temporary-booking"||!(["jamesblond.co.nz","www.jamesblond.co.nz","localhost"].includes(returnUrl.hostname)||returnUrl.hostname.endsWith(".lovable.app"))||(returnUrl.protocol!=="https:"&&returnUrl.hostname!=="localhost"))throw new Error("Invalid payment return address.");
  if(body.payment_method==="card")return await windcaveCheckout(db,r,latest.data,body.payment_type as "deposit"|"full",returnUrl);
  const claim=await db.rpc("interim_claim_payment",{_request_id:body.request_id,_reference:body.reference,_type:body.payment_type,_method:body.payment_method});check(claim.error);
  let attempt=claim.data.attempt as Attempt;
  if(attempt.status==="succeeded")return {already_paid:true,...await reconcile(db,attempt)};
  if(attempt.status==="manual_review"||(!claim.data.created&&!attempt.intent_id))throw new Error("An existing payment is being checked. Do not start another payment; please contact us if this continues.");
  if(!attempt.intent_id) {
    try {
      const intent=await airwallexRequest<PaymentIntent>("POST","/api/v1/pa/payment_intents/create",{request_id:`jb-pay-${attempt.id}`,merchant_order_id:attempt.merchant_order_id,amount:Number(attempt.amount),currency:"NZD",descriptor:"James Blond Rentals",return_url:returnUrl.toString(),metadata:{jb_reservation:r.reference,jb_attempt:attempt.id},customer:{email:r.customer_email},order:{products:[{name:r.quote.category,quantity:1,unit_price:Number(attempt.amount),currency:"NZD",type:"rental"}],type:"rental"}});
      if(!intent.id||!intent.client_secret||!matchingIntent({...attempt,intent_id:intent.id},intent))throw new Error("Airwallex returned a mismatched payment.");
      const saved=await db.from("interim_payment_attempts").update({intent_id:intent.id,client_secret:intent.client_secret,status:"ready",provider_status:intent.status||"CREATED"}).eq("id",attempt.id).eq("status","creating").select("*").single();check(saved.error);attempt=saved.data as Attempt;
    }catch(e){check((await db.from("interim_payment_attempts").update({status:"manual_review",error:e instanceof Error?e.message:"Payment creation needs review"}).eq("id",attempt.id)).error);throw e;}
  } else {
    const verified=await reconcile(db,attempt);
    if(verified.confirmed||verified.provider_status==="SUCCEEDED")return {already_paid:true,...verified};
    if(["CANCELLED","FAILED","EXPIRED"].includes(verified.provider_status||""))throw new Error("The previous payment ended. Select Pay again to start a new payment.");
    if(verified.provider_status!=="REQUIRES_PAYMENT_METHOD"&&verified.provider_status!=="CREATED")throw new Error("Payment is already in progress. Check its status before trying again.");
  }
  const success=new URL(returnUrl);success.searchParams.set("payment_return","1");
  const failure=new URL(success);failure.searchParams.set("payment_result","incomplete");
  const {checkoutBase}=getAirwallexEnv();
  return {checkout_url:`${checkoutBase}/#/standalone/checkout?${new URLSearchParams({intent_id:attempt.intent_id||"",client_secret:attempt.client_secret||"",currency:"NZD",country_code:"NZ",methods:attempt.payment_method,successUrl:success.toString(),failUrl:failure.toString(),cancelUrl:failure.toString()})}`,amount:Number(attempt.amount),total:Number(attempt.total)};
}
async function windcaveCheckout(db:PaymentDb,r:any,attempt:any,type:"deposit"|"full",returnUrl:URL){
  if(r.payment_status!=="unpaid"||Number(r.amount_paid)>0)return {already_paid:true,confirmed:r.status==="accepted",payment_status:r.payment_status,amount_paid:Number(r.amount_paid),provider_status:"SUCCEEDED"};
  if(attempt&&!["failed","cancelled"].includes(attempt.status))throw new Error("An existing payment is being checked. Do not start another payment; please contact us if this continues.");
  const settings=await db.from("interim_settings").select("rates_include_gst,enabled").eq("id","main").single();check(settings.error);
  if(settings.data.rates_include_gst===null||!settings.data.enabled||["cancelled","completed"].includes(r.status))throw new Error("Please contact our team to confirm the final price before payment.");
  const total=totalOf(r,settings.data.rates_include_gst),amount=type==="deposit"?Math.min(50,total):total;
  const previous=await latestCard(db,r.id);
  if(previous&&previous.status==="ready"&&Number(previous.amount)===amount&&Date.now()-Date.parse(previous.created_at)<20*60000){const saved=await db.from("booking_payment_operation_secrets").select("hosted_url").eq("operation_id",previous.id).maybeSingle();if(saved.data?.hosted_url)return {checkout_url:saved.data.hosted_url,amount,total};}
  if(previous&&["ready","creating"].includes(previous.status))check((await db.from("booking_payment_operations").update({status:"failed",failure_reason:"Replaced by a new checkout; Windcave sends any completed result to the original record"}).eq("id",previous.id).in("status",["ready","creating"])).error);
  const bookingNumber=customerBookingNumber(r.booking_number);if(!bookingNumber)throw new Error("A five-digit booking number is required for Windcave.");
  const claim=await db.rpc("booking_claim_payment_operation",{_request:crypto.randomUUID(),_reservation:null,_booking:null,_interim:r.id,_kind:"checkout",_parent:null,_card:null,_amount:amount,_reference:bookingNumber,_reason:type,_staff:null});check(claim.error);
  const op=claim.data.operation;
  try{
    const back=new URL(returnUrl);back.searchParams.set("payment_return","1");
    const callback=new URL(`${String(Deno.env.get("SUPABASE_URL")).replace(/\/$/,"")}/functions/v1/booking-payments`);callback.searchParams.set("payment",op.id);
    const hosted=windcavePxPayHostedUrl(await pxPayRequest(windcavePxPayPurchaseRequest({...pxPayCredentials(),merchantReference:op.merchant_reference,txnId:op.txn_id,amount,returnUrl:back.toString(),callbackUrl:callback.toString(),email:r.customer_email,phone:r.customer_phone})));
    if("error" in hosted)throw new Error(hosted.error);
    check((await db.from("booking_payment_operation_secrets").insert({operation_id:op.id,hosted_url:hosted.url})).error);
    check((await db.from("booking_payment_operations").update({status:"ready"}).eq("id",op.id).eq("status","creating")).error);
    return {checkout_url:hosted.url,amount,total};
  }catch(e){await db.from("booking_payment_operations").update({status:"failed",failure_reason:e instanceof Error?e.message.slice(0,300):"Checkout failed"}).eq("id",op.id).eq("status","creating");throw new Error("Card payment could not be opened. Please try again or contact us.");}
}
