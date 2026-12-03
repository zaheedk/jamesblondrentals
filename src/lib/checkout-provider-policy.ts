// Windcave is paused; retain its existing checkout control and handler.
export const WINDCAVE_ENABLED = false;
export const DEFAULT_CHECKOUT_PROVIDER = "airwallex" as const;
export function checkoutProviderEnabled(provider: "windcave" | "airwallex") {
  return provider === "airwallex" || WINDCAVE_ENABLED;
}