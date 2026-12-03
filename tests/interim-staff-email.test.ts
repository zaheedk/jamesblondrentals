import { test, expect } from "bun:test";
import { notifyStaff, staffEmail, type StaffReservation, type EmailStore } from "../supabase/functions/interim-bookings/staff-email";
import { bookingStaffRecipients } from "../supabase/functions/_shared/booking-staff-recipients";

const now=Date.parse("2026-12-03T21:20:00Z");
const reservation=():StaffReservation=>({id:"test-id",reference:"JB-TEST",vehicle_id:"test-vehicle",branch:"AKL",starts_at:"2026-12-07T21:00:00Z",ends_at:"2026-12-08T21:00:00Z",customer_name:"Synthetic booking test — DO NOT PROCESS",customer_email:"booking-test@example.com",customer_phone:"099999999",driver_age:26,status:"pending_review",staff_email_status:"pending",staff_email_id:null,staff_email_first_attempt_at:null,staff_email_attempted_at:null,quote:{category:"Premium Compact",days:1,daily_rate:100,rental:100,estimated_total:114,bond:200,selected_insurance:{name:"Test cover",daily:14,total:14,excess:2000},mileage:{allowance:"Unlimited",per_km:0},pricing_note:"Final price needs staff review."}});
function storage(record:StaffReservation):EmailStore{return {load:async()=>record,claim:async(r,at)=>{if(record.staff_email_status!==r.staff_email_status)return false;Object.assign(record,{staff_email_status:"sending",staff_email_first_attempt_at:r.staff_email_first_attempt_at||at,staff_email_attempted_at:at});return true;},mark:async update=>{Object.assign(record,update);},vehicle:async()=>({registration:"SYNTHETIC",model:"Test model"})};}
test("every staff booking notification goes to info, Christchurch and Wellington",()=>{
  const expected=["info@jamesblond.co.nz","christchurch@jamesblond.co.nz","wellington@jamesblond.co.nz"];
  expect(bookingStaffRecipients()).toEqual(expected);
  const email=staffEmail(reservation(),{registration:"SYNTHETIC",model:"Test model"});
  expect(email.to).toEqual(expected);
  expect(email.reply_to).toBe("booking-test@example.com");
});
test("a repeated reservation only sends the staff email once",async()=>{
  const record=reservation();const store=storage(record);let sends=0;
  const send=(async()=>{sends++;return Response.json({id:"email-1"});}) as typeof fetch;
  expect(await notifyStaff(store,"test-key",send,now)).toBe("sent");
  expect(await notifyStaff(store,"test-key",send,now+1000)).toBe("sent");
  expect(sends).toBe(1);expect(record.staff_email_id).toBe("email-1");
});
test("failed staff sends preserve the reservation and reuse the same idempotency key",async()=>{
  const record=reservation();const store=storage(record);const keys:string[]=[];let attempts=0;
  const send=(async(_url,options)=>{keys.push(new Headers(options?.headers).get("Idempotency-Key")||"");attempts++;return attempts===1?new Response("Service unavailable",{status:503}):Response.json({id:"email-2"});}) as typeof fetch;
  expect(await notifyStaff(store,"test-key",send,now)).toBe("failed");
  expect(record.reference).toBe("JB-TEST");expect(record.status).toBe("pending_review");
  expect(await notifyStaff(store,"test-key",send,now+2000)).toBe("sent");
  expect(keys).toEqual(["website-booking-staff-test-id","website-booking-staff-test-id"]);
});
test("ambiguous email sends are not replayed outside the safe idempotency window",async()=>{
  const record=reservation();record.staff_email_status="failed";record.staff_email_first_attempt_at=new Date(now-24*3600000).toISOString();
  let sends=0;const send=(async()=>{sends++;return Response.json({id:"duplicate"});}) as typeof fetch;
  expect(await notifyStaff(storage(record),"test-key",send,now)).toBe("manual_review");expect(sends).toBe(0);
});
test("cancelled reservations never send new booking alerts",async()=>{
  const record=reservation();record.status="cancelled";let sends=0;
  const send=(async()=>{sends++;return Response.json({id:"email"});}) as typeof fetch;
  expect(await notifyStaff(storage(record),"test-key",send,now)).toBe("not_required");expect(sends).toBe(0);
});