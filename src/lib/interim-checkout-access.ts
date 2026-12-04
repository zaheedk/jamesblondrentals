export type InterimCheckoutAccess = { reference: string; requestId: string };

const REFERENCE = /^JB-[A-Z0-9]{12}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** The emailed reference + unguessable request id are the same credentials used by the website checkout. */
export function readInterimCheckoutAccess(
  params: { get(name: string): string | null },
  saved: unknown,
): InterimCheckoutAccess | undefined {
  const reference = params.get("reference") || "";
  if (!REFERENCE.test(reference)) return undefined;
  const fromUrl = params.get("request") || "";
  if (UUID.test(fromUrl)) return { reference, requestId: fromUrl };
  if (typeof saved === "object" && saved !== null) {
    const candidate = saved as { reference?: unknown; requestId?: unknown };
    if (candidate.reference === reference && typeof candidate.requestId === "string" && UUID.test(candidate.requestId)) {
      return { reference, requestId: candidate.requestId };
    }
  }
  return undefined;
}

export function interimCheckoutUrl(origin: string, access: InterimCheckoutAccess): string {
  const url = new URL("/temporary-booking", origin);
  url.searchParams.set("reference", access.reference);
  url.searchParams.set("request", access.requestId);
  return url.toString();
}
