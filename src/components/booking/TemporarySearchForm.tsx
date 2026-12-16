import { useEffect, useId, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format, parseISO, addDays } from "date-fns";
import Cookies from "js-cookie";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DateSelect } from "@/components/home/form-components/DateSelect";
import { TimeSelect } from "@/components/home/form-components/TimeSelect";
import { temporaryBranches, legacyBranchCodes, interimApi, type TemporarySearch } from "@/lib/interim-booking";
import { timeStatus, type HoursConfig } from "../../../supabase/functions/interim-bookings/extras";

interface Props {initial?:TemporarySearch; onSearch?:(s:TemporarySearch)=>void; defaultPickupLocation?:string; defaultLocation?:string; defaultCategoryName?:string; defaultCarCategory?:string; preferDefaultLocation?:boolean; submitLabel?:string; busy?:boolean}
const localDay=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Pacific/Auckland",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const allTimes=Array.from({length:96},(_,i)=>`${String(Math.floor(i/4)).padStart(2,"0")}:${String((i%4)*15).padStart(2,"0")}`);
// Times the branch accepts on that date (office or allowed after-hours), from staff-configured location hours.
const timesFor=(hours:HoursConfig|undefined,branch:string,day:string,current:string)=>{const list=hours?allTimes.filter(t=>timeStatus(hours[branch],`${day}T${t}`)!=="closed"):allTimes.filter(t=>t>="08:00"&&t<="17:00");return list.includes(current)||!list.length?list:[...list,current].sort();};
const groups=[{value:"All",label:"All Categories"},{value:"Car",label:"Cars"},{value:"People Mover",label:"Minibuses & people movers"},{value:"Standard Van",label:"Cargo vans"},{value:"Jumbo Van",label:"Jumbo vans"},{value:"Truck",label:"Trucks"},{value:"UTE",label:"Utes"},{value:"TRAILER",label:"Trailers"}];
export default function TemporarySearchForm(props:Props){
  const navigate=useNavigate(), id=useId();
  const [form,setForm]=useState<TemporarySearch>(()=>{
    const preferred=legacyBranchCodes[props.defaultPickupLocation||props.defaultLocation||""];
    const saved=legacyBranchCodes[Cookies.get("pickupLocation")||""];
    const branch=(props.preferDefaultLocation?preferred||saved:saved||preferred)||"AKL";
    const day=format(addDays(parseISO(localDay()),1),"yyyy-MM-dd");
    return props.initial || {branch,pickup:`${day}T10:00`,dropoff:`${format(addDays(parseISO(day),3),"yyyy-MM-dd")}T10:00`,age:26,group:props.defaultCarCategory==="1"||props.defaultCategoryName?.toLowerCase().includes("car")?"Car":props.defaultCategoryName?.toLowerCase().includes("truck")?"Truck":"All"};
  });
  const [error,setError]=useState("");
  const [hours,setHours]=useState<HoursConfig>();
  useEffect(()=>{let live=true;interimApi<{hours:HoursConfig}>({action:"config"}).then(c=>{if(live)setHours(c.hours);}).catch(()=>{});return()=>{live=false;};},[]);
  const set=(key:keyof TemporarySearch,value:string|number)=>setForm(f=>({...f,[key]:value}));
  const pickup=parseISO(form.pickup), dropoff=parseISO(form.dropoff);
  // Each end of a one-way hire follows its own branch: pickup uses the pickup branch, return uses the return branch.
  const returnBranch=form.dropoff_branch||form.branch;
  const closedDate=(date:Date,branch:string)=>{const d=format(date,"yyyy-MM-dd");return d<localDay()||d>"2027-01-31"||(branch==="WLG"&&date.getDay()===0);};
  const disabledDate=(date:Date)=>closedDate(date,form.branch), disabledReturnDate=(date:Date)=>closedDate(date,returnBranch);
  function changePickup(date:Date|undefined){if(!date)return;const day=format(date,"yyyy-MM-dd");setForm(f=>({...f,pickup:`${day}T${f.pickup.slice(11)}`,dropoff:f.dropoff.slice(0,10)<day?`${day}T${f.dropoff.slice(11)}`:f.dropoff}));}
  function submit(e:React.FormEvent){e.preventDefault();setError("");if(form.dropoff<=form.pickup){setError("Please choose a return date and time after pickup.");return;}if(disabledDate(pickup)||disabledReturnDate(dropoff)){setError("Please select available pickup and return dates.");return;}if(props.onSearch)props.onSearch(form);else navigate(`/vehicles?${new URLSearchParams({branch:form.branch,pickup:form.pickup,dropoff:form.dropoff,age:String(form.age),group:form.group,...(form.promo_code?{promo_code:form.promo_code}:{}),...(form.dropoff_branch&&form.dropoff_branch!==form.branch?{return:form.dropoff_branch}:{})})}`);}
  return <form className="rounded-3xl border bg-card shadow-xl p-6 md:p-8 text-card-foreground" onSubmit={submit}>
    <div className="mb-7 text-center"><h3 className="text-2xl md:text-3xl font-bold italic">Find Your Vehicle</h3><div className="h-1 w-12 bg-primary mx-auto mt-2 rounded-full"/></div>
    <div className="space-y-6">
      <div className="space-y-2"><Label htmlFor={`${id}-pickup-location`}>Pick-up Location</Label><Select value={form.branch} onValueChange={v=>{set("branch",v);const legacy=Object.entries(legacyBranchCodes).find(([,code])=>code===v)?.[0];if(legacy){Cookies.set("pickupLocation",legacy,{expires:365});Cookies.set("dropoffLocation",legacy,{expires:365});Cookies.set("sameLocation","true",{expires:365});}}}><SelectTrigger id={`${id}-pickup-location`}><SelectValue/></SelectTrigger><SelectContent>{temporaryBranches.map(b=><SelectItem value={b.code} key={b.code}>{b.name}</SelectItem>)}</SelectContent></Select></div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 md:gap-6">
        <div className="space-y-4 bg-primary/5 p-4 rounded-2xl border border-primary/10"><DateSelect id={`${id}-pickup-date`} label="Pick up Date" date={pickup} onDateChange={changePickup} disableDate={disabledDate}/><TimeSelect id={`${id}-pickup-time`} label="Pick up Time" time={form.pickup.slice(11)} onTimeChange={v=>set("pickup",`${form.pickup.slice(0,10)}T${v}`)} timeOptions={timesFor(hours,form.branch,form.pickup.slice(0,10),form.pickup.slice(11))} isLoading={false} disabled={false}/></div>
        <div className="space-y-4 bg-primary/5 p-4 rounded-2xl border border-primary/10"><DateSelect id={`${id}-dropoff-date`} label="Drop off Date" date={dropoff} onDateChange={d=>{if(d)set("dropoff",`${format(d,"yyyy-MM-dd")}T${form.dropoff.slice(11)}`);}} disableDate={d=>disabledReturnDate(d)||format(d,"yyyy-MM-dd")<form.pickup.slice(0,10)} defaultMonth={pickup}/><TimeSelect id={`${id}-dropoff-time`} label="Drop off Time" time={form.dropoff.slice(11)} onTimeChange={v=>set("dropoff",`${form.dropoff.slice(0,10)}T${v}`)} timeOptions={timesFor(hours,returnBranch,form.dropoff.slice(0,10),form.dropoff.slice(11))} isLoading={false} disabled={false}/></div>
      </div>
      {(form.branch==="WLG"||returnBranch==="WLG")&&<p className="text-sm text-muted-foreground">Wellington CBD is closed on Sundays for pickup and return.</p>}
      <div className="space-y-2"><div className="flex flex-wrap justify-between gap-2"><Label htmlFor={`${id}-return-location`}>Return Location</Label><label className="flex gap-2 items-center text-sm"><Checkbox checked={!form.dropoff_branch||form.dropoff_branch===form.branch} onCheckedChange={c=>setForm(f=>({...f,dropoff_branch:c?undefined:f.branch}))}/>Same as Pickup</label></div><Select value={form.dropoff_branch||form.branch} disabled={!form.dropoff_branch} onValueChange={v=>set("dropoff_branch",v)}><SelectTrigger id={`${id}-return-location`}><SelectValue/></SelectTrigger><SelectContent>{temporaryBranches.map(b=><SelectItem value={b.code} key={b.code}>{b.name}</SelectItem>)}</SelectContent></Select></div>
      <div className="grid grid-cols-2 gap-4"><div className="space-y-2"><Label htmlFor={`${id}-age`}>Age</Label><Select value={String(Math.min(form.age,26))} onValueChange={v=>set("age",Number(v))}><SelectTrigger id={`${id}-age`}><SelectValue/></SelectTrigger><SelectContent>{[21,22,23,24,25,26].map(a=><SelectItem key={a} value={String(a)}>{a===26?"26+":a}</SelectItem>)}</SelectContent></Select></div><div className="space-y-2"><Label htmlFor={`${id}-group`}>Category</Label><Select value={form.group} onValueChange={v=>set("group",v)}><SelectTrigger id={`${id}-group`}><SelectValue/></SelectTrigger><SelectContent>{groups.map(g=><SelectItem key={g.value} value={g.value}>{g.label}</SelectItem>)}</SelectContent></Select></div></div>
      <div className="space-y-2"><Label htmlFor={`${id}-promo`}>Promo Code</Label><Input id={`${id}-promo`} value={form.promo_code||""} maxLength={50} placeholder="Enter campaign code" onChange={e=>set("promo_code",e.target.value)}/></div>
      {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" variant="cta" disabled={props.busy} className="w-full h-auto py-5 font-bold text-lg shadow-lg"><Search className="mr-2 h-4 w-4"/>{props.busy?"Searching…":props.submitLabel||"Search Available Vehicles"}</Button>
      <p className="text-xs text-muted-foreground">For times outside branch hours, call <a href="tel:0800525663" className="text-primary underline">0800 525 663</a>.</p>
    </div>
  </form>;
}
