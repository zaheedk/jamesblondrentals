import { assertEquals } from "jsr:@std/assert@1";
import { cancelRcmBooking, createRcmBooking, jbDailyRate, rcmAfterPaymentAction, rcmCancelReasons } from "./rcm-booking.ts";
import type { RecordValue } from "./broker-jb-policy.ts";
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

const sent:RecordValue[]=[];
const capture=(replies:unknown[])=>{let i=0;return (async(_url:unknown,init?:RequestInit)=>{sent.push(JSON.parse(String(init?.body)));const r=replies[i++];if(r instanceof Error)throw r;return new Response(JSON.stringify(r));}) as typeof fetch;};

Deno.test("cancellation confirms only when RCM says OK",async()=>{
  sent.length=0;
  assertEquals((await cancelRcmBooking("R1",1,capture([{status:"OK",results:{}}]))).result,"cancelled");
  assertEquals(sent[0],{method:"cancelbooking",reservationref:"R1",reasonid:1});
});
Deno.test("RCM rejection leaves the booking standing",async()=>{
  assertEquals((await cancelRcmBooking("R1",1,capture([{status:"ERR",error:"not allowed"}]))).result,"refused");
});
Deno.test("a timeout on the cancellation write is unclear, never retried",async()=>{
  assertEquals((await cancelRcmBooking("R1",1,capture([new Error("timeout")]))).result,"unclear");
});
Deno.test("cancellation needs a reference and a reason before calling RCM",async()=>{
  sent.length=0;
  assertEquals((await cancelRcmBooking("",1,capture([]))).result,"refused");
  assertEquals((await cancelRcmBooking("R1",0,capture([]))).result,"refused");
  assertEquals(sent.length,0);
});
Deno.test("cancellation reasons come back as id/reason pairs",async()=>{
  assertEquals(await rcmCancelReasons(capture([{status:"OK",results:{cancelreasons:[{id:1,reason:"Customer cancelled"},{id:0,reason:"bad"}]}}])),[{id:1,reason:"Customer cancelled"}]);
  assertEquals(await rcmCancelReasons(capture([{status:"ERR",error:"x"}])),[]);
});
Deno.test("live RCM cancellation reasons use a direct results array",async()=>{
  assertEquals(await rcmCancelReasons(capture([{status:"OK",results:[{id:11,reason:"Test Booking"}]}])),[{id:11,reason:"Test Booking"}]);
});

Deno.test("our daily rate is sent to RCM",async()=>{let sent:any;const f=(async(_u:string,i:any)=>{const b=JSON.parse(i.body);if(b.method==="booking")sent=b;return new Response(JSON.stringify(b.method==="booking"?{status:"OK",results:{reservationref:"R",reservationno:"1"}}:step2));}) as typeof fetch;await createRcmBooking({...q,dailyrate:jbDailyRate(214,2)},setup,c,"",f);assertEquals(sent.dailyrate,107);});

Deno.test("one-way route and selected RCM insurance, kilometres and extras are sent with the booking",async()=>{
  sent.length=0;
  const routeSetup={locations:[{id:7,location:"Auckland Airport"},{id:9,location:"Christchurch Airport"}],driverages:[{id:9,driverage:21}]};
  const routeStep2={status:"OK",results:{availablecars:[{vehiclecategory:"Premium Compact SUV",vehiclecategoryid:53,vehiclecategorytypeid:1,available:1}]}};
  const result=await createRcmBooking({branch:"AAP",dropoff_branch:"CAP",pickup:"2027-01-13T10:30",dropoff:"2027-01-20T10:30",age:26,category:"Premium Compact SUV"},routeSetup,c,"",capture([routeStep2,{status:"OK",results:{reservationref:"R1",reservationno:"18348"}}]),{insuranceid:7,extrakmsid:49,optionalfees:[{id:5,qty:2}]});
  assertEquals(result.result,"booked");
  assertEquals(sent[1].pickuplocationid,7);
  assertEquals(sent[1].dropofflocationid,9);
  assertEquals(sent[1].insuranceid,7);
  assertEquals(sent[1].extrakmsid,49);
  assertEquals(sent[1].optionalfees,[{id:5,qty:2}]);
});
Deno.test("a car just verified against RCM books without a second search",async()=>{
  const sent:string[]=[];const f=(async(_u:string,i:any)=>{sent.push(JSON.parse(i.body).method);return new Response(JSON.stringify({status:"OK",results:{reservationref:"R1",reservationno:"123"}}));}) as typeof fetch;
  assertEquals((await createRcmBooking(q,setup,c,"",f,{verifiedCar:{vehiclecategory:"Economy",vehiclecategoryid:5,available:1}})).result,"booked");
  assertEquals(sent,["booking"]);
});
Deno.test("a verified car that is fully booked or a different category is never booked blind",async()=>{
  assertEquals((await createRcmBooking(q,setup,c,"",fake([]),{verifiedCar:{vehiclecategory:"Economy",vehiclecategoryid:5,available:0}})).result,"refused");
  const sent:string[]=[];const f=(async(_u:string,i:any)=>{sent.push(JSON.parse(i.body).method);return new Response(JSON.stringify(sent.length===1?step2:{status:"OK",results:{reservationref:"R1",reservationno:"123"}}));}) as typeof fetch;
  await createRcmBooking(q,setup,c,"",f,{verifiedCar:{vehiclecategory:"Luxury",vehiclecategoryid:9,available:1}});
  assertEquals(sent,["step2","booking"]);
});
