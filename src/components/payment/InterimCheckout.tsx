import { useEffect, useState } from "react";
import { ArrowLeft, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import CheckoutChoices from "./CheckoutChoices";
import PaymentStatusHeader from "./PaymentStatusHeader";
import InterimRentalSummary from "@/components/booking/InterimRentalSummary";
import FleetBookingPhoto from "@/components/booking/FleetBookingPhoto";
import RentalDetails from "./RentalDetails";
import PaymentSummary from "./PaymentSummary";
import { Car } from "lucide-react";
import { temporaryBranches } from "@/lib/interim-booking";
import { interimApi, dollars, type TemporaryQuote } from "@/lib/interim-booking";
import { trackCompletedBooking } from "@/lib/booking-conversion";
interface Info {refund_status?:string;refund_amount?:number;reference:string;status:string;payment_status:string;amount_paid:number;total:number;payment_ready:boolean;methods:string[];attempt_status:string|null;branch:string;quote:TemporaryQuote&{estimated_total:number;selected_insurance:{total:number};pickup:string;dropoff:string}}
interface Verification {confirmed:boolean;payment_status:string;amount_paid:number;provider_status:string;intent_id?:string}
export default function InterimCheckout({reference,requestId,onBack}:{reference:string;requestId:string;onBack:(confirmed:boolean)=>void}) {
  const [info,setInfo]=useState<Info>(),[result,setResult]=useState<Verification>(),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const [method,setMethod]=useState<"card"|"klarna">("card"),[paymentType,setPaymentType]=useState<"full"|"deposit">("deposit"),[accepted,setAccepted]=useState(false),[consentError,setConsentError]=useState(false);
  const access={reference,request_id:requestId};
  async function read() {const data=await interimApi<Info>({action:"payment_info",...access});setInfo(data);if(!data.methods.includes(method))setMethod(data.methods.includes("card")?"card":"klarna");return data;}
  async function verify() {setBusy(true);setError("");try {const result=new URLSearchParams(window.location.search).get("result");const status=await interimApi<Verification>({action:"payment_verify",...access,...(result?{result}:{})});setResult(status);await read();}catch(e){setError(e instanceof Error?e.message:"Payment could not be verified. Please check again before paying.");}finally{setBusy(false);}}
  useEffect(()=>{let mounted=true;(async()=>{try{const data=await read();if(mounted&&(new URLSearchParams(window.location.search).has("payment_return")||data.attempt_status==="succeeded"||data.payment_status!=="unpaid"))await verify();}catch(e){if(mounted)setError(e instanceof Error?e.message:"Booking could not be loaded.");}finally{if(mounted)setLoading(false);}})();return()=>{mounted=false;};},[reference,requestId]);
  async function submit(event:React.FormEvent){event.preventDefault();setConsentError(!accepted);if(!accepted)return;setBusy(true);setError("");try {
    const returnUrl=new URL("/temporary-booking",window.location.origin);returnUrl.searchParams.set("reference",reference);
    const response=await interimApi<{checkout_url?:string;already_paid?:boolean}&Verification>({action:"payment_create",...access,payment_type:paymentType,payment_method:method,accepted_terms:accepted,return_url:returnUrl.toString()});
    if(response.already_paid){setResult(response);await read();}else if(response.checkout_url){sessionStorage.setItem("jb-payment-access",JSON.stringify({reference,requestId}));window.location.assign(response.checkout_url);}else throw new Error("Payment could not be opened. Check the payment status before trying again.");
  }catch(e){setError(e instanceof Error?e.message:"Payment could not be opened.");}finally{setBusy(false);}}
  const cancelled=info?.status==="cancelled";
  const paid=info?.payment_status!=="unpaid"&&Number(info?.amount_paid)>0;
  const confirmed=Boolean(paid&&info?.status==="accepted"&&result?.confirmed);
  useEffect(()=>{if(!loading&&confirmed&&info)trackCompletedBooking({reference,total:info.total});},[loading,confirmed,reference,info?.total]);
  const ended=["CANCELLED","FAILED","EXPIRED"].includes(result?.provider_status||"");
  const branchName=(code:string)=>temporaryBranches.find(b=>b.code===code)?.name||code;
  const split=(v:string)=>{const [d="",t=""]=String(v||"").split("T");return {d,t:t.slice(0,5)};};
  if(!loading&&confirmed&&info){const q:any=info.quote;const p=split(q.pickup),r=split(q.dropoff);
    const extras=(q.selected_extras||[]).map((e:any)=>({name:e.name,quantity:Number(e.qty||1),price:Number(e.total||0)}));
    const fees=[...(Number(q.after_hours_total||0)>0?[{name:"After-hours fee",amount:Number(q.after_hours_total)}]:[]),...(Number(q.one_way_fee||0)>0?[{name:"One-way fee",amount:Number(q.one_way_fee)}]:[])];
    return <section className="container mx-auto px-4 py-8"><div className="max-w-3xl mx-auto bg-white rounded-lg shadow-md p-8">
      <PaymentStatusHeader status="success" transactionId={result?.intent_id||""} reservationRef={reference}/>
      <div className="w-full max-w-md mx-auto mb-6 max-h-[180px] overflow-hidden"><FleetBookingPhoto category={q.category}/></div>
      <div className="flex items-center gap-2 mb-6"><Car className="h-6 w-6 text-gray-700"/><h2 className="text-2xl font-semibold">{q.category}</h2></div>
      <RentalDetails vehicleName={q.category} pickupLocationName={branchName(info.branch)} dropoffLocationName={branchName(q.dropoff_branch||info.branch)} formattedPickupDate={p.d} formattedDropoffDate={r.d} pickupTime={p.t} dropoffTime={r.t} rentalDuration={q.days||1}/>
      <PaymentSummary rentalDays={q.days||1} dailyRate={q.daily_rate} insuranceName={q.selected_insurance?.name} insurancePrice={q.selected_insurance?.total||0} selectedExtras={extras} mandatoryFees={fees} totalCost={info.total} payment={info.amount_paid} balanceDue={Math.max(info.total-info.amount_paid,0)}/>
      <Button onClick={()=>window.location.assign("/")} className="w-full">Return to Home</Button>
    </div></section>;}
  return <section className="container mx-auto px-4 py-8"><div className="max-w-2xl mx-auto">
    {loading?<p className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin"/>Checking your booking…</p>:<>
      {confirmed?<PaymentStatusHeader status="success" transactionId={result?.intent_id||""} reservationRef={reference}/>:<><h1 className="text-3xl font-bold mb-2">{cancelled?"Booking cancelled":"Complete your booking"}</h1><p className="text-muted-foreground mb-6">{cancelled?"Check the status of your payment refund below.":"Review your rental, choose how to pay and confirm your details."}</p><p className="text-sm text-muted-foreground mb-4">Booking reference: {reference}</p></>}
      {info&&<><div className="w-full max-w-md mx-auto mb-6 max-h-[180px] overflow-hidden"><FleetBookingPhoto category={info.quote.category}/></div><InterimRentalSummary search={{branch:info.branch,pickup:info.quote.pickup,dropoff:info.quote.dropoff,age:25,group:"All"}} quote={info.quote} insuranceTotal={info.quote.selected_insurance.total+Number((info.quote as any).extras_total||0)+Number((info.quote as any).after_hours_total||0)}/></>}
      {error&&<p role="alert" className="mb-4 border border-destructive rounded-lg p-4 text-destructive">{error}</p>}
      {cancelled&&info?<div role="alert" className="space-y-3 mb-6"><h2 className="text-xl font-semibold">Refund status</h2><p>We could not confirm your booking in RCM.</p><p>{info.refund_status==="succeeded"?`Your refund of ${dollars(info.refund_amount||0)} has been processed. Your payment provider determines when it appears in your account.`:info.refund_status==="pending"||info.refund_status==="sending"?"Your refund has been requested but is not yet confirmed.":"Your refund needs checking. Please contact our team; do not pay again."}</p><Button variant="outline" disabled={busy} onClick={()=>read().catch(e=>setError(e.message))}>Check refund status</Button></div>:paid&&info?<div className="space-y-3 mb-6"><p>Payment received: <strong>{dollars(info.amount_paid)}</strong></p><p>Rental and selected insurance balance at pickup: <strong>{dollars(Math.max(info.total-info.amount_paid,0))}</strong></p><p className="text-sm text-muted-foreground">GST included. Pickup bond and usage charges are separate.</p>{!confirmed&&<p role="alert">Your payment was received; our team must review your reservation before confirming collection.</p>}</div>:info&&<>
        {result&&!ended&&result.provider_status!=="NOT_STARTED"&&<p className="mb-4 text-muted-foreground">Your payment is not yet confirmed. Check its status before starting another payment.</p>}
        {ended&&<p className="mb-4">Payment was not completed. Your booking has not been confirmed.</p>}
        {!info.payment_ready&&<p className="mb-4">Please contact our team to confirm the final price before payment.</p>}
        <CheckoutChoices total={info.total} bond={info.quote.bond} depositAmount={50} provider="airwallex" paymentType={paymentType} onProviderChange={()=>{}} onPaymentTypeChange={setPaymentType} acceptedTerms={accepted} onAcceptTerms={setAccepted} showConsentError={consentError} isLoading={busy} isSavingQuote={false} onSaveQuote={()=>{}} onSubmit={submit} airwallexMethod={method} onAirwallexMethodChange={setMethod} availableMethods={info.methods} allowInstalmentDeposit hideSaveQuote paymentDisabled={!info.payment_ready||!info.methods.includes(method)||info.attempt_status==="manual_review"}/>
      </>}
      <div className="flex flex-wrap gap-3 mt-6"><Button variant="outline" disabled={busy} onClick={()=>onBack(confirmed)}><ArrowLeft className="mr-2 h-4 w-4"/>{confirmed?"Start another search":"Back"}</Button></div>
    </>}
  </div></section>;
}