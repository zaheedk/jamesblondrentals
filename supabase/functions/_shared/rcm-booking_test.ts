import { assertEquals } from "jsr:@std/assert@1";
import { createRcmBooking, rcmAfterPaymentAction } from "./rcm-booking.ts";
Deno.env.set("RCM_API_KEY","k");Deno.env.set("RCM_API_SECRET","s");
const setup={locations:[{id:1,location:"Hamilton"}],driverages:[{id:3,driverage:21}]};
const q={branch:"HML",pickup:"2027-01-10T10:00",dropoff:"2027-01-12T10:00",age:30,category:"Economy"};
const c={name:"Jo Bloggs",email:"j@x.nz",phone:"021000000"};
const step2={status:"OK",results:{availablecars:[{vehiclecategory:"Economy",vehiclecategoryid:5,available:1}]}};
const fake=(replies:unknown[])=>{let i=0;return (async()=>{const r=replies[i++];if(r instanceof Error)throw r;return new Response(JSON.stringify(r));}) as typeof fetch;};
Deno.test("confirmed only when RCM returns a reservation",async()=>{
  assertEquals((await createRcmBooking(q,setup,c,"",fake([step2,{status:"OK",results:{reservationref:"R1",reservationno:"123"}}]))).result,"booked");
});
Deno.test("RCM rejection refuses",async()=>{assertEquals((await createRcmBooking(q,setup,c,"",fake([step2,{status:"ERR",error:"x"}]))).result,"refused");});
Deno.test("RCM fully booked refuses",async()=>{assertEquals((await createRcmBooking(q,setup,c,"",fake([{status:"OK",results:{availablecars:[{vehiclecategory:"Economy",available:0}]}}]))).result,"refused");});
Deno.test("RCM down refuses",async()=>{assertEquals((await createRcmBooking(q,setup,c,"",fake([new Error("down")]))).result,"refused");});
Deno.test("timeout on booking write is unclear, not confirmed",async()=>{assertEquals((await createRcmBooking(q,setup,c,"",fake([step2,new Error("timeout")]))).result,"unclear");});
Deno.test("new website booking is created only by the after-payment path",()=>{assertEquals(rcmAfterPaymentAction({rcm_after_payment:true}),"create");});
Deno.test("an existing RCM reservation is reused rather than duplicated",()=>{assertEquals(rcmAfterPaymentAction({rcm_after_payment:true,rcm_booking:{reservationref:"R1"}}),"existing");});
Deno.test("legacy payments never create historical RCM bookings",()=>{assertEquals(rcmAfterPaymentAction({}),"not_applicable");});
Deno.test("an unclear earlier booking write requires staff, never an automatic retry",()=>{assertEquals(rcmAfterPaymentAction({rcm_after_payment:true,rcm_booking_failure:{result:"unclear"}}),"manual");});
