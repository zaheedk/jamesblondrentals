// Use Vercel's request country only; never return or store an IP address.
export const config = { runtime: "edge" };
export default function handler(req) {
  if (req.method !== "GET") return new Response(null, { status: 405 });
  const host = new URL(req.url).hostname;
  const supplied = req.headers.get("x-vercel-ip-country") || "XX";
  const country = /^[A-Z]{2}$/.test(supplied) ? supplied : "XX";
  return new Response(`h=${host}\nloc=${country}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store" },
  });
}
