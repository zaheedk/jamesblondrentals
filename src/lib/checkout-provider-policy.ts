// Card payments use Windcave; only Klarna (four instalments) uses Airwallex.
export const WINDCAVE_ENABLED = true;
export const DEFAULT_CHECKOUT_PROVIDER = "windcave" as const;
export function checkoutProviderEnabled(provider: "windcave" | "airwallex") {
  return provider === "airwallex" || WINDCAVE_ENABLED;
}