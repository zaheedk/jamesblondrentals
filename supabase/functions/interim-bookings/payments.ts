import { activeMethods, check, reconcile, type Attempt, type PaymentDb } from '../_shared/interim-payment-service.ts';
import { airwallexRequest, getAirwallexEnv } from '../_shared/airwallex.ts';
import { matchingIntent, type PaymentIntent } from '../_shared/interim-payment-policy.ts';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function paymentAction(db:PaymentDb,body:Record<string,unknown>) {
  if(typeof body.request_id!=="string"||!uuid.test(body.request_id)||typeof body.reference!=="string"||!/^JB-[A-Z0-9]{12}$/.test(body.reference))throw new Error("Invalid booking access details.");
  const record=await db.from("interim_reservations").select("*").eq("request_id",body.request_id).eq("reference",body.reference).single();check(record.error);
  const r=record.data;
  const latest=await db.from("interim_payment_attempts").select("*").eq("reservation_id",r.id).order("created_at",{ascending:false}).limit(1).maybeSingle();check(latest.error);
  if(body.action==="payment_info") {
    const settings=await db.from("interim_settings").select("rates_include_gst,enabled").eq("id","main").single();check(settings.error);
    const includes=settings.data.rates_include_gst;const total=Math.round((Number(r.quote.rental)+Number(r.quote.selected_insurance.total))*(includes===false?1.15:1)*100)/100;
    return {reference:r.reference,status:r.status,payment_status:r.payment_status,amount_paid:Number(r.amount_paid),total,quote:r.quote,branch:r.branch,payment_ready:Boolean(Deno.env.get("AIRWALLEX_WEBHOOK_SECRET"))&&includes!==null&&settings.data.enabled&&!["cancelled","completed"].includes(r.status),methods:await activeMethods(),attempt_status:latest.data?.status||null};
  }
  if(body.action==="payment_verify") {
    if(!latest.data)return {confirmed:false,payment_status:r.payment_status,amount_paid:Number(r.amount_paid),provider_status:"NOT_STARTED"};
    return await reconcile(db,latest.data as Attempt);
  }
  if(body.action!=="payment_create")throw new Error("Unknown payment action.");
  if(!Deno.env.get("AIRWALLEX_WEBHOOK_SECRET"))throw new Error("Please contact our team to arrange payment.");
  if(!["deposit","full"].includes(String(body.payment_type))||!["card","klarna"].includes(String(body.payment_method)))throw new Error("Choose an available payment method and amount.");
  if(body.accepted_terms!==true)throw new Error("Accept the hire terms before payment.");
  if(!(await activeMethods()).includes(String(body.payment_method)))throw new Error("That payment method is not enabled on our Airwallex account. Please choose an available option.");
  const returnUrl=new URL(String(body.return_url||""));
  if(returnUrl.pathname!=="/temporary-booking"||!(["jamesblond.co.nz","www.jamesblond.co.nz","localhost"].includes(returnUrl.hostname)||returnUrl.hostname.endsWith(".lovable.app"))||(returnUrl.protocol!=="https:"&&returnUrl.hostname!=="localhost"))throw new Error("Invalid payment return address.");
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