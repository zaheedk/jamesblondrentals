import { test, expect } from "bun:test";
import { checkoutProviderEnabled, DEFAULT_CHECKOUT_PROVIDER } from "../src/lib/checkout-provider-policy";

test("Windcave is disabled while Airwallex remains available", () => {
  expect(checkoutProviderEnabled("windcave")).toBe(false);
  expect(checkoutProviderEnabled("airwallex")).toBe(true);
  expect(DEFAULT_CHECKOUT_PROVIDER).toBe("airwallex");
});