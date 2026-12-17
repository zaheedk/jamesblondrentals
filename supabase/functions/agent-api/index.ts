// James Blond Broker API — drop-in replacement for RCM agent API v3.2.
// Brokers change only the endpoint URL + apikey/secret. Same methods, same
// request body, same HMAC-SHA256 "signature" header, same response shapes.
import { createClient } from "npm:@supabase/supabase-js@2";
import { backendFor } from "../_shared/broker-jb-policy.ts";
import { brokerCredential, brokerKeyMatches } from "../_shared/broker-credentials.ts";
import { brokerAction } from "./broker.ts";

// Brokers allow 7 seconds per call (ECR, Dec 2026). The database lives in this region; answering from a
// far-away region made every database read cost about half a second, so requests are always handled here.
const HOME_REGION = "ap-southeast-2";
// Only these read-only calls may be cut short or repeated; anything else is treated as a write.
const LOOKUP_METHODS = ["step1", "step2", "step3", "locations", "driverages", "bookinginfo", "cancelreasons"];
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;
/** Runs bookkeeping after the reply has been sent, so it never adds to the broker's wait. */
const later = (p: Promise<unknown>) => { try { EdgeRuntime!.waitUntil(p); } catch { p.catch(() => {}); } };

const RCM_AGENT_URL = "https://apis.rentalcarmanager.com/agent/booking/v3.2/";

// Pricing hook — OFF until RCM is confirmed to book at adjusted prices.
const PRICING_ENABLED = false;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, signature, apikey",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

const enc = new TextEncoder();

async function hmacHex(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(body));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

function safeEqual(a: string, b: string): boolean {
  const x = enc.encode(a.toUpperCase());
  const y = enc.encode(b.toUpperCase());
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

// RCM returns errors as HTTP 200 {"status":"ERR","error":"..."}
function rcmError(message: string) {
  return new Response(JSON.stringify({ status: "ERR", error: message }), {
    status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function applyPricing(_method: string, payload: unknown): unknown {
  // Future: adjust step2/step3 rates by demand level.
  return payload;
}

async function writeLog(entry: Record<string, unknown>) {
  try { await admin.from("agent_api_log").insert(entry); } catch (e) { console.error("log failed", e); }
}
const log = (entry: Record<string, unknown>) => { later(writeLog(entry)); return Promise.resolve(); };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const started = Date.now();
  const url = new URL(req.url);
  if (req.method !== "POST") return rcmError("Invalid request method");
  const rawBody = await req.text();
  if (rawBody.length > 200_000) return rcmError("Request too large");

  let method = "";
  let bodyKey = "";
  try {
    const parsed = JSON.parse(rawBody);
    method = typeof parsed?.method === "string" ? parsed.method : "";
    bodyKey = typeof parsed?.apikey === "string" ? parsed.apikey : "";
  } catch {
    await log({ status: "ERR", error: "invalid json", duration_ms: Date.now() - started });
    return rcmError("Invalid JSON request");
  }
  // Accept the key from query (RCM standard), header, or body; trim stray whitespace/newlines.
  const apiKey = (url.searchParams.get("apikey") || req.headers.get("apikey-broker") ||
    req.headers.get("x-api-key") || bodyKey || "").trim();
  const keyPrefix = apiKey.slice(0, 6);
  if (!method) return rcmError("Parameter[Method] 'method'. Missing");

  // Hand a request that landed in another region to the home region once (the x-region header stops a loop).
  const here = Deno.env.get("SB_REGION");
  if (here && here !== HOME_REGION && !req.headers.get("x-region")) {
    try {
      const headers = new Headers(req.headers);
      ["host", "connection", "content-length"].forEach(h => headers.delete(h));
      headers.set("x-region", HOME_REGION);
      const path = url.pathname.startsWith("/agent-api") ? url.pathname : `/agent-api${url.pathname}`;
      const home = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1${path}${url.search}`, { method: "POST", headers, body: rawBody });
      return new Response(await home.text(), { status: home.status, headers: { ...corsHeaders, "Content-Type": home.headers.get("content-type") ?? "application/json" } });
    } catch (e) {
      console.error("home region unreachable", e instanceof Error ? e.message.slice(0, 120) : "error");
      // A write may already have reached the home region, so it is never repeated here.
      if (!LOOKUP_METHODS.includes(method)) return rcmError("Service temporarily unavailable");
    }
  }
  if (!apiKey) {
    await log({ method, status: "ERR", error: `missing apikey (query: ${[...url.searchParams.keys()].join(",") || "none"})`, duration_ms: Date.now() - started });
    return rcmError("Invalid API Key");
  }

  const brokerFields = "id, name, api_key, shared_secret, rcm_credential_ref, active, rate_limit_per_min, api_backend";
  const { data: existing } = await admin
    .from("agent_brokers")
    .select(brokerFields)
    .eq("api_key", apiKey)
    .maybeSingle();
  const readSecret = (name: string) => Deno.env.get(name);
  let broker = existing && brokerKeyMatches(apiKey, existing.api_key, readSecret) ? existing : null;
  if (!broker) {
    const { data: configured } = await admin.from("agent_brokers")
      .select(brokerFields).like("api_key", "env:%").eq("active", true).limit(100);
    broker = configured?.find(candidate => brokerKeyMatches(apiKey, candidate.api_key, readSecret)) ?? null;
  }

  if (!broker || !broker.active) {
    await log({ api_key_prefix: keyPrefix, method, status: "ERR", error: "invalid key", duration_ms: Date.now() - started });
    return rcmError("Invalid API Key");
  }

  const signature = req.headers.get("signature") ?? url.searchParams.get("signature") ?? "";
  const signingSecret = brokerCredential(broker.shared_secret, readSecret);
  if (!signingSecret) return rcmError("Agent configuration error");
  const expected = await hmacHex(signingSecret, rawBody);
  if (!signature || !safeEqual(signature, expected)) {
    await log({ broker_id: broker.id, api_key_prefix: keyPrefix, method, status: "ERR", error: "bad signature", duration_ms: Date.now() - started });
    return rcmError("Invalid Signature");
  }

  const since = new Date(Date.now() - 60_000).toISOString();
  const { count } = await admin
    .from("agent_api_log")
    .select("id", { count: "exact", head: true })
    .eq("broker_id", broker.id)
    .gte("created_at", since);
  if ((count ?? 0) >= broker.rate_limit_per_min) {
    await log({ broker_id: broker.id, api_key_prefix: keyPrefix, method, status: "ERR", error: "rate limited", duration_ms: Date.now() - started });
    return rcmError("Rate limit exceeded, please retry shortly");
  }

  const ref = String(broker.rcm_credential_ref).toUpperCase();
  let backend = "rcm";
  try { backend = backendFor(url.pathname, broker.api_backend); } catch (e) { return rcmError(e instanceof Error ? e.message : "Not enabled"); }
  if (backend === "jb") {
    let payload: unknown;
    try { payload = JSON.parse(rawBody); } catch { return rcmError("Invalid JSON request"); }
    // Answered inside this function: a second function call here used to add seconds to every broker request.
    const { id, name, rcm_credential_ref, api_backend, active } = broker;
    const json: any = await brokerAction(admin, { broker_id: id, payload, broker: { id, name, rcm_credential_ref, api_backend, active } })
      .catch(e => ({ error: e instanceof Error ? e.message : "Booking service unavailable" }));
    const out = json?.status ? json : { status: "ERR", error: String(json?.error || "Booking request failed") };
    await log({ broker_id: broker.id, api_key_prefix: keyPrefix, method: `jb:${method}`, status: out.status, error: out.status === "ERR" ? String(out.error).slice(0, 500) : null, duration_ms: Date.now() - started });
    return new Response(JSON.stringify(out), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
  if (!/^[A-Z0-9_]+$/.test(ref)) return rcmError("Agent configuration error");
  const rcmKey = Deno.env.get(`${ref}_RCM_API_KEY`);
  const rcmSecret = Deno.env.get(`${ref}_RCM_SHARED_SECRET`);
  if (!rcmKey || !rcmSecret) {
    await log({ broker_id: broker.id, api_key_prefix: keyPrefix, method, status: "ERR", error: "missing rcm credentials", duration_ms: Date.now() - started });
    return rcmError("Agent configuration error");
  }

  // Forward the exact body, re-signed with the broker's RCM agent credentials,
  // so RCM stamps the correct agent (commission, invoicing, booking isolation).
  // Lookups must answer inside the broker's 7-second limit, so they stop waiting and retrying at 6 seconds.
  // Writes are never cut off: an abandoned booking or cancellation may still have gone through.
  const lookup = LOOKUP_METHODS.includes(method), deadline = started + 6000;
  let upstream: Response | null = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const left = deadline - Date.now();
    if (lookup && left < 500) break;
    try {
      upstream = await fetch(`${RCM_AGENT_URL}?apikey=${rcmKey.trim()}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json", signature: await hmacHex(rcmSecret.trim(), rawBody) },
        body: rawBody,
        ...(lookup ? { signal: AbortSignal.timeout(left) } : {}),
      });
      if (![502, 503, 504].includes(upstream.status)) break;
    } catch (e) {
      console.error("upstream error", e instanceof Error ? e.name : "error");
      upstream = null;
    }
    const pause = attempt * 500;
    if (lookup && deadline - Date.now() < pause + 500) break;
    await new Promise((r) => setTimeout(r, pause));
  }
  if (!upstream) {
    await log({ broker_id: broker.id, api_key_prefix: keyPrefix, method, status: "ERR", error: "upstream unreachable", duration_ms: Date.now() - started });
    return rcmError("Service temporarily unavailable");
  }

  let text = await upstream.text();
  let status = "OK";
  try {
    const json = JSON.parse(text);
    if (json?.status === "ERR") status = "ERR";
    if (PRICING_ENABLED && (method === "step2" || method === "step3")) text = JSON.stringify(applyPricing(method, json));
  } catch { status = "NONJSON"; }

  await log({ broker_id: broker.id, api_key_prefix: keyPrefix, method, status, duration_ms: Date.now() - started });
  if (status === "OK" && text.length < 300_000) {
    // Keep the latest real RCM request/response per method so the James Blond
    // backend can mirror RCM's exact schema. Credentials are stripped.
    try {
      const reqJson = JSON.parse(rawBody); delete reqJson.apikey;
      later(Promise.resolve(admin.from("agent_api_samples").upsert({ method, request: reqJson, response: JSON.parse(text), captured_at: new Date().toISOString() })));
    } catch (e) { console.error("sample capture failed", e); }
  }
  return new Response(text, {
    status: upstream.status,
    headers: { ...corsHeaders, "Content-Type": upstream.headers.get("content-type") ?? "application/json" },
  });
});
