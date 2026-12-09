import { test, expect, mock, beforeEach, afterEach, setSystemTime } from "bun:test";
import { z } from "zod";

beforeEach(() => setSystemTime(new Date('2026-12-01T00:00:00Z')));
afterEach(() => setSystemTime());

let row: any = null;
mock.module("npm:zod@3.23.8", () => ({ z }));
mock.module("npm:zod@3.25.76", () => ({ z }));
mock.module("npm:@supabase/supabase-js@2", () => ({ createClient: () => ({ from: () => {
  let operation = "read";
  let patch: any;
  const query: any = {
    select: () => query,
    eq: () => query,
    insert: (data: any) => { operation = "insert"; patch = data; return query; },
    update: (data: any) => { operation = "update"; patch = data; return query; },
    maybeSingle: async () => ({ data: row, error: null }),
    single: async () => {
      if (operation === "insert") row = { id: "phone-request-id", ...patch };
      return { data: row, error: null };
    },
    then: (resolve: any) => {
      if (operation === "update") Object.assign(row, patch);
      return Promise.resolve({ error: null }).then(resolve);
    },
  };
  return query;
} }) }));

const {
  checkInterimAvailability,
  getInterimQuoteOptions,
  createInterimPhoneQuote,
  checkInterimOrLegacyPhoneBooking,
  interimCategoryId,
  interimRequestId,
  verifiedInterimBooking,
} = await import("../supabase/functions/voice-agent-tools/interim-phone-booking.ts");

const category = "Premium Compact";
const quote = {
  category, vehicle_type: "Car", days: 1, daily_rate: 100, rental: 100, bond: 200,
  count: 2, class2: false, mileage: { allowance: "Unlimited", per_km: 0 },
  insurance: [
    { id: "7", name: "Care Free", daily: 24, total: 24, excess: 500, default: true },
    { id: "8", name: "Easy Rider", daily: 0, total: 0, excess: 2000, default: false },
  ],
  pricing_note: "GST included",
};
const details = {
  request_id: "call-interim-booking",
  first_name: "Test", last_name: "Customer", email: "customer@example.com", phone: "0212345678",
  branch: "Hamilton", pickup_date: "2026-12-06", dropoff_date: "2026-12-07",
  pickup_time: "10:00", dropoff_time: "10:00",
  vehicle_category_id: interimCategoryId(category), driver_age_id: 25,
  confirmed_details: true,
};
const originalDeno = (globalThis as any).Deno;
function setupDeno() {
  (globalThis as any).Deno = { env: { get: (key: string) => ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"].includes(key) ? "test-only" : undefined } };
}

test("Sarah searches the interim fleet with the confirmed branch, dates and actual age", async () => {
  const bodies: any[] = [];
  const result = await checkInterimAvailability({ ...details, driver_age: 56, vehicle_type: "car" }, async (body) => {
    bodies.push(body);
    return { results: [quote], messages: ["Passenger vehicles have a 3-day minimum hire from 22 December to 4 January."] };
  });
  expect(bodies).toEqual([{ action: "search", search: { branch: "HML", pickup: "2026-12-06T10:00", dropoff: "2026-12-07T10:00", age: 56, group: "All" } }]);
  expect(result.vehicles_found).toBe(1);
  expect(result.vehicles[0].vehicle_category_id).toBe(details.vehicle_category_id);
  expect(result.driver_age_id_used).toBe(56);
  expect(result.minimum_hire_restriction.minimum_days).toBe(3);
});

test("Sarah does not turn a same-branch result into a one-way booking", async () => {
  let calls = 0;
  const result = await checkInterimAvailability({ ...details, dropoff_branch: "Auckland Airport" }, async () => { calls++; return {}; });
  expect(result.error).toContain("same branch");
  expect(calls).toBe(0);
});

test("insurance is cheapest first and unsupported extras are never invented", async () => {
  const result = await getInterimQuoteOptions(details, async () => ({ results: [quote] }));
  expect(result.insurance_options.map((i: any) => i.insurance_id)).toEqual([8, 7]);
  expect(result.extras).toEqual([]);
});

test("phone booking is idempotent, emails a device-independent link and verifies payment before confirmation", async () => {
  setupDeno();
  row = null;
  const bodies: any[] = [];
  const emails = { checkout: 0, confirmation: 0 };
  let checkoutText = "";
  let paid = false;
  const reference = "JB-ABCDEFGHIJKL";
  const paymentInfo = () => ({
    reference, booking_number: '04001', status: paid ? "accepted" : "pending_review", payment_status: paid ? "deposit_paid" : "unpaid",
    amount_paid: paid ? 50 : 0, total: 100, branch: "HML",
    quote: { ...quote, pickup: "2026-12-06T10:00", dropoff: "2026-12-07T10:00", selected_insurance: quote.insurance[1] },
  });
  const call = async (body: any) => {
    bodies.push(body);
    if (body.action === "search") return { results: [quote] };
    if (body.action === "reserve") return { reference, status: "pending_review", quote: { estimated_total: 100 } };
    if (body.action === "payment_info") return paymentInfo();
    if (body.action === "payment_verify") return { confirmed: paid, payment_status: paid ? "deposit_paid" : "unpaid", amount_paid: paid ? 50 : 0, provider_status: paid ? "SUCCEEDED" : "NOT_STARTED" };
    throw new Error(`Unexpected ${body.action}`);
  };
  const mail = async (_to: string, subject: string, text: string) => {
    if (subject.includes("confirmation")) emails.confirmation++;
    else { emails.checkout++; checkoutText = text; }
    return `email-${emails.checkout + emails.confirmation}`;
  };
  try {
    const created = await createInterimPhoneQuote(details, call, mail);
    expect(created).toMatchObject({ success: true, reservation_number: reference, booking_confirmed: false });
    expect(bodies.filter((b) => b.action === "reserve")).toHaveLength(1);
    const reserve = bodies.find((b) => b.action === "reserve");
    expect(reserve.consent).toBe(true);
    expect(reserve.insurance_id).toBe("8");
    expect(reserve.request_id).toBe(await interimRequestId(details.request_id));
    expect(checkoutText).toContain('Booking number: 04001');
    expect(checkoutText).not.toContain(`Booking reference: ${reference}`);
    expect(checkoutText).toContain(`/temporary-booking?reference=${reference}&request=${reserve.request_id}`);

    await createInterimPhoneQuote(details, call, mail);
    expect(bodies.filter((b) => b.action === "reserve")).toHaveLength(1);
    expect(emails.checkout).toBe(1);

    expect(await checkInterimOrLegacyPhoneBooking({ request_id: details.request_id }, async () => { throw new Error("RCM must not be called"); }, call, mail)).toMatchObject({ booking_confirmed: false });
    expect(emails.confirmation).toBe(0);
    paid = true;
    expect(await checkInterimOrLegacyPhoneBooking({ request_id: details.request_id }, async () => { throw new Error("RCM must not be called"); }, call, mail)).toMatchObject({ booking_confirmed: true, payment_verified: true, confirmation_email_sent: true });
    expect(emails.confirmation).toBe(1);
    await checkInterimOrLegacyPhoneBooking({ request_id: details.request_id }, async () => { throw new Error("RCM must not be called"); }, call, mail);
    expect(emails.confirmation).toBe(1);
  } finally {
    (globalThis as any).Deno = originalDeno;
  }
});

test("only an accepted reservation with independently verified payment confirms", () => {
  expect(verifiedInterimBooking({ status: "accepted", payment_status: "deposit_paid", amount_paid: 50 }, { confirmed: true, payment_status: "deposit_paid", amount_paid: 50 })).toBe(true);
  expect(verifiedInterimBooking({ status: "pending_review", payment_status: "deposit_paid", amount_paid: 50 }, { confirmed: true, payment_status: "deposit_paid", amount_paid: 50 })).toBe(false);
  expect(verifiedInterimBooking({ status: "accepted", payment_status: "unpaid", amount_paid: 0 }, { confirmed: true, payment_status: "unpaid", amount_paid: 0 })).toBe(false);
});
