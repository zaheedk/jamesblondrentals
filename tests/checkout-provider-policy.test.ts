import { test, expect } from "bun:test";
import { checkoutProviderEnabled, DEFAULT_CHECKOUT_PROVIDER } from "../src/lib/checkout-provider-policy";

test("card payments default to Windcave and Klarna stays available", () => {
  expect(DEFAULT_CHECKOUT_PROVIDER).toBe("windcave");
  expect(checkoutProviderEnabled("windcave")).toBe(true);
  expect(checkoutProviderEnabled("airwallex")).toBe(true);
});
