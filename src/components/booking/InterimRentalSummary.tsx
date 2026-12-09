import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import FleetBookingPhoto from "./FleetBookingPhoto";
import { dollars, temporaryBranches, type TemporaryQuote, type TemporarySearch } from "@/lib/interim-booking";
import { format, parseISO } from "date-fns";

export const hireDate = (value:string) => format(parseISO(value), "dd/MM/yyyy");

export default function InterimRentalSummary({search,quote,insuranceTotal}:{search:TemporarySearch;quote:TemporaryQuote;insuranceTotal:number}) {
  const branch=temporaryBranches.find(b=>b.code===search.branch)?.name;
  return <div className="w-full mb-6"><Accordion type="single" collapsible><AccordionItem value="rental-details" className="border rounded-lg shadow-sm bg-card">
    <AccordionTrigger className="hover:no-underline p-2 sm:p-4"><div className="flex items-center justify-between w-full gap-2 sm:gap-3">
      <div className="w-24 h-16 sm:w-32 sm:h-20 rounded overflow-hidden bg-background flex-shrink-0"><FleetBookingPhoto category={quote.category}/></div>
      <div className="text-right min-w-0 flex-1"><h3 className="hidden sm:block font-semibold text-base sm:text-lg mb-1 break-words">{quote.category}</h3><div className="text-xs sm:text-sm text-muted-foreground mb-1">{hireDate(search.pickup)} - {hireDate(search.dropoff)}</div><div className="text-xl sm:text-2xl font-bold text-primary">{dollars(quote.rental+insuranceTotal)} <span className="text-xs sm:text-sm font-normal">GST INCLUDED</span></div><div className="hidden sm:block text-xs text-muted-foreground">Rental, insurance &amp; extras</div></div>
    </div></AccordionTrigger>
    <AccordionContent className="p-4 pt-0"><div className="border-t pt-4 grid sm:grid-cols-2 gap-4 text-sm"><div><p className="font-semibold">Pickup</p><p>{branch}</p><p>{hireDate(search.pickup)} · {search.pickup.slice(11)}</p></div><div><p className="font-semibold">Drop-off</p><p>{branch}</p><p>{hireDate(search.dropoff)} · {search.dropoff.slice(11)}</p></div><div><p>{quote.days} {quote.days===1?"day":"days"} · {dollars(quote.daily_rate)} per day</p><p>Rental estimate: {dollars(quote.rental)}</p><p>Insurance &amp; extras: {dollars(insuranceTotal)}</p></div><div><p>Pickup bond: {dollars(quote.bond)} — separate</p><p>Kilometres: {quote.mileage.allowance}{quote.mileage.per_km>0?`; ${dollars(quote.mileage.per_km)} per additional km`:""}</p></div><p className="sm:col-span-2 text-muted-foreground">{quote.pricing_note}</p>{search.promo_code&&<p className="sm:col-span-2">Promo code: {search.promo_code} — subject to staff verification; no discount included.</p>}</div></AccordionContent>
  </AccordionItem></Accordion></div>;
}