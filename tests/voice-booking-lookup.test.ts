import { test, expect, mock } from "bun:test";
import { z } from "zod";

mock.module("npm:zod@3.23.8", () => ({ z }));
let localRows: any[] = [];
let importedRows: any[] = [];
let importedError: any = null;
mock.module("npm:@supabase/supabase-js@2", () => ({ createClient: () => ({ from: (table: string) => {
  const query: any = {
    select: () => query, ilike: () => query, not: () => query, like: () => query, gte: () => query, order: () => query,
    range: async (from: number, to: number) => ({ data: (table === "booking_reservations" ? importedRows : localRows).slice(from, to + 1), error: table === "booking_reservations" ? importedError : null }),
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

async function withImported(rows: any[], run: () => Promise<void>) {
  const originalDeno = (globalThis as any).Deno;
  (globalThis as any).Deno = { env: { get: (key: string) => key === "SUPABASE_URL" ? "https://test.invalid" : "test-only" } };
  localRows = []; importedRows = rows;
  try { await run(); } finally { importedRows = []; importedError = null; (globalThis as any).Deno = originalDeno; }
}
const imported = { reservation_no: "#34950", customer_phone: "0272914615", customer_mobile: "", pickup_at: "2026-12-27T20:00:00Z" };
const liveImported = (customer: any = { lastname: "Stewart", phone: "0272914615" }, date = "28/Dec/2026") => ({ status: "OK", results: {
  bookinginfo: [{ reservationno: 34950, pickupdate: date }], customerinfo: [customer],
} });

test("uploaded RCM booking is found without agent credentials and uses NZ pickup date", async () => {
  await withImported([imported], async () => {
    const calls: any[] = [];
    const r: any = await findBooking({ last_name: "Stewart", phone: "+64 27 291 4615", pickup_date: "2026-12-28" }, async (method, payload) => { calls.push({ method, payload }); return liveImported(); });
    expect(r).toMatchObject({ found: true, reservation_number: "34950" });
    expect(calls).toEqual([{ method: "bookinginfo", payload: { reservationno: "34950", lastname: "Stewart" } }]);
    expect(JSON.stringify(r)).not.toContain("0272914615");
  });
});
test("uploaded mobile matches and lookup pages beyond the first 200 records", async () => {
  await withImported([...Array.from({ length: 200 }, (_, i) => ({ ...imported, reservation_no: `#${40000+i}`, customer_phone: "0211111111" })), { ...imported, customer_phone: "", customer_mobile: "+64272914615" }], async () => {
    const r: any = await findBooking({ last_name: "Stewart", phone: "0272914615" }, async () => liveImported());
    expect(r).toMatchObject({ found: true, reservation_number: "34950" });
  });
});
test("one digit wrong in uploaded phone never reveals a number", async () => {
  await withImported([imported], async () => {
    let called = false;
    const r: any = await findBooking({ last_name: "Stewart", phone: "0272934615" }, async () => { called = true; return liveImported(); });
    expect(called).toBe(false); expect(r.reservation_number).toBeUndefined();
  });
});
for (const [name, customer, date] of [
  ["phone changed in live RCM", { lastname: "Stewart", phone: "0211111111" }, "28/12/2026"],
  ["surname differs in live RCM", { lastname: "Other", phone: "0272914615" }, "28/12/2026"],
  ["pickup differs in live RCM", { lastname: "Stewart", phone: "0272914615" }, "29/12/2026"],
] as const) test(`uploaded candidate rejected when ${name}`, async () => {
  await withImported([imported], async () => {
    const r: any = await findBooking({ last_name: "Stewart", phone: "0272914615", pickup_date: "2026-12-28" }, async () => liveImported(customer, date));
    expect(r.found).toBe(false); expect(r.reservation_number).toBeUndefined();
  });
});
test("multiple uploaded hire dates ask for pickup date without sharing numbers", async () => {
  await withImported([imported, { ...imported, reservation_no: "#34506", pickup_at: "2026-12-04T20:00:00Z" }], async () => {
    const r: any = await findBooking({ last_name: "Stewart", phone: "0272914615" }, async () => { throw new Error("Should ask first"); });
    expect(r).toMatchObject({ found: false, multiple: true }); expect(r.reservation_number).toBeUndefined();
  });
});
test("import query failure is not called no matching booking", async () => {
  await withImported([], async () => {
    importedError = { message: "unavailable" };
    const r: any = await findBooking({ last_name: "Stewart", phone: "0272914615" }, async () => liveImported());
    expect(r.error).toBeTruthy(); expect(r.found).toBeUndefined();
  });
});
