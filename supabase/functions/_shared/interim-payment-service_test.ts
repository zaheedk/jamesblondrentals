import { assertEquals } from "jsr:@std/assert@1";
import { syncRcmPayment } from "./interim-payment-service.ts";

Deno.env.set("RCM_API_KEY", "test-key");
Deno.env.set("RCM_API_SECRET", "test-secret");

const setup = {
  locations: [{ id: 1, location: "Hamilton" }],
  driverages: [{ id: 3, driverage: 21 }],
};

function fakeDatabase(state: { paymentStatus: string; reservation: Record<string, unknown> }) {
  return {
    from(table: string) {
      let operation = "select";
      const query: Record<string, unknown> = {};
      const result = () => {
        if (table === "interim_payment_attempts" && operation === "update") {
          return { data: state.paymentStatus === "sending" ? [{ id: "attempt-1" }] : null, error: null };
        }
        return { data: null, error: null };
      };
      query.select = () => query;
      query.update = (values: Record<string, unknown>) => {
        operation = "update";
        if (table === "interim_payment_attempts") state.paymentStatus = String(values.rcm_payment_status);
        if (table === "interim_reservations") state.reservation.quote = values.quote;
        return query;
      };
      query.eq = () => query;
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
  } as any;

  await syncRcmPayment(fakeDatabase(state) as any, attempt, send);

  assertEquals(methods, ["step2", "booking", "confirmpayment"]);
  assertEquals(state.paymentStatus, "recorded");
  assertEquals((state.reservation.quote as any).rcm_booking.reservationno, "19001");
});
