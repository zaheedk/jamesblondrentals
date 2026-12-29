import { test, expect } from "bun:test";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import handler from "../api/consent-region.js";

const html = readFileSync("index.html", "utf8");
const defaults = html.match(/<script>([\s\S]*?)<\/script>/)![1];
function signals(saved = {}, gpc = false) {
  const context: any = { localStorage: { getItem: (key: string) => JSON.stringify((saved as any)[key] ?? null) }, navigator: { globalPrivacyControl: gpc } };
  context.window = context;
  vm.runInNewContext(defaults, context);
  return context.dataLayer.map((args: any) => Array.from(args));
}
test("regional defaults deny analytics and advertising in consent regions, without asking everywhere", () => {
  const calls = signals();
  expect(calls[0][2].analytics_storage).toBe("granted");
  expect(calls[1][2].ad_storage).toBe("denied");
  expect(calls[1][2].analytics_storage).toBe("denied");
  expect(calls[1][2].region).toContain("GB");
  expect(calls[1][2].region).toContain("CA-QC");
  expect(calls[1][2].region).not.toContain("NZ");
});
test("saved choices are separate and browser privacy overrides a grant", () => {
  const saved = { cookie_consent_analytics: { choice: "granted", at: Date.now() }, cookie_consent_advertising: { choice: "denied", at: Date.now() } };
  expect(signals(saved)[2][2]).toEqual({ analytics_storage: "granted" });
  expect(signals(saved)[3][2].ad_storage).toBe("denied");
  expect(signals(saved, true)[2][2].analytics_storage).toBe("denied");
});
test("region adapter returns only host and country, never caches one visitor's country for another", async () => {
  const res = handler(new Request("https://www.jamesblond.co.nz/cdn-cgi/trace", { headers: { "x-vercel-ip-country": "NZ", "x-real-ip": "192.0.2.1" } }));
  expect(await res.text()).toBe("h=www.jamesblond.co.nz\nloc=NZ\n");
  expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  expect(await handler(new Request("https://www.jamesblond.co.nz/cdn-cgi/trace")).text()).toContain("loc=XX");
});

async function consentApi(country: string, saved: Record<string, unknown> = {}, gpc = false) {
  const values = new Map(Object.entries(saved).map(([key, value]) => [key, JSON.stringify(value)]));
  const window = new EventTarget() as any;
  window.gtag = () => {};
  const context: any = { window, navigator: { globalPrivacyControl: gpc }, location: { hostname: "example.test" }, localStorage: { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value) }, AbortSignal, Event, Date, fetch: async () => new Response(`h=example.test\nloc=${country}\n`) };
  const code = new Bun.Transpiler({ loader: "ts" }).transformSync(readFileSync("src/lib/consent.ts", "utf8")).replace(/^export /gm, "");
  vm.runInNewContext(code + '\nthis.api = {needsAnswer, canTrack, readChoice, saveChoices};', context);
  return context.api;
}
test("New Zealand needs no banner; UK and unknown countries do", async () => {
  for (const [country, required] of [["NZ", false], ["GB", true], ["XX", true], ["CA", true]] as const) {
    const api = await consentApi(country);
    expect(await api.needsAnswer(["analytics", "advertising"])).toBe(required);
    expect(await api.canTrack("analytics")).toBe(!required);
  }
});
test("rejecting both purposes prevents optional tracking and avoids repeat prompts", async () => {
  const api = await consentApi("GB");
  api.saveChoices({ analytics: "denied", advertising: "denied" });
  expect(await api.needsAnswer(["analytics", "advertising"])).toBe(false);
  expect(await api.canTrack("analytics")).toBe(false);
  expect(await api.canTrack("advertising")).toBe(false);
});
test("analytics acceptance never grants advertising permission", async () => {
  const api = await consentApi("GB");
  api.saveChoices({ analytics: "granted", advertising: "denied" });
  expect(await api.canTrack("analytics")).toBe(true);
  expect(await api.canTrack("advertising")).toBe(false);
});
test("browser privacy overrides consent and requires no banner", async () => {
  const api = await consentApi("GB", { cookie_consent_analytics: { choice: "granted", at: Date.now() } }, true);
  expect(await api.canTrack("analytics")).toBe(false);
  expect(await api.needsAnswer(["analytics", "advertising"])).toBe(false);
});
test("an old refusal prompts again after 183 days but never silently restores tracking", async () => {
  const api = await consentApi("GB", { cookie_consent_analytics: { choice: "denied", at: Date.now() - 184 * 86400000 }, cookie_consent_advertising: { choice: "denied", at: Date.now() - 184 * 86400000 } });
  expect(await api.needsAnswer(["analytics", "advertising"])).toBe(true);
  expect(await api.canTrack("analytics")).toBe(false);
});
