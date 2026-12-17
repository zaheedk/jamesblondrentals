import { describe, expect, it } from "vitest";
import { allowedReturnUrl, bookingPayload, claimId, paymentAmount, signToken, verifyToken } from "../supabase/functions/_shared/rcm-checkout-policy";

const booking = { method: "booking", vehiclecategoryid: 12, pickupdate: "19/12/2026", bookingtype: 2, optionalfees: [{ id: "7", qty: 1 }], customer: { firstname: "Ann", lastname: "Lee", email: "ann@example.com", mobile: "0211234567" } };
describe("RCM website checkout policy", () => {
  it("passes a normal website booking and drops the caller's method", () => {
    const out = bookingPayload(booking)!;
    expect(out).toMatchObject({ vehiclecategoryid: 12, bookingtype: 2, optionalfees: [{ id: 7, qty: 1 }] });
    expect(out).not.toHaveProperty("method");
  });
  it.each([
    { ...booking, apiKey: "x" }, { ...booking, signature: "x" }, { ...booking, nested: { method: "cancelbooking" } },
    { ...booking, optionalfees: [{ id: 7, qty: 1, method: "x" }] }, { ...booking, optionalfees: [{ id: 7, qty: 0 }] },
    { ...booking, customer: { email: "ann@example.com", extra: { a: 1 } } }, { ...booking, customer: { firstname: "Ann" } },
    { ...booking, bookingtype: 3 }, { ...booking, remark: "x".repeat(501) }, null, [booking],
  ])("refuses anything that is not a plain booking: %#", input => expect(bookingPayload(input)).toBeNull());
  it("only returns customers to our own payment page", () => {
    expect(allowedReturnUrl("https://www.jamesblond.co.nz/payment")).toBe("https://www.jamesblond.co.nz/payment");
    for (const bad of ["https://evil.example/payment", "https://www.jamesblond.co.nz/other", "https://www.jamesblond.co.nz.evil.com/payment", "javascript:alert(1)", "https://www.jamesblond.co.nz/payment?next=x"]) expect(allowedReturnUrl(bad)).toBeNull();
  });
  it("accepts only sensible payment amounts", () => {
    expect(paymentAmount("50")).toBe(50); expect(paymentAmount(312.5)).toBe(312.5);
    for (const bad of [0, -5, 20001, "1e3", "abc", null, NaN]) expect(paymentAmount(bad)).toBeNull();
  });
  it("a checkout token opens only its own reservation and expires", async () => {
    const now = 1_800_000_000_000, token = await signToken("secret", "REF123ABC", now);
    expect(await verifyToken("secret", "REF123ABC", token, now + 1000)).toBe(true);
    expect(await verifyToken("secret", "OTHER12345", token, now + 1000)).toBe(false);
    expect(await verifyToken("other-secret", "REF123ABC", token, now + 1000)).toBe(false);
    expect(await verifyToken("secret", "REF123ABC", token, now + 7 * 3600000)).toBe(false);
    expect(await verifyToken("secret", "REF123ABC", "", now)).toBe(false);
  });
  it("gives one stable claim per Windcave transaction", async () => {
    const a = await claimId("REF123ABC", "TXN1");
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(await claimId("REF123ABC", "TXN1")).toBe(a);
    expect(await claimId("REF123ABC", "TXN2")).not.toBe(a);
  });
});
