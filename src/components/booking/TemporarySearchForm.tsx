import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, CalendarClock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { temporaryBranches, legacyBranchCodes, type TemporarySearch } from "@/lib/interim-booking";

interface Props {initial?:TemporarySearch; onSearch?:(s:TemporarySearch)=>void; defaultPickupLocation?:string; defaultLocation?:string; defaultCategoryName?:string; defaultCarCategory?:string}
const localDay=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Pacific/Auckland",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
export default function TemporarySearchForm(props:Props){
  const navigate=useNavigate();
  const [form,setForm]=useState<TemporarySearch>(props.initial || {branch:legacyBranchCodes[props.defaultPickupLocation||props.defaultLocation||""]||"AKL",pickup:`${localDay()}T12:00`,dropoff:`${localDay()}T16:00`,age:25,group:props.defaultCarCategory==="1"||props.defaultCategoryName?.includes("Car")?"Car":props.defaultCategoryName?.includes("Truck")?"Truck":"All"});
  const set=(key:keyof TemporarySearch,value:string|number)=>setForm(f=>({...f,[key]:value}));
  return <form className="rounded-lg border bg-card p-5 md:p-6 text-card-foreground space-y-4" onSubmit={e=>{e.preventDefault();if(props.onSearch)props.onSearch(form);else navigate(`/temporary-booking?${new URLSearchParams({branch:form.branch,pickup:form.pickup,dropoff:form.dropoff,age:String(form.age),group:form.group})}`);}}>
    <div className="flex items-center gap-2 text-primary font-semibold"><CalendarClock size={20}/>Temporary bookings</div>
    <div className="space-y-1"><Label htmlFor="temp-branch">Pickup & return branch</Label><Select value={form.branch} onValueChange={v=>set("branch",v)}><SelectTrigger id="temp-branch"><SelectValue/></SelectTrigger><SelectContent>{temporaryBranches.map(b=><SelectItem value={b.code} key={b.code}>{b.name}</SelectItem>)}</SelectContent></Select><p className="text-xs text-muted-foreground">Same-branch hires only. Other routes need a staff quote.</p></div>
    <div className="grid sm:grid-cols-2 gap-4">
      <div className="space-y-1"><Label htmlFor="temp-pickup">Pickup date & time (NZ)</Label><Input id="temp-pickup" required type="datetime-local" min={`${localDay()}T09:00`} max="2027-01-31T16:00" value={form.pickup} onChange={e=>set("pickup",e.target.value)}/></div>
      <div className="space-y-1"><Label htmlFor="temp-dropoff">Return date & time (NZ)</Label><Input id="temp-dropoff" required type="datetime-local" min={form.pickup} max="2027-01-31T16:00" value={form.dropoff} onChange={e=>set("dropoff",e.target.value)}/></div>
      <div className="space-y-1"><Label htmlFor="temp-age">Driver age</Label><Input id="temp-age" type="number" required min={21} max={99} value={form.age} onChange={e=>set("age",Number(e.target.value))}/></div>
      <div className="space-y-1"><Label htmlFor="temp-group">Vehicle type</Label><Select value={form.group} onValueChange={v=>set("group",v)}><SelectTrigger id="temp-group"><SelectValue/></SelectTrigger><SelectContent>{["All","Car","People Mover","Standard Van","Jumbo Van","Truck","UTE","TRAILER"].map(g=><SelectItem key={g} value={g}>{g==="People Mover"?"Minibuses & people movers":g==="TRAILER"?"Trailers":g==="UTE"?"Utes":g}</SelectItem>)}</SelectContent></Select></div>
    </div>
    <p className="text-xs text-muted-foreground">4 December–31 January · 9am–4pm only · Staff review before confirmation or payment.</p>
    <Button type="submit" variant="cta" className="w-full"><Search className="mr-2 h-4 w-4"/>Check temporary availability</Button>
  </form>;
}