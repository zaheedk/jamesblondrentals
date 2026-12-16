import { assertEquals } from "jsr:@std/assert@1";
import { syncWindcaveRcm } from "./windcave-checkout.ts";
import { notifyPaidStaff, syncRcmPayment } from "./interim-payment-service.ts";

Deno.test("routine staff payment emails and retries stay disabled without fetching or claiming records", async () => {
  const db = { from() { throw new Error("Disabled notifications must not access records"); } };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (() => { throw new Error("Disabled notifications must not send emails"); }) as typeof fetch;
  try {
    for (const payment_method of ["card", "klarna"] as const) {
      for (const notification_status of ["pending", "failed", "sending", "sent"]) {
        const attempt = { status: "succeeded", payment_method, notification_status };
        assertEquals(await notifyPaidStaff(db as any, attempt), "disabled");
        assertEquals(await notifyPaidStaff(db as any, attempt), "disabled");
      }
    }
  } finally { globalThis.fetch = originalFetch; }
});

Deno.env.set("RCM_API_KEY", "test-key");
Deno.env.set("RCM_API_SECRET", "test-secret");

const setup = {
  locations: [{ id: 1, location: "Hamilton" }],
  driverages: [{ id: 3, driverage: 21 }],
};

function fakeDatabase(state: { paymentStatus: string; reservation: Record<string, unknown> },paymentTable="interim_payment_attempts") {
  return {
    from(table: string) {
      let operation = "select", patch:Record<string,unknown>={},filters:Record<string,unknown>={};
      const query: Record<string, unknown> = {};
      const result = () => {
        if (operation === "update") {
          if (table === paymentTable) {
            if(filters.rcm_payment_status!==undefined && filters.rcm_payment_status!==state.paymentStatus)return {data:[],error:null};
            state.paymentStatus=String(patch.rcm_payment_status);
          }
          if(table === "interim_reservations") {
            const quote=state.reservation.quote as Record<string,unknown>;
            for(const [k,v] of Object.entries(filters))if(k.startsWith("quote->")&&(quote[k.slice(7)]??null)!==v)return {data:[],error:null};
            state.reservation.quote=patch.quote;
          }
          return {data:[{id:"attempt-1"}],error:null};
        }
        return { data: null, error: null };
      };
      query.select = () => query;
      query.update = (values: Record<string, unknown>) => {operation="update";patch=values;return query;};
      query.eq = (key:string,value:unknown) => {filters[key]=value;return query;};
      query.is = (key:string,value:unknown) => {filters[key]=value;return query;};
      query.single = async () => ({ data: state.reservation, error: null });
      query.maybeSingle = async () => ({ data: { response: { results: setup } }, error: null });
      query.then = (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => Promise.resolve(result()).then(resolve, reject);
      return query;
    },
  };
}

Deno.test("verified payment creates one RCM booking then records its payment", async () => {
  const state = {
    paymentStatus: "pending",
    reservation: {
      reference: "JB-TEST",
      customer_name: "Jo Bloggs",
      customer_email: "jo@example.com",
      customer_phone: "021000000",
      driver_age: 30,
      quote: {
        rcm_after_payment: true,
        branch: "HML",
        pickup: "2027-01-10T10:00",
        dropoff: "2027-01-12T10:00",
        category: "Economy",
        selected_insurance: { name: "Basic" },
        selected_extras: [],
        estimated_total: 200,
      },
    } as Record<string, unknown>,
  };
  const methods: string[] = [];
  const send = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    const payload = JSON.parse(String(init?.body));
    methods.push(payload.method);
    if (payload.method === "step2") return new Response(JSON.stringify({ status: "OK", results: { availablecars: [{ vehiclecategory: "Economy", vehiclecategoryid: 5, available: 1 }] } }));
    if (payload.method === "booking") return new Response(JSON.stringify({ status: "OK", results: { reservationref: "R1", reservationno: "19001" } }));
    if (payload.method === "confirmpayment") return new Response(JSON.stringify({ status: "OK", results: {} }));
    throw new Error(`Unexpected RCM method ${payload.method}`);
  }) as typeof fetch;
  const attempt = {
    id: "attempt-1",
    reservation_id: "reservation-1",
    payment_type: "deposit",
    payment_method: "card",
    amount: 50,
    intent_id: "intent-1",
    rcm_payment_status: "pending",
    status:"succeeded",
  } as any;

  await syncRcmPayment(fakeDatabase(state) as any, attempt, send);
  await syncRcmPayment(fakeDatabase(state) as any, attempt, send);

  assertEquals(methods, ["step2", "booking", "confirmpayment"]);
  assertEquals(state.paymentStatus, "recorded");
  assertEquals((state.reservation.quote as any).rcm_booking.reservationno, "19001");
});

Deno.test("verified Windcave card settlement uses its own persistent claim and exact payment reference", async () => {
  const state={paymentStatus:"pending",reservation:{reference:"JB-TEST",driver_age:30,quote:{rcm_after_payment:true,rcm_booking:{reservationref:"R1",reservationno:"19001"}}} as Record<string,unknown>};
  const payloads:any[]=[];
  const send=(async (_url:any,init:any)=>{payloads.push(JSON.parse(init.body));return new Response(JSON.stringify({status:"OK",results:{}}));}) as typeof fetch;
  const op={id:"card-1",kind:"checkout",interim_id:"reservation-1",status:"succeeded",amount:50,provider_reference:"ABCDEF1234567890",reason:"deposit",rcm_payment_status:"pending"};
  await syncWindcaveRcm(fakeDatabase(state,"booking_payment_operations") as any,op,send);
  await syncWindcaveRcm(fakeDatabase(state,"booking_payment_operations") as any,op,send);
  assertEquals(payloads.length,1);assertEquals(payloads[0].method,"confirmpayment");assertEquals(payloads[0].amount,50);assertEquals(payloads[0].paytype,"Windcave");assertEquals(payloads[0].transactid,op.provider_reference);assertEquals(state.paymentStatus,"recorded");
});
Deno.test("unverified Windcave settlements never write to RCM",async()=>{
  const send=(async()=>{throw new Error("RCM must not be called");}) as typeof fetch;
  await syncWindcaveRcm({} as any,{status:"ready",kind:"checkout",interim_id:"r"},send);
});

Deno.test("failed RCM writes re-enter only the refund claim after a transient claim failure",async()=>{
  let claims=0,external=0;
  const db:any={from:()=>({select(){return this;},eq(){return this;},single:async()=>({data:{quote:{rcm_after_payment:true,rcm_booking_failure:{reason:"RCM refused"}}},error:null})}),rpc:async()=>{claims++;return claims===1?{error:{message:"Temporary database error"}}:{data:{created:false},error:null};}};
  const attempt:any={id:"p1",reservation_id:"r1",status:"succeeded",rcm_payment_status:"failed",amount:50,payment_method:"card",provider:"windcave"};
  const send=(async()=>{external++;throw new Error("RCM must not be retried");}) as typeof fetch;
  let failed=false;try{await syncRcmPayment(db,attempt,send);}catch{failed=true;}
  assertEquals(failed,true);await syncRcmPayment(db,attempt,send);assertEquals(claims,2);assertEquals(external,0);
});
