import { test, expect } from "bun:test";
import { interimCheckoutUrl, readInterimCheckoutAccess } from "../src/lib/interim-checkout-access";

const reference = "JB-ABCDEFGHIJKL";
const requestId = "123e4567-e89b-42d3-a456-426614174000";

test("an emailed checkout link opens on a device with no saved browser session", () => {
  const params = new URLSearchParams({ reference, request: requestId });
  expect(readInterimCheckoutAccess(params, null)).toEqual({ reference, requestId });
});

test("checkout access rejects malformed or mismatched credentials", () => {
  expect(readInterimCheckoutAccess(new URLSearchParams({ reference, request: "not-a-uuid" }), null)).toBeUndefined();
  expect(readInterimCheckoutAccess(new URLSearchParams({ reference }), { reference: "JB-OTHEROTHER", requestId })).toBeUndefined();
});

test("the checkout URL carries both required reservation credentials", () => {
  const url = new URL(interimCheckoutUrl("https://www.jamesblond.co.nz", { reference, requestId }));
  expect(url.pathname).toBe("/temporary-booking");
  expect(url.searchParams.get("reference")).toBe(reference);
  expect(url.searchParams.get("request")).toBe(requestId);
});
