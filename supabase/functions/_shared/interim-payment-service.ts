import { createClient } from 'npm:@supabase/supabase-js@2';
import { airwallexRequest } from './airwallex.ts';
import { enabledCheckoutMethods, matchingIntent, type PaymentIntent } from './interim-payment-policy.ts';
import { sendBookingConfirmation } from './customer-booking-confirmation.ts';
import { refundFailedRcmBooking } from './interim-rcm-refund.ts';
import { alertRcmStaff, createRcmBooking, jbDailyRate, rcmAfterPaymentAction, recordRcmPayment, websiteRcmRemark } from './rcm-booking.ts';
export type PaymentDb=ReturnType<typeof createClient>;
export interface Attempt {id:string;reservation_id:string;payment_type:"deposit"|"full";payment_method:"card"|"klarna";amount:number;total:number;currency:string;status:string;intent_id:string|null;client_secret:string|null;merchant_order_id:string;notification_status:string;notification_id:string|null;notification_first_at:string|null;notification_attempted_at:string|null;error:string|null}
export function check(error:{message:string}|null) {if(error)throw new Error(error.message);}
let methodCache:{expires:number;methods:string[]}|undefined;
export async function activeMethods() {
  if(methodCache&&methodCache.expires>Date.now())return methodCache.methods;
  const methods=await airwallexRequest<{items:{name:string;active:boolean;transaction_currencies:string[];transaction_mode:string}[]}>("GET","/api/v1/pa/config/payment_method_types?page_size=1000&transaction_mode=oneoff&transaction_currency=NZD");
  console.info("Airwallex method availability", JSON.stringify(methods.items.map(m=>({name:m.name,active:m.active,currencies:m.transaction_currencies,mode:m.transaction_mode}))));
  const enabled=enabledCheckoutMethods(methods.items);
  methodCache={expires:Date.now()+300000,methods:enabled};return enabled;
}
/** Routine payment-received staff emails and retries are disabled by owner request.
 * Customer confirmations and RCM/refund exception alerts use separate senders.
 * Keep this no-op for both providers without querying records or claiming email sends.
 */
export async function notifyPaidStaff(_db:PaymentDb,_attempt:Pick<Attempt,"status">):Promise<"disabled"> {
  return "disabled";
}
export async function reconcile(db:PaymentDb,attempt:Attempt) {
  if(!attempt.intent_id)throw new Error("Payment creation needs staff review; no second charge will be started.");
  let intent=await airwallexRequest<PaymentIntent>("GET",`/api/v1/pa/payment_intents/${attempt.intent_id}`);
  if(!matchingIntent(attempt,intent))throw new Error("Payment does not match the saved reservation.");
  if(intent.status==="REQUIRES_CAPTURE") {
    const held=await db.from("interim_reservations").select("status,starts_at,occupancy_id,vehicle_id").eq("id",attempt.reservation_id).single();check(held.error);
    const occupancy=await db.from("interim_occupancies").select("active").eq("id",held.data.occupancy_id).single();check(occupancy.error);
    // A vehicle block in our records no longer stops a payment: RCM confirmed the booking's availability.
    if(["cancelled","completed"].includes(held.data.status)||Date.parse(held.data.starts_at)<=Date.now()||!occupancy.data.active)throw new Error("Payment authorised but allocation changed; staff review required before capture.");
    try {await airwallexRequest("POST",`/api/v1/pa/payment_intents/${attempt.intent_id}/capture`,{request_id:`jb-capture-${attempt.id}`,amount:Number(attempt.amount)});}catch(e){console.error("JB capture requires verification",attempt.id,e instanceof Error?e.message:"Unknown error");}
    intent=await airwallexRequest<PaymentIntent>("GET",`/api/v1/pa/payment_intents/${attempt.intent_id}`);
    if(!matchingIntent(attempt,intent))throw new Error("Captured payment does not match the saved reservation.");
  }
  const result=await db.rpc("interim_apply_payment",{_attempt:attempt.id,_intent:intent.id,_order:intent.merchant_order_id,_amount:intent.amount,_currency:intent.currency,_status:intent.status||"UNKNOWN"});check(result.error);
  const fresh=await db.from("interim_payment_attempts").select("*").eq("id",attempt.id).single();check(fresh.error);
  if(fresh.data.status==='succeeded')await syncRcmPayment(db,fresh.data as Attempt);
  await notifyPaidStaff(db,fresh.data as Attempt);
  if(fresh.data.status==='succeeded')await sendBookingConfirmation(db,attempt.reservation_id);
  const current=await db.from("interim_reservations").select("status,payment_status,amount_paid,quote").eq("id",attempt.reservation_id).single();check(current.error);
  return {...result.data,confirmed:current.data.status==="accepted"&&(!current.data.quote?.rcm_after_payment||Boolean(current.data.quote?.rcm_booking?.reservationref)),payment_status:current.data.payment_status,amount_paid:Number(current.data.amount_paid),provider_status:intent.status,total:Number(attempt.total),amount:Number(attempt.amount),payment_type:attempt.payment_type,intent_id:intent.id};
}
/** After my verified payment, create/reuse the RCM booking and record the funds once. */
export type RcmPayment = Pick<Attempt,"id"|"reservation_id"|"payment_type"|"payment_method"|"amount"|"intent_id"|"status"> & {rcm_payment_status?:string; provider?:"windcave"|"airwallex"};
export async function syncRcmPayment(db:PaymentDb,attempt:RcmPayment,send:typeof fetch=fetch) {
  if(attempt.status!=="succeeded")return;
  const table=attempt.provider==="windcave"?"booking_payment_operations":"interim_payment_attempts";
  if(attempt.rcm_payment_status&&attempt.rcm_payment_status!=="pending"){
    if(attempt.rcm_payment_status==="failed"){
      const saved=await db.from("interim_reservations").select("quote").eq("id",attempt.reservation_id).single();check(saved.error);
      if(saved.data.quote?.rcm_after_payment===true&&saved.data.quote?.rcm_booking_failure&&!saved.data.quote?.rcm_booking?.reservationref)
        await refundFailedRcmBooking(db,attempt,String(saved.data.quote.rcm_booking_failure.reason||"RCM booking failed"));
    }
    return;
  }
  const r=await db.from("interim_reservations").select("reference,customer_name,customer_email,customer_phone,driver_age,quote").eq("id",attempt.reservation_id).single();check(r.error);
  const quote=r.data.quote||{};
  let rcmBooking=quote.rcm_booking;
  // Only one callback/return may write this payment or create its RCM booking.
  const claim=await db.from(table).update({rcm_payment_status:"sending"}).eq("id",attempt.id).eq("rcm_payment_status","pending").select("id");check(claim.error);if(!claim.data?.length)return;
  try {
    const action=rcmAfterPaymentAction(quote);
    if(action==="not_applicable"){
      check((await db.from(table).update({rcm_payment_status:"not_applicable"}).eq("id",attempt.id)).error);
      return;
    }
    if(action==="manual")throw new Error(`Previous RCM booking attempt needs staff review: ${quote.rcm_booking_failure?.reason||"unclear outcome"}`);
    if(action==="create"){
      // Different verified payment attempts must not create two RCM bookings for one reservation.
      const bookingClaim=await db.from("interim_reservations").update({quote:{...quote,rcm_booking_claim:attempt.id}}).eq("id",attempt.reservation_id).is("quote->rcm_booking",null).is("quote->rcm_booking_failure",null).is("quote->rcm_booking_claim",null).select("id");check(bookingClaim.error);
      if(!bookingClaim.data?.length){
        // No external write was made by this attempt; it can safely reconcile the winner later.
        check((await db.from(table).update({rcm_payment_status:"pending"}).eq("id",attempt.id).eq("rcm_payment_status","sending")).error);
        return;
      }
      const setup=await db.from("booking_broker_contracts").select("response").eq("method","step1").maybeSingle();check(setup.error);
      const created=await createRcmBooking(
        {branch:String(quote.branch),pickup:String(quote.pickup),dropoff:String(quote.dropoff),age:Number(r.data.driver_age),category:String(quote.category),...(quote.dropoff_branch&&quote.dropoff_branch!==quote.branch?{dropoff_branch:String(quote.dropoff_branch)}:{}),dailyrate:jbDailyRate(quote.rental,quote.days)},
        (setup.data?.response as any)?.results||{},
        {name:String(r.data.customer_name),email:String(r.data.customer_email),phone:String(r.data.customer_phone)},
        websiteRcmRemark(quote,r.data.reference),
        send,
        {
          insuranceid:Number(quote.selected_insurance?.id)||0,
          extrakmsid:Number(quote.selected_km?.id)||0,
          optionalfees:Array.isArray(quote.selected_extras)?quote.selected_extras.map((extra:any)=>({id:Number(extra.id),qty:Number(extra.qty??1)})):[],
        }
      );
      if(created.result!=="booked"){
        const failure={result:created.result,reason:created.reason,at:new Date().toISOString()};
        // A later payment must not automatically repeat an unclear booking write.
        check((await db.from("interim_reservations").update({quote:{...quote,rcm_booking_failure:failure}}).eq("id",attempt.reservation_id)).error);
        throw new Error(created.reason);
      }
      rcmBooking={reservationref:created.reservationref,reservationno:created.reservationno,booked_at:created.at};
      check((await db.from("interim_reservations").update({quote:{...quote,rcm_booking:rcmBooking,rcm_booking_failure:null}}).eq("id",attempt.reservation_id)).error);
    }
    const ref=String(rcmBooking?.reservationref||"");
    if(!ref)throw new Error("RCM reservation reference is missing");
    await recordRcmPayment(ref,{amount:Number(attempt.amount),method:attempt.provider==="windcave"?"Windcave":attempt.payment_method==="klarna"?"Klarna":"Airwallex",transaction:String(attempt.intent_id),note:`Website payment ${r.data.reference} (${attempt.payment_type})`},send);
    check((await db.from(table).update({rcm_payment_status:"recorded",rcm_payment_error:null}).eq("id",attempt.id)).error);
  }catch(e){
    const msg=e instanceof Error?e.message:"Unknown error";
    const ref=String(rcmBooking?.reservationref||"");
    // Unclear outcome: never resend automatically; staff check RCM.
    check((await db.from(table).update({rcm_payment_status:"failed",rcm_payment_error:msg.slice(0,500)}).eq("id",attempt.id)).error);
    if(!ref&&quote.rcm_after_payment===true){
      check((await db.from("interim_reservations").update({quote:{...quote,rcm_booking_failure:{result:"unclear",reason:msg,at:new Date().toISOString()}}}).eq("id",attempt.reservation_id)).error);
      await refundFailedRcmBooking(db,attempt,msg);
    }
    await alertRcmStaff(`payment-${attempt.id}`,ref?`Check RCM booking/payment — ${rcmBooking?.reservationno||ref}`:`Cancelled website booking — check refund / RCM — ${r.data.reference}`,[
      ref?"A website payment was received, but its RCM booking/payment update was not confirmed. Check RCM; do not create a duplicate.":"RCM booking creation failed. The local booking is being cancelled and its payment refunded; check refund status. If the RCM write was unclear, find and cancel any RCM booking that may have been created. Do not recreate it.",
      `Website booking: ${r.data.reference}`,
      `RCM reservation: ${rcmBooking?.reservationno||ref||"Not confirmed"}`,
      `Amount: NZ$${Number(attempt.amount).toFixed(2)}`,
      `Payment intent: ${attempt.intent_id}`,
      `Reason: ${msg}`
    ],send);
  }
}
