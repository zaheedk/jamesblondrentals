import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowLeft, Loader2, ChevronDown, Mail, Phone, Plane, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Slider } from "@/components/ui/slider";
import PageSEO from "@/components/PageSEO";
import TemporarySearchForm from "@/components/booking/TemporarySearchForm";
import BookingSteps from "@/components/booking/BookingSteps";
import TrustGuaranteeBanner from "@/components/booking/TrustGuaranteeBanner";
import InsuranceOptions from "@/components/booking/InsuranceOptions";
import KmCharges from "@/components/booking/KmCharges";
import PaymentStatusHeader from "@/components/payment/PaymentStatusHeader";
import FleetBookingPhoto from "@/components/booking/FleetBookingPhoto";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import InterimRentalSummary, { hireDate } from "@/components/booking/InterimRentalSummary";
import VehicleCard from "@/components/vehicles/VehicleCard";
import { fleetBookingPhoto } from "@/lib/fleet-booking-photos";
import type { Vehicle, VehicleType } from "@/lib/types";
import { interimApi, temporaryBranches, dollars, type TemporarySearch, type TemporaryQuote } from "@/lib/interim-booking";
import { readInterimCheckoutAccess } from "@/lib/interim-checkout-access";
import ExtrasPicker from "@/components/booking/InterimExtras";
import InterimCheckout from "@/components/payment/InterimCheckout";
import { bookingNoticeMessage } from "@/lib/booking-notice-message";

export default function TemporaryBooking(){
  const [params,setParams]=useSearchParams();
  const [checkout,setCheckout]=useState<{reference:string;requestId:string}|undefined>(()=>{try{return readInterimCheckoutAccess(params,JSON.parse(sessionStorage.getItem("jb-payment-access")||"null"));}catch{return readInterimCheckoutAccess(params,null);}});
  const initial:TemporarySearch|undefined=params.get("pickup")?{branch:params.get("branch")||"AKL",pickup:params.get("pickup")||"",dropoff:params.get("dropoff")||"",age:Number(params.get("age")||25),group:params.get("group")||"All",promo_code:params.get("promo_code")||"",...(params.get("return")?{dropoff_branch:params.get("return")!}:{})}:undefined;
  const [search,setSearch]=useState<TemporarySearch|undefined>(initial),[results,setResults]=useState<TemporaryQuote[]>([]),[messages,setMessages]=useState<string[]>([]),[loading,setLoading]=useState(false),[error,setError]=useState(""),[selected,setSelected]=useState<TemporaryQuote>(),[insurance,setInsurance]=useState(""),[saving,setSaving]=useState(false),[receipt,setReceipt]=useState<{reference:string;status:string;quote:{estimated_total:number}}>(),[class2,setClass2]=useState(false);
  const [step,setStep]=useState(initial?2:1),[types,setTypes]=useState<string[]>([]),[priceRange,setPriceRange]=useState<number[]>([0,0]);
  const [extras,setExtras]=useState<Record<string,number>>({});
  const [customer,setCustomer]=useState({firstName:"",lastName:"",email:"",phone:""}),[driverAge,setDriverAge]=useState(""),[flightNumber,setFlightNumber]=useState("");
  const requestId=useRef(crypto.randomUUID());const generation=useRef(0);
  async function run(s:TemporarySearch){const g=++generation.current;setSearch(s);setSelected(undefined);setReceipt(undefined);setStep(2);setLoading(true);setError("");setResults([]);setMessages([]);setTypes([]);setParams({branch:s.branch,pickup:s.pickup,dropoff:s.dropoff,age:String(s.age),group:s.group,...(s.promo_code?{promo_code:s.promo_code}:{}),...(s.dropoff_branch&&s.dropoff_branch!==s.branch?{return:s.dropoff_branch}:{})},{replace:true});try{const data=await interimApi<{results:TemporaryQuote[];messages:string[];reviewed_at:string}>({action:"search",search:s,include_unavailable:true});if(g!==generation.current)return;setResults(data.results);setMessages(data.messages);setPriceRange([0,Math.ceil(Math.max(0,...data.results.map(q=>q.rental)))]);if(data.results.some(q=>q.next_date_pending))void interimApi<{next_dates:Record<string,string>}>({action:"search",search:s,include_unavailable:true,next_dates:true}).then(d=>{if(g===generation.current)setResults(rows=>rows.map(q=>({...q,next_date_pending:false,next_available_date:d.next_dates?.[q.category]})));}).catch(()=>{if(g===generation.current)setResults(rows=>rows.map(q=>({...q,next_date_pending:false})));});}catch(e){if(g===generation.current)setError(e instanceof Error?e.message:"Search failed.");}finally{if(g===generation.current)setLoading(false);}}
  useEffect(()=>{if(initial)void run(initial);},[]);
  const chosen=selected?.insurance.find(i=>i.id===insurance);
  const extrasTotal=Math.round((selected?.extras||[]).reduce((s,x)=>s+x.total*(extras[x.id]||0),0)*100)/100;const afterHoursTotal=(selected?.after_hours?.total||0)+(selected?.one_way_fee||0);const addOns=(chosen?.total||0)+extrasTotal+afterHoursTotal;
  const maxPrice=Math.ceil(Math.max(0,...results.map(q=>q.rental)));
  const filtered=results.filter(q=>(!types.length||types.includes(q.vehicle_type))&&(q.available===false||(q.rental>=priceRange[0]&&q.rental<=priceRange[1])));
  function navigateStep(next:number){if(next>=3&&!selected)return;setStep(next);setError("");window.scrollTo({top:0,behavior:"instant"});}
  function select(q:TemporaryQuote){if(q.available===false)return;setSelected(q);setInsurance((q.insurance.find(i=>i.default)||q.insurance[0])?.id||"");setExtras({});setClass2(false);setError("");requestId.current=crypto.randomUUID();navigateToOptions();}
  function navigateToOptions(){setStep(3);window.scrollTo({top:0,behavior:"instant"});}
  async function reserve(e:React.FormEvent<HTMLFormElement>){e.preventDefault();if(!search||!selected||!chosen)return;setSaving(true);setError("");try{const r=await interimApi<{reference:string;status:string;quote:{estimated_total:number}}>({action:"reserve",request_id:requestId.current,search,category:selected.category,insurance_id:insurance,extras:Object.entries(extras).filter(([,q])=>q>0).map(([id,qty])=>({id,qty})),name:`${customer.firstName.trim()} ${customer.lastName.trim()}`,email:customer.email,phone:customer.phone,driver_age:driverAge.trim()||undefined,flight_number:flightNumber.trim()||undefined,consent:true,class2});setReceipt(r);const access={reference:r.reference,requestId:requestId.current};sessionStorage.setItem("jb-payment-access",JSON.stringify(access));setCheckout(access);window.scrollTo({top:0,behavior:"instant"});}catch(e){setError((e instanceof Error?e.message:"Submission failed.")+" If the connection was interrupted, use the same submit button to check this request; do not start a second booking.");}finally{setSaving(false);}}
  function vehicle(q:TemporaryQuote,index:number):Vehicle {const photo=fleetBookingPhoto(q.category);return {id:index,make:"",model:photo?.model||"",year:2026,type:q.category as VehicleType,price:q.rental,priceUnit:"total",seats:0,transmission:"automatic",fuelType:"gasoline",fuelEfficiency:"",available:q.available ?? q.count>0,nextAvailableDate:q.next_available_date?new Intl.DateTimeFormat("en-NZ",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(`${q.next_available_date}:00Z`)):undefined,availableMessage:bookingNoticeMessage((q as TemporaryQuote & {rcm_check?:{reason?:string}}).rcm_check?.reason)||q.unavailable_message,isCheckingAvailability:q.next_date_pending===true,location:search?.branch||"",features:[],images:q.image_url?[q.image_url]:photo?[photo.src]:[],description:"",categoryfriendlydescription:photo?`${photo.model} or similar`:"",dailyRate:q.daily_rate,ratesubtotal:q.rental,totalDays:q.days};}
  return <main className="flex-grow bg-background">
    <PageSEO title="Book your vehicle | James Blond Rentals" description="Choose your hire dates, vehicle and insurance with James Blond Rentals." noindex/>
    <BookingSteps currentStep={checkout?4:step} onStepChange={receipt||checkout?undefined:navigateStep}/>
    <TrustGuaranteeBanner/>
    {checkout ? <InterimCheckout reference={checkout.reference} requestId={checkout.requestId} onBack={confirmed=>{setCheckout(undefined);setReceipt(undefined);if(confirmed||!selected){requestId.current=crypto.randomUUID();setSelected(undefined);setParams({});setStep(1);}else navigateStep(4);}}/> : receipt ? <section className="container mx-auto px-4 py-8" aria-live="polite"><div className="max-w-3xl mx-auto bg-card rounded-lg shadow-md p-6 sm:p-8">
      <PaymentStatusHeader status="pending" transactionId="" reservationRef={receipt.reference} pendingTitle="Booking request received" pendingDescription="Awaiting confirmation · No payment taken"/>
      {selected&&search&&<><div className="w-full max-w-md mx-auto mb-6 max-h-[180px] overflow-hidden"><FleetBookingPhoto category={selected.category}/></div><h2 className="text-2xl font-semibold mb-6">{selected.category}</h2><InterimRentalSummary search={search} quote={selected} insuranceTotal={addOns}/></>}
      <p className="mb-4">Estimated total: <strong>{dollars(receipt.quote.estimated_total)}</strong></p><p className="text-muted-foreground mb-6">Thank you. Our team will contact you to confirm your booking, final price and collection details. Please keep your booking request reference.</p><Button className="w-full" onClick={()=>{setReceipt(undefined);requestId.current=crypto.randomUUID();setSelected(undefined);setStep(1);}}><ArrowLeft className="mr-2 h-4 w-4"/>Start another search</Button>
    </div></section> : <>
      {step===1&&<div className="container mx-auto px-4 py-8"><div className="max-w-2xl mx-auto"><TemporarySearchForm key={search?JSON.stringify(search):"new"} initial={search} onSearch={run} busy={loading}/></div></div>}
      {step===2&&<>
        <div className="bg-muted/50"><div className="container mx-auto px-4 py-8"><div className="flex flex-col sm:flex-row justify-between items-start gap-4"><div><h1 className="text-3xl font-bold mb-2">Vehicles</h1>{search&&<p className="text-muted-foreground">Location: {temporaryBranches.find(b=>b.code===search.branch)?.name}{search.dropoff_branch&&search.dropoff_branch!==search.branch?` → ${temporaryBranches.find(b=>b.code===search.dropoff_branch)?.name}`:""} | {hireDate(search.pickup)} - {hireDate(search.dropoff)}</p>}</div><Button variant="outline" onClick={()=>navigateStep(1)}>Edit Itinerary</Button></div></div></div>
        <div className="container mx-auto px-4 py-8">
          <div className="mb-6 flex flex-wrap items-center gap-4"><DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline">Vehicle Types <ChevronDown className="ml-2 h-4 w-4"/></Button></DropdownMenuTrigger><DropdownMenuContent className="w-56 p-4"><div className="space-y-3">{[...new Set(results.map(q=>q.vehicle_type))].map(type=><label key={type} className="flex items-center gap-2 text-sm"><Checkbox checked={types.includes(type)} onCheckedChange={checked=>setTypes(current=>checked?[...current,type]:current.filter(t=>t!==type))}/>{type}</label>)}</div></DropdownMenuContent></DropdownMenu>
          <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline">Price Range: ${priceRange[0]} - ${priceRange[1]} <ChevronDown className="ml-2 h-4 w-4"/></Button></DropdownMenuTrigger><DropdownMenuContent className="w-64 p-4 space-y-4"><Label>Price Range (total)</Label><Slider value={priceRange} min={0} max={maxPrice||1} step={1} onValueChange={setPriceRange} aria-label="Rental price range"/></DropdownMenuContent></DropdownMenu></div>
          {error&&<div role="alert" className="mb-6 border border-destructive rounded-lg p-4 text-destructive">{error}</div>}
          {messages.map(m=><p key={m} className="mb-4 border-l-4 border-primary bg-muted p-3 text-sm">{m}</p>)}
          {loading?<p className="flex items-center gap-2"><Loader2 className="animate-spin h-4 w-4"/>Searching available vehicles…</p>:filtered.length?<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">{filtered.map((q,i)=><VehicleCard key={q.category} vehicle={vehicle(q,i)} onSelect={()=>select(q)}/>)}</div>:!error&&<div className="text-center py-12"><h2 className="text-xl font-semibold mb-2">No vehicles match your criteria</h2><p className="text-muted-foreground">Try adjusting your dates or filters, or call <a href="tel:0800525663" className="text-primary underline">0800 525 663</a>.</p></div>}
          <p className="text-sm text-muted-foreground mt-6">Rental rates include GST and exclude selected insurance, pickup bond and usage charges.</p>
        </div>
      </>}
      {(step===3||step===4)&&selected&&search&&<div className="container mx-auto px-4 py-8 pb-24 md:pb-8">
        <div className={step===3?"sticky top-0 z-30 -mx-4 px-4 py-2 bg-background/95 backdrop-blur border-b":""}><InterimRentalSummary search={search} quote={selected} insuranceTotal={addOns}/></div>
        {step===3&&<div className="space-y-8 pt-6"><h1 className="text-2xl font-bold">Insurance Options</h1><InsuranceOptions insuranceOptions={selected.insurance.map(i=>({id:i.id,name:i.name,description:i.name,feedescription:i.name,feedescription1:`Excess: $${i.excess.toFixed(2)}`,totalinsuranceamount:i.total,isdefault:i.default,excessamount:i.excess}))} selectedInsuranceId={insurance} onSelectInsurance={id=>setInsurance(String(id))} currencySymbol="$" numberOfDays={selected.days}/>
          <div className="bg-muted/50 rounded-lg p-6"><Collapsible><CollapsibleTrigger asChild><Button variant="ghost" className="w-full justify-start h-auto p-0 text-left whitespace-normal"><ChevronDown className="mr-2 h-4 w-4 shrink-0"/>Important Insurance Information</Button></CollapsibleTrigger><CollapsibleContent className="pt-4 space-y-4 text-muted-foreground"><div><h3 className="font-semibold mb-2 text-foreground">Excess</h3><p>{chosen?.name}</p></div><div><h3 className="font-semibold mb-2 text-foreground">Bond</h3><p>Pickup bond: {dollars(selected.bond)} — separate from your rental estimate.</p></div></CollapsibleContent></Collapsible></div>
          <KmCharges kmCharges={[]} numberOfDays={selected.days} currencySymbol="$" description={`${selected.mileage.allowance}${selected.mileage.per_km>0?` · ${dollars(selected.mileage.per_km)} per additional km`:""}`}/>
          <ExtrasPicker quote={selected} value={extras} onChange={setExtras}/>
          <div className="hidden md:flex justify-between gap-4 pt-4"><Button variant="outline" onClick={()=>navigateStep(2)}>Back</Button><Button disabled={!chosen} onClick={()=>navigateStep(4)}>Continue to Details</Button></div>
          <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-background border-t p-2"><Button className="w-full" disabled={!chosen} onClick={()=>navigateStep(4)}>Continue to Details</Button></div>
        </div>}
        {step===4&&<div className="max-w-3xl mx-auto"><h1 className="text-3xl font-bold mb-6">Customer Details</h1><form onSubmit={reserve} className="bg-card rounded-lg shadow-md p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">{([{key:"firstName",label:"First Name*",type:"text",icon:User,auto:"given-name"},{key:"lastName",label:"Last Name*",type:"text",icon:User,auto:"family-name"},{key:"email",label:"Email*",type:"email",icon:Mail,auto:"email"},{key:"phone",label:"Phone Number*",type:"tel",icon:Phone,auto:"tel"}] as const).map(field=><div key={field.key}><Label htmlFor={`booking-${field.key}`}>{field.label}</Label><div className="relative mt-2"><field.icon className="absolute left-3 top-2.5 h-5 w-5 text-muted-foreground"/><Input id={`booking-${field.key}`} className="pl-10" type={field.type} required maxLength={field.type==="text"?60:254} autoComplete={field.auto} value={customer[field.key]} onChange={e=>setCustomer(c=>({...c,[field.key]:e.target.value}))}/></div></div>)}</div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6"><div><Label htmlFor="booking-driver-age">Driver Age (optional)</Label><div className="relative mt-2"><User className="absolute left-3 top-2.5 h-5 w-5 text-muted-foreground"/><Input id="booking-driver-age" className="pl-10" inputMode="numeric" pattern="[0-9]{2}" maxLength={2} value={driverAge} onChange={e=>setDriverAge(e.target.value.replace(/\D/g,""))}/></div></div><div><Label htmlFor="booking-flight-number">Flight Number (optional)</Label><div className="relative mt-2"><Plane className="absolute left-3 top-2.5 h-5 w-5 text-muted-foreground"/><Input id="booking-flight-number" className="pl-10 uppercase" maxLength={10} pattern="[A-Za-z0-9 \-]{2,10}" value={flightNumber} onChange={e=>setFlightNumber(e.target.value)}/></div></div></div>
          <p className="text-sm text-muted-foreground">{selected.pricing_note}</p>
          {selected.class2&&<label className="flex gap-3 text-sm"><Checkbox checked={class2} onCheckedChange={v=>setClass2(v===true)}/>I hold a valid Class 2 licence.</label>}
          {error&&<div role="alert" className="border border-destructive rounded-lg p-4 text-destructive">{error}</div>}
          <div className="flex justify-between gap-4 pt-4 border-t"><Button variant="outline" type="button" disabled={saving} onClick={()=>navigateStep(3)}>Back</Button><Button type="submit" disabled={saving||!chosen||(selected.class2&&!class2)}>{saving?<><Loader2 className="mr-2 h-4 w-4 animate-spin"/>Processing…</>:"Continue to Payment"}</Button></div>
        </form></div>}
      </div>}
    </>}
  </main>;
}
