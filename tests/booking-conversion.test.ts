import { test, expect } from "bun:test";
import { bookingConversion, reportCompletedBooking, COMPLETED_BOOKING } from "../src/lib/booking-conversion";

const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };

test("a completed booking reports its actual total in NZD with its booking number", () => {
  expect(bookingConversion({ reference: "35003", total: "412.50" })).toEqual({ send_to: COMPLETED_BOOKING, transaction_id: "35003", value: 412.5, currency: "NZD" });
});

test("an unknown or zero total is reported without any value rather than a placeholder", () => {
  for (const total of [undefined, null, 0, "", "abc", -5]) {
    const payload = bookingConversion({ reference: "35003", total });
    expect(payload.value).toBeUndefined();
    expect(payload.currency).toBeUndefined();
  }
});

test("the same booking is reported once even when the confirmation page is reloaded", () => {
  const calls: unknown[][] = []; const deps = { gtag: (...a: unknown[]) => { calls.push(a); }, store: memory() };
  expect(reportCompletedBooking({ reference: "JB-ABC", total: 200 }, deps)).toBe(true);
  expect(reportCompletedBooking({ reference: "JB-ABC", total: 200 }, deps)).toBe(false);
  expect(reportCompletedBooking({ reference: "JB-XYZ", total: 90 }, deps)).toBe(true);
  expect(calls.map(c => (c[2] as any).transaction_id)).toEqual(["JB-ABC", "JB-XYZ"]);
  expect(calls[0].slice(0, 2)).toEqual(["event", "conversion"]);
});
