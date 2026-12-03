import { shouldTryAgentFallback } from "./agent-fallback.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const RCM_API_BASE = "https://apis.rentalcarmanager.com/booking/v3.2";
const RCM_AGENT_API_BASE = "https://apis.rentalcarmanager.com/agent/booking/v3.2/";

async function hmacHex(secret: string, body: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(body));
  return Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { method: rcmMethod, apiKey, signature, body } = await req.json();

    if (!apiKey || !signature || !body) {
      return new Response(
        JSON.stringify({ status: "error", error: "Missing required parameters" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const rcmUrl = `${RCM_API_BASE}?apikey=${apiKey}`;
    
    console.log(`Proxying RCM API request: ${rcmMethod || "unknown"} to ${rcmUrl}`);

    // Retry on RCM rate limits (429) with backoff so concurrent site traffic
    // doesn't surface as errors to users.
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    let rcmResponse: Response | null = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      rcmResponse = await fetch(rcmUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json",
          "signature": signature,
        },
        body: JSON.stringify(body),
      });
      if (rcmResponse.status !== 429) break;
      // RCM says "Try again in N seconds"; honour it, plus jitter for concurrent callers.
      const hinted = Number((await rcmResponse.clone().text()).match(/in (\d+) second/)?.[1]);
      const base = Number.isFinite(hinted) && hinted > 0 ? hinted * 1000 : 2000 * Math.pow(2, attempt);
      const wait = Math.min(base, 8000) + Math.random() * 500;
      console.log(`RCM 429 rate limit, retrying in ${wait}ms (attempt ${attempt + 1})`);
      await sleep(wait);
    }
    if (!rcmResponse) throw new Error("RCM request failed");

    const contentType = rcmResponse.headers.get("content-type") || "";
    const data = await rcmResponse.text();

    if (shouldTryAgentFallback(body?.method || rcmMethod || "", rcmResponse.status, contentType, data)) {
      // Use dedicated website agent credentials when supplied. RCM also allows
      // the existing website credentials to be tested against the agent service.
      const agentKey = Deno.env.get("RCM_AGENT_API_KEY") || Deno.env.get("RCM_API_KEY");
      const agentSecret = Deno.env.get("RCM_AGENT_SHARED_SECRET") || Deno.env.get("RCM_API_SECRET");
      if (agentKey && agentSecret) {
        try {
          const agentBody = JSON.stringify(body);
          const agentResponse = await fetch(`${RCM_AGENT_API_BASE}?apikey=${encodeURIComponent(agentKey.trim())}`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Accept": "application/json",
              "signature": await hmacHex(agentSecret.trim(), agentBody),
            },
            body: agentBody,
            signal: AbortSignal.timeout(25_000),
          });
          const agentData = await agentResponse.text();
          let agentJson: { status?: string } | null = null;
          try { agentJson = JSON.parse(agentData); } catch { /* handled below */ }
          if (agentResponse.ok && agentJson && agentJson.status !== "ERR") {
            console.log(`RCM agent fallback succeeded for ${body?.method || rcmMethod || "unknown"}`);
            return new Response(agentData, {
              status: agentResponse.status,
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }
          console.warn(`RCM agent fallback unavailable for ${body?.method || rcmMethod || "unknown"}: HTTP ${agentResponse.status}`);
        } catch (agentError) {
          console.warn("RCM agent fallback request failed:", agentError instanceof Error ? agentError.message : String(agentError));
        }
      }
    }
    
    if (contentType.includes("text/html")) {
      console.error("RCM API returned HTML instead of JSON");
      return new Response(
        JSON.stringify({ status: "error", error: "RCM API returned unexpected HTML response" }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    
    return new Response(data, {
      status: rcmResponse.status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("RCM proxy error:", error);
    return new Response(
      JSON.stringify({ status: "error", error: error instanceof Error ? error.message : String(error) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
