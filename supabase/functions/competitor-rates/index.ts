// Collects competitor prices for the staff Competitor rates screen. Called by rate staff ("Check prices now")
// or by the morning schedule; each call prices a few hires so it always answers well inside the time limit.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { comparableOffers, parseOffers, planSamples, searchUrl, watchInScope, type Band, type Sample, type Season } from "../_shared/competitor-rates.ts";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
// Staff may check one vehicle group, one location, or every location they manage; the schedule checks them all.
const Body = z.object({ action: z.literal("collect"), location_id: z.string().uuid().optional(), market: z.string().regex(/^[A-Z]{3}$/).optional(), car_group: z.string().regex(/^[a-z]{0,20}$/).optional() }).strict();
const BATCH = 6;
const nzToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Pacific/Auckland" }).format(new Date());
// deno-lint-ignore no-explicit-any
type Db = any;
const rows = <T>(r: { data: T | null; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data as T; };

async function readPage(url: string): Promise<string> {
  const key = Deno.env.get("FIRECRAWL_API_KEY");
  if (!key) throw new Error("FIRECRAWL_API_KEY is not configured");
  const res = await fetch("https://api.firecrawl.dev/v2/scrape", {
    method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, signal: AbortSignal.timeout(100000),
    body: JSON.stringify({ url, formats: ["markdown"], onlyMainContent: false, waitFor: 12000, location: { country: "NZ", languages: ["en-NZ"] } }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Price page request failed [${res.status}]: ${text.slice(0, 300)}`);
  return String(JSON.parse(text)?.data?.markdown || "");
}

async function collectOne(db: Db, market: string, group: string, classes: string[], sample: Sample, today: string) {
  // The unique claim means two callers never price the same hire twice in a day.
  const claim = await db.from("competitor_rate_searches").insert({ market_code: market, car_group: group, pickup_date: sample.pickup, days: sample.days, collected_on: today }).select("id").maybeSingle();
  if (claim.error || !claim.data) return;
  const finish = (patch: Record<string, unknown>) => db.from("competitor_rate_searches").update({ ...patch, finished_at: new Date().toISOString() }).eq("id", claim.data.id);
  try {
    const all = parseOffers(await readPage(searchUrl(market, group, sample)), sample.days), offers = comparableOffers(all, classes);
    if (!all.length) throw new Error("The price page showed no offers");
    if (offers.length) rows(await db.from("competitor_rate_quotes").insert(offers.map(o => ({ ...o, search_id: claim.data.id, market_code: market, collected_on: today, pickup_date: sample.pickup, days: sample.days }))));
    await finish({ status: "done", quotes_found: offers.length });
  } catch (e) {
    console.error("competitor price check failed", market, sample, e);
    await finish({ status: "failed", error: String((e as Error).message || e).slice(0, 500) });
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
    const db: Db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // Caller: the schedule's vault token, or signed-in staff who may manage rates.
    const cron = req.headers.get("x-cron-token");
    let staff = false, staffUser = "";
    if (cron) {
      if ((await db.rpc("verify_quote_reminder_cron_token", { _token: cron })).data !== true) return json({ error: "Unauthorized" }, 401);
    } else {
      const token = (req.headers.get("Authorization") || "").replace(/^Bearer /i, "");
      const user = token ? (await db.auth.getUser(token)).data.user : null;
      if (!user) return json({ error: "Unauthorized" }, 401);
      if ((await db.rpc("booking_staff_menu", { _user: user.id, _key: "setup:rate" })).data !== true) return json({ error: "Rate management is outside your staff access" }, 403);
      staff = true;
      staffUser = user.id;
    }

    const today = nzToday();
    const allWatches = rows<{ location_id: string; market_code: string; car_group: string; class_match: string[] }[]>(await db.from("competitor_rate_watches").select("location_id,market_code,car_group,class_match").eq("active", true));
    let watches = allWatches;
    if (staffUser) {
      const placeIds = [...new Set(allWatches.map(w => w.location_id))];
      const allowed = await Promise.all(placeIds.map(async id => (await db.rpc("booking_staff_location", { _user: staffUser, _location: id })).data === true ? id : ""));
      const places = new Set(allowed.filter(Boolean));
      watches = allWatches.filter(w => places.has(w.location_id));
      if (!watches.length) return json({ error: "Rate management is outside your staff access" }, 403);
    }
    const setup = (kind: string) => db.from("booking_system_setup").select("id,data").eq("kind", kind).eq("active", true);
    const [seasonRows, bandRows] = await Promise.all([setup("season"), setup("rate_band")]);
    const bands: Band[] = rows<{ id: string; data: Record<string, unknown> }[]>(bandRows).map(b => ({ id: b.id, from: Number(b.data.from_day), to: Number(b.data.to_day) }));
    const seasons = rows<{ id: string; data: Record<string, unknown> }[]>(seasonRows);

    // One search list per market and car group, shared by every watch on it.
    const scope = parsed.data, markets = new Map<string, { market: string; group: string; classes: Set<string>; places: Set<string>; seasons: Season[] }>();
    for (const w of watches) {
      const key = `${w.market_code}|${w.car_group}`, m = markets.get(key) || { market: w.market_code, group: w.car_group, classes: new Set<string>(), places: new Set<string>(), seasons: [] };
      if (!watchInScope(w, scope)) continue;
      w.class_match.forEach(c => m.classes.add(c));
      if (!m.places.has(w.location_id)) m.seasons.push(...seasons.filter(s => s.data.location_id === w.location_id && s.data.start_date && s.data.end_date).map(s => ({ id: s.id, start: String(s.data.start_date), end: String(s.data.end_date) })));
      m.places.add(w.location_id);
      markets.set(key, m);
    }
    // Staff pressing the button get another attempt at failures in the requested scope only.
    if (staff && markets.size) {
      const keys = new Set([...markets.values()].map(m => `${m.market}|${m.group}`));
      const failed = rows<{ id: string; market_code: string; car_group: string }[]>(await db.from("competitor_rate_searches").select("id,market_code,car_group").eq("collected_on", today).eq("status", "failed"));
      const retryIds = failed.filter(f => keys.has(`${f.market_code}|${f.car_group}`)).map(f => f.id);
      if (retryIds.length) rows(await db.from("competitor_rate_searches").delete().in("id", retryIds).select("id"));
    }
    const done = rows<{ market_code: string; car_group: string; pickup_date: string; days: number }[]>(await db.from("competitor_rate_searches").select("market_code,car_group,pickup_date,days").eq("collected_on", today));
    const have = new Set(done.map(d => `${d.market_code}|${d.car_group}|${d.pickup_date}|${d.days}`));
    const todo: { market: string; group: string; classes: string[]; sample: Sample }[] = [];
    let planned = 0;
    for (const m of markets.values()) for (const sample of planSamples(m.seasons, bands, today)) {
      planned++;
      if (!have.has(`${m.market}|${m.group}|${sample.pickup}|${sample.days}`)) todo.push({ market: m.market, group: m.group, classes: [...m.classes], sample });
    }
    const batch = todo.slice(0, BATCH);
    await Promise.all(batch.map(t => collectOne(db, t.market, t.group, t.classes, t.sample, today)));
    if (!todo.length) await db.from("competitor_rate_searches").delete().lt("collected_on", new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10));
    return json({ planned, checked: batch.length, remaining: todo.length - batch.length });
  } catch (e) {
    console.error("competitor-rates failed", e);
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
