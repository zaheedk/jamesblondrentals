import { bookingStaffRecipients, BOOKING_STAFF_RECIPIENTS } from "../_shared/booking-staff-recipients.ts";
import { BRANCHES } from "./engine.ts";

export const STAFF_RECIPIENT = BOOKING_STAFF_RECIPIENTS[0];
export interface StaffReservation {
  id:string; reference:string; vehicle_id:string; branch:string; starts_at:string; ends_at:string;
  customer_name:string; customer_email:string; customer_phone:string; driver_age:number; status:string;
  staff_email_status:string; staff_email_id:string|null; staff_email_first_attempt_at:string|null;
  staff_email_attempted_at:string|null;
  quote:{driver_age_entered?:number;flight_number?:string;category:string;days:number;daily_rate:number;rental:number;estimated_total:number;bond:number;
    selected_insurance:{name:string;daily:number;total:number;excess:number};
    mileage:{allowance:string;per_km:number};promo_code?:string;pricing_note:string};
}
export interface EmailStore {
  load:()=>Promise<StaffReservation>;
  claim:(record:StaffReservation,at:string)=>Promise<boolean>;
  mark:(update:Record<string,unknown>)=>Promise<void>;
  vehicle:(id:string)=>Promise<{registration:string;model:string}>;
}
const money=(n:number)=>new Intl.NumberFormat("en-NZ",{style:"currency",currency:"NZD"}).format(n);
const date=(s:string)=>new Date(s).toLocaleString("en-NZ",{timeZone:"Pacific/Auckland",dateStyle:"full",timeStyle:"short"});
export function staffEmail(record:StaffReservation,vehicle:{registration:string;model:string}) {
  const q=record.quote, branch=BRANCHES.find(b=>b.code===record.branch)?.name||record.branch;
  return {
    from:"James Blond Rentals <info@jamesblond.co.nz>", to:bookingStaffRecipients(), reply_to:record.customer_email,
    subject:`Website booking request ${record.reference} — ${q.category}`,
    text:[
      "NEW WEBSITE BOOKING REQUEST — MANUAL RCM ENTRY REQUIRED",
      "This is a saved, unpaid request pending staff confirmation, not an RCM reservation. Check final charges and record the confirmed booking in RCM. Retain the website hold to prevent duplicate allocation.",
      `Website reference: ${record.reference}`, `Status: ${record.status}`, "Payment: UNPAID — no payment collected",
      `RCM availability check: ${(q as any)?.rcm_check?.result==="available"?"available in RCM":(q as any)?.rcm_check?`NOT CHECKED — ${(q as any).rcm_check.reason}; check RCM manually`:"not recorded"}`,
      "", "CUSTOMER", `Name: ${record.customer_name}`, `Email: ${record.customer_email}`, `Phone: ${record.customer_phone}`, `Driver age: ${record.driver_age===26?"26+":record.driver_age}`, ...(q?.driver_age_entered?[`Driver age entered: ${q.driver_age_entered}`]:[]), ...(q?.flight_number?[`Flight number: ${q.flight_number}`]:[]),
      "", "HIRE DETAILS", `Category: ${q.category}`, `Allocated registration: ${vehicle.registration}`, `Vehicle model: ${vehicle.model}`,
      `Pickup branch: ${branch}`, `Return branch: ${branch}`, `Pickup: ${date(record.starts_at)} (NZ time)`, `Return: ${date(record.ends_at)} (NZ time)`, `Hire duration: ${q.days} days`,
      "", "PRICING — ESTIMATE ONLY", `Daily rental rate: ${money(q.daily_rate)}`, `Rental estimate: ${money(q.rental)}`,
      `Selected insurance: ${q.selected_insurance.name}`, `Insurance: ${money(q.selected_insurance.daily)}/day; ${money(q.selected_insurance.total)} total`, `Insurance excess: ${money(q.selected_insurance.excess)}`,
      ...((q as any).selected_extras||[]).map((x:any)=>`Extra: ${x.name} × ${x.qty} = ${money(x.total)}`), ...(Number((q as any).after_hours_total)>0?[`After-hours fees: ${money((q as any).after_hours_total)}`]:[]), ...(Number((q as any).one_way_fee)>0?[`ONE-WAY: return to ${(q as any).dropoff_branch}; fee ${money((q as any).one_way_fee)}`]:[]), `Estimated total (rental, insurance, extras, after-hours): ${money(q.estimated_total)}`, `Pickup bond (separate): ${money(q.bond)}`, `Kilometre allowance: ${q.mileage.allowance}`, `Additional kilometre charge: ${money(q.mileage.per_km)}/km`,
      `Promo code: ${q.promo_code||"None"} — staff must verify eligibility; no discount applied online`, q.pricing_note,
      "", "Customer accepted hire terms and staff confirmation of final price and availability.",
      "Staff booking desk: https://www.jamesblond.co.nz/admin/temporary-bookings",
    ].join("\n"),
  };
}

/** Provider acceptance is persisted; retries use one key and never create another reservation. */
export async function notifyStaff(store:EmailStore,key:string|undefined,send:typeof fetch=fetch,now=Date.now()):Promise<string> {
  const record=await store.load();
  if(record.staff_email_status==="sent"||record.staff_email_id)return "sent";
  if(["cancelled","completed"].includes(record.status))return "not_required";
  if(record.staff_email_status==="manual_review")return "manual_review";
  if(record.staff_email_first_attempt_at && now-Date.parse(record.staff_email_first_attempt_at)>23*3600000){
    await store.mark({staff_email_status:"manual_review",staff_email_error:"Check provider delivery before resending: the safe idempotency window has elapsed."});return "manual_review";
  }
  if(record.staff_email_status==="sending"&&record.staff_email_attempted_at&&now-Date.parse(record.staff_email_attempted_at)<60000)return "sending";
  const at=new Date(now).toISOString();
  if(!await store.claim(record,at))return "sending";
  try {
    if(!key)throw new Error("Staff email service is not configured.");
    const vehicle=await store.vehicle(record.vehicle_id);
    const response=await send("https://api.resend.com/emails",{
      method:"POST",headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json","Idempotency-Key":`website-booking-staff-${record.id}`},
      body:JSON.stringify(staffEmail(record,vehicle)),signal:AbortSignal.timeout(15000),
    });
    if(!response.ok)throw new Error(`Email provider [${response.status}]: ${(await response.text()).slice(0,1500)}`);
    const result=await response.json();
    if(typeof result.id!=="string"||!result.id)throw new Error("Email provider returned no message reference.");
    await store.mark({staff_email_status:"sent",staff_email_id:result.id,staff_email_sent_at:at,staff_email_error:null});
    return "sent";
  }catch(e){
    const message=e instanceof Error?e.message:"Staff email failed.";
    console.error("Staff booking notification failed",record.id,message);
    await store.mark({staff_email_status:"failed",staff_email_error:message});
    return "failed";
  }
}