import { test, expect, mock } from "bun:test";
import { z } from "zod";

mock.module("npm:zod@3.23.8", () => ({ z }));
let localRows: any[] = [];
mock.module("npm:@supabase/supabase-js@2", () => ({ createClient: () => ({ from: () => {
  const query: any = {
    select: () => query, ilike: () => query, not: () => query, gte: () => query, order: () => query,
    limit: async () => ({ data: localRows, error: null }),
  };
  return query;
} }) }));
const { checkBookingByNumber, findBooking, findRcmBooking } = await import("../supabase/functions/voice-agent-tools/booking-lookup.ts");

const response = (overrides: Record<string, unknown> = {}) => ({
  status: "OK",
  results: {
    bookinginfo: [{
      reservationstatus: "Reservation", isquotation: false, isonrequest: false,
      payment: 260, totalcost: 260, vehiclecategory: "2 Ton Box 16-18m3",
      pickupdate: "25/10/2026", pickuptime: "09:00", pickuplocationname: "Hamilton",
      dropoffdate: "27/10/2026", dropofftime: "09:00", dropofflocationname: "Hamilton",
      ...overrides,
    }],
    customerinfo: [{ firstname: "Zahid", lastname: "Khan", email: "zahid@example.com", mobile: "0275353037", phone: "" }],
  },
});
const ask = { reservation_number: "33669", last_name: "Khan", phone: "+64 27 535 3037" };

test("verified caller gets status, vehicle, dates and amounts", async () => {
  const r: any = await checkBookingByNumber(ask, async () => response());
  expect(r.found).toBe(true);
  expect(r.vehicle).toBe("2 Ton Box 16-18m3");
  expect(r.balance_nzd).toBe(0);
});

test("personal fields never reach the model", async () => {
  const text = JSON.stringify(await checkBookingByNumber(ask, async () => response()));
  for (const s of ["Zahid", "zahid@example.com", "0275353037"]) expect(text).not.toContain(s);
});

test("a phone number that doesn't match the booking reveals nothing", async () => {
  const r: any = await checkBookingByNumber({ ...ask, phone: "021 111 2222" }, async () => response());
  expect(r.found).toBeUndefined();
  expect(JSON.stringify(r)).not.toContain("2 Ton Box");
});

test("number, surname and phone are all required", async () => {
  let called = false;
  const r: any = await checkBookingByNumber({ reservation_number: "33669" }, async () => { called = true; return response(); });
  expect(r.error).toBeTruthy();
  expect(called).toBe(false);
});

test("unpaid quotation is flagged as quote only", async () => {
  const r: any = await checkBookingByNumber(ask, async () => response({ isquotation: true, payment: 0 }));
  expect(r.is_quote_only).toBe(true);
});


test("RCM fallback finds and verifies a non-website booking", async () => {
  const calls: { method: string; payload: any }[] = [];
  const agent = async (method: string, payload: any) => {
    calls.push({ method, payload });
    return { status: "OK", results: { agentbookings: [{ reservationref: "RCM-REF", reservationno: 34567, pickupdate: "28/12/2026" }] } };
  };
  const rcm = async (method: string, payload: any) => {
    calls.push({ method, payload });
    return { status: "OK", results: {
      bookinginfo: [{ reservationno: 34567, pickupdate: "28/12/2026" }],
      customerinfo: [{ lastname: "Stewart", mobile: "0272934615" }],
    } };
  };
  const r: any = await findRcmBooking({ last_name: "Stewart", phone: "027 293 4615", pickup_date: "2026-12-28" }, rcm, agent);
  expect(r).toMatchObject({ found: true, reservation_number: "34567" });
  expect(calls[0]).toEqual({ method: "agentbookings", payload: { startdate: "28/12/2026", enddate: "29/12/2026" } });
  expect(calls[1]).toEqual({ method: "bookinginfo", payload: { reservationref: "RCM-REF" } });
  expect(JSON.stringify(r)).not.toContain("0272934615");
});

test("RCM fallback rejects a candidate whose phone does not match", async () => {
  const agent = async () => ({ status: "OK", results: [{ reservationref: "RCM-REF", reservationno: 34567, pickupdate: "28/12/2026" }] });
  const rcm = async () => ({ status: "OK", results: {
    bookinginfo: [{ reservationno: 34567, pickupdate: "28/12/2026" }],
    customerinfo: [{ lastname: "Stewart", mobile: "0211111111" }],
  } });
  const r: any = await findRcmBooking({ last_name: "Stewart", phone: "0272934615", pickup_date: "2026-12-28" }, rcm, agent);
  expect(r.found).toBe(false);
  expect(r.reservation_number).toBeUndefined();
});

test("RCM list failure is not reported as a missing booking", async () => {
  let detailsCalled = false;
  const r: any = await findRcmBooking(
    { last_name: "Stewart", phone: "0272934615", pickup_date: "2026-12-28" },
    async () => { detailsCalled = true; return {}; },
    async () => ({ status: "ERR", error: "agent access denied" }),
  );
  expect(r.error).toBeTruthy();
  expect(r.found).toBeUndefined();
  expect(detailsCalled).toBe(false);
});


test("find_booking asks for a pickup date before the RCM fallback", async () => {
  const originalDeno = (globalThis as any).Deno;
  (globalThis as any).Deno = { env: { get: (key: string) => key === "SUPABASE_URL" ? "https://test.invalid" : "test-only" } };
  localRows = [];
  try {
    const r: any = await findBooking(
      { last_name: "Stewart", phone: "0272934615" },
      async () => { throw new Error("RCM must not be called before the pickup date is known"); },
      async () => ({ status: "OK", results: [] }),
    );
    expect(r).toMatchObject({ found: false, needs_pickup_date: true });
  } finally {
    (globalThis as any).Deno = originalDeno;
  }
});
