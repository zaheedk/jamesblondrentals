import { Minus, Plus, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dollars, type TemporaryQuote } from "@/lib/interim-booking";
import { bookingAccessoryPhoto } from "@/lib/booking-accessory-photos";

// Shows only the extras the server offers for this category, plus automatic after-hours fees.
export default function ExtrasPicker({quote,value,onChange}:{quote:TemporaryQuote;value:Record<string,number>;onChange:(v:Record<string,number>)=>void}){
  const options=quote.extras||[];const ah=quote.after_hours;
  const groups=[...new Set(options.map(o=>o.group))];
  const set=(id:string,qty:number)=>onChange({...value,[id]:qty});
  if(!options.length&&!ah?.total)return null;
  return <section className="space-y-4">
    <h2 className="text-xl font-semibold">Extras</h2>
    {Number(quote.one_way_fee||0)>0&&<div className="flex items-start gap-3 rounded-lg border bg-muted/40 p-4 text-sm"><Clock className="h-5 w-5 mt-0.5 shrink-0 text-primary"/><div><p className="font-medium">One-way fee: ${Number(quote.one_way_fee).toFixed(2)}</p><p className="text-muted-foreground">Added automatically for returning to a different branch.</p></div></div>}
    {ah&&ah.total>0&&<div className="flex items-start gap-3 rounded-lg border bg-muted/40 p-4 text-sm"><Clock className="h-5 w-5 mt-0.5 shrink-0 text-primary"/><div><p className="font-medium">After-hours fee: {dollars(ah.total)}</p><p className="text-muted-foreground">{[ah.pickup&&"pickup",ah.dropoff&&"drop-off"].filter(Boolean).join(" and ")} outside office hours · {dollars(ah.fee)} each, added automatically.</p></div></div>}
    {groups.map(g=><div key={g} className="space-y-2"><h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">{g}</h3>
      {options.filter(o=>o.group===g).map(o=>{const qty=value[o.id]||0;const photo=bookingAccessoryPhoto(o.name);return <div key={o.id} className="flex flex-wrap items-center justify-between gap-4 rounded-lg border bg-card p-4">
        <div className="flex min-w-0 flex-1 items-center gap-3">{photo&&<img src={photo} alt={o.name} width={72} height={72} className="h-16 w-16 shrink-0 object-contain sm:h-[72px] sm:w-[72px]" loading="lazy" onError={event=>{event.currentTarget.hidden=true;}}/>}<div className="min-w-0"><p className="font-medium break-words">{o.name}</p><p className="text-sm text-muted-foreground">{o.daily?`${dollars(o.unit_price)} per day · ${dollars(o.total)} for ${quote.days} ${quote.days===1?"day":"days"}`:dollars(o.unit_price)}</p></div></div>
        <div className="flex items-center gap-2 shrink-0"><Button type="button" variant="outline" size="icon" aria-label={`Remove ${o.name}`} disabled={!qty} onClick={()=>set(o.id,qty-1)}><Minus className="h-4 w-4"/></Button><span className="w-6 text-center tabular-nums" aria-label={`${o.name} quantity`}>{qty}</span><Button type="button" variant="outline" size="icon" aria-label={`Add ${o.name}`} disabled={qty>=o.max_qty} onClick={()=>set(o.id,qty+1)}><Plus className="h-4 w-4"/></Button></div>
      </div>;})}
    </div>)}
  </section>;
}
