import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getSession: async () => ({ data: { session: null } }) } } }));
const store = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
const calls: { url: string; body: any }[] = [];
const reply = (data: unknown) => new Response(JSON.stringify(data), { status: 200, headers: { "content-type": "application/json" } });
const token = `${Date.now() + 3600000}.${"a".repeat(64)}`;
vi.stubGlobal("fetch", vi.fn(async (url: string, init: any) => {
  const body = JSON.parse(init.body); calls.push({ url, body });
  if (body.method === "booking") return reply({ status: "OK", results: { reservationref: "REF123ABC", reservationno: 1 }, checkout_token: token });
  return reply({ status: "OK", results: {} });
}));

describe("website RCM checkout routing", () => {
  beforeEach(() => { calls.length = 0; });
  it("sends the booking once to the checkout function, then pays and views that booking with its token", async () => {
    const { rcmApi } = await import("@/lib/api/rcm-api");
    await rcmApi.createBooking({ vehiclecategoryid: 1 } as any);
    await rcmApi.request("POST", "bookinginfo", { method: "bookinginfo", reservationref: "REF123ABC" });
    await rcmApi.createPaymentSession({ method: "createdpspayment", reservationref: "REF123ABC", amount: 50, returnurl: "https://www.jamesblond.co.nz/payment" } as any);
    expect(calls.map(c => c.url.split("/functions/v1/")[1])).toEqual(["rcm-checkout", "rcm-checkout", "rcm-checkout"]);
    expect(calls[0].body).toMatchObject({ method: "booking", body: { vehiclecategoryid: 1 } });
    expect(calls[0].body.token).toBeUndefined();
    expect(calls[1].body.token).toBe(token);
    expect(calls[2].body).toMatchObject({ method: "createdpspayment", token, body: { amount: 50 } });
  });
  it("keeps searches and other bookings' lookups on the read-only proxy", async () => {
    const { rcmApi } = await import("@/lib/api/rcm-api");
    await rcmApi.request("POST", "step2", { pickuplocationid: 1 });
    await rcmApi.request("POST", "bookinginfo", { method: "bookinginfo", reservationref: "SOMEONEELSE" });
    expect(calls.map(c => c.url.split("/functions/v1/")[1])).toEqual(["rcm-proxy", "rcm-proxy"]);
    expect(calls[1].body.token).toBeUndefined();
  });
});
