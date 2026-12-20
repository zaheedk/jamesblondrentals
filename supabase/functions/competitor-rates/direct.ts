// Reads one hire quote from a local competitor's own website, the way their public quote form does.
// Two ordinary page requests per quote, openly identified as ours; nothing here works around a site's protection.
import { addDays, type Sample } from "../_shared/competitor-rates.ts";
import { parseDirect, type DirectSource } from "../_shared/competitor-direct.ts";

const AGENT = "JamesBlondRateCheck/1.0 (+https://www.jamesblond.co.nz; info@jamesblond.co.nz)";
const form = (fields: Record<string, string>) => new URLSearchParams(fields).toString();
const cookies = (res: Response) => res.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");

async function send(url: string, init: RequestInit & { headers?: Record<string, string> } = {}): Promise<Response> {
  const res = await fetch(url, { ...init, headers: { "User-Agent": AGENT, Accept: "text/html,application/json", ...init.headers }, signal: AbortSignal.timeout(30000) });
  if (res.status >= 400) throw new Error(`Competitor site answered ${res.status}`);
  return res;
}

async function carcloudPage(source: DirectSource, depot: string, s: Sample): Promise<string> {
  const stamp = (date: string) => `${date.replace(/-/g, "")}1000`;
  const start = await send(`${source.site}/wp-admin/admin-ajax.php`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form({ action: "ccw_search", pickupDepotId: depot, returnDepotId: depot, driverAge: String(source.age), pickupDate: stamp(s.pickup), returnDate: stamp(addDays(s.pickup, s.days)), vehicleType: "passenger", postId: "8" }) });
  const jar = cookies(start), reply = await start.json().catch(() => null);
  if (!reply?.success) throw new Error(`Quote request refused: ${String(reply?.message || "no reason given").slice(0, 200)}`);
  return (await send(`${source.site}/?step=search-results`, { headers: { Cookie: jar } })).text();
}

async function omegaPage(source: DirectSource, depot: string, s: Sample): Promise<string> {
  const nz = (date: string) => date.split("-").reverse().join("/");
  const start = await send(`${source.site}/home/QuoteForm/`, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form({ PickupFrom: depot, PickupDate: nz(s.pickup), PickupTime: "1000", DropoffTo: depot, DropoffDate: nz(addDays(s.pickup, s.days)), DropoffTime: "1000", Age: String(source.age), PromoCode: "", SpecialText: "", Iframe: "0", ATA: "no", action_SubmitQuoteForm: "Search" }) });
  await start.body?.cancel();
  return (await send(`${source.site}/book/stepone/`, { headers: { Cookie: cookies(start) } })).text();
}

export async function readDirect(source: DirectSource, market: string, sample: Sample) {
  const depot = source.depots[market];
  if (!depot) throw new Error(`${source.name} has no branch for ${market}`);
  return parseDirect(source, await (source.kind === "omega" ? omegaPage : carcloudPage)(source, depot, sample), sample.days);
}
