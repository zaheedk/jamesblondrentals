// Our own reader for local competitors' websites: which branch of theirs stands for each of our markets,
// how their vehicles line up with the vehicle classes we watch, and how their quote pages are read.
// Pure, so the tests can run it; the page requests themselves live in the collector.
import type { Quote } from "./competitor-rates.ts";

export type DirectKind = "carcloud" | "omega";
export interface DirectSource { id: string; name: string; kind: DirectKind; site: string; age: number; depots: Record<string, string> }

/** Hamilton uses each competitor's city branch (we have no airport branch there); Auckland and Christchurch use their airport branch. */
export const DIRECT_SOURCES: DirectSource[] = [
  { id: "ezi", name: "Ezi Car Rental", kind: "carcloud", site: "https://www.ezicarrental.co.nz", age: 20, depots: { AKL: "956", CHC: "958", HLZ: "965" } },
  { id: "bargain", name: "Bargain Rental Cars", kind: "carcloud", site: "https://www.bargainrentalcars.co.nz", age: 25, depots: { AKL: "42", CHC: "61", HLZ: "65" } },
  { id: "omega", name: "Omega Rental Cars", kind: "omega", site: "https://www.omegarentalcars.com", age: 30, depots: { AKL: "2", CHC: "9" } },
];
export const COMPARISON_SOURCE = "rentalcars";
export const sourceName = (id: string) => id === COMPARISON_SOURCE ? "Rentalcars.com" : DIRECT_SOURCES.find(s => s.id === id)?.name || id;
export const sourceSite = (id: string) => DIRECT_SOURCES.find(s => s.id === id)?.site || "";

// Model names decide first; a supplier's own group name ("Compact", "Touring") only decides when no model is recognised.
const EXCLUDED = /\b(ute|hilux|triton|ranger|navara|cargo|van|coach|minibus|truck|campervan|motorhome)\b/;
const MODELS: [string, RegExp][] = [
  ["Minivan", /carnival|imax|serena|estima|previa|premacy|alphard|odyssey|staria|elgrand/],
  ["Station wagon", /station ?wagon|\bwagon\b|fielder/],
  ["Full-size SUV", /highlander|prado|land ?cruiser|pajero|everest|santa ?fe|sorento|cx-?[89]\b|mg ?qs|kluger|fortuner/],
  ["Compact SUV", /\basx\b|yaris cross|corolla cross|\bpuma\b|\bkona\b|seltos|stonic|cx-?3\b|cx-?30\b|c-?hr\b|mg ?zs|qashqai|eclipse cross|vitara|\bjuke\b/],
  ["Intermediate SUV", /rav ?4|sportage|x-?trail|tucson|cx-?5\b|outlander|forester|mg ?hs/],
  ["Standard SUV", /lexus rx/],
  ["Intermediate", /camry|teana|mazda ?6|atenza|legacy|accord|sonata/],
  ["Compact", /corolla|mazda ?3|axela|\bi30\b|cerato|impreza|prius|\bgolf\b|civic|tiida/],
  ["Economy", /demio|\bvitz\b|yaris|\baqua\b|\bswift\b|\bjazz\b|mirage|picanto|mg ?3\b|mazda ?2\b|micra/],
];
const GROUPS: [string, RegExp][] = [
  ["Minivan", /people ?mover|\bmpv\b|8 seater/],
  ["Full-size SUV", /large suv|7 seater suv/],
  ["Compact SUV", /compact suv|small suv/],
  ["Intermediate SUV", /\bsuv\b/],
  ["Intermediate", /intermediate|touring|full ?size/],
  ["Compact", /compact/],
  ["Economy", /commuter|budget|economy/],
];

/** The comparison class a competitor's vehicle belongs to; "" for vehicles we do not compare (utes, minibuses, vans). */
export function classifyVehicle(text: string, seats = 0): string {
  const t = text.toLowerCase().replace(/&[#\w]+;/g, " ");
  if (seats >= 9 || EXCLUDED.test(t)) return "";
  const found = MODELS.find(([, re]) => re.test(t))?.[0] || GROUPS.find(([, re]) => re.test(t))?.[0] || "";
  // A seven-seat SUV competes with our seven-seaters whatever the model.
  return seats >= 7 && /SUV$/.test(found) ? "Full-size SUV" : found;
}

const money = (v: string) => Number(v.replace(/,/g, ""));
const clean = (v: string) => v.replace(/<[^>]+>/g, " ").replace(/&#8211;|&ndash;/g, "–").replace(/&amp;/g, "&").replace(/&[#\w]+;/g, " ").replace(/\s+/g, " ").trim();
const quote = (source: DirectSource, cls: string, vehicle: string, total: number, days: number): Quote =>
  ({ vehicle_class: cls, vehicle: vehicle.slice(0, 80), supplier: source.name, total, daily_rate: Math.round(total / days * 100) / 100 });

/** Ezi and Bargain share one booking system: each vehicle card carries its total for the hire. Sold-out cards are left out. */
export function parseCarcloud(html: string, days: number, source: DirectSource): Quote[] {
  const out: Quote[] = [];
  for (const card of html.split('<div class="mix ').slice(1)) {
    const total = money(/data-price="([\d.,]+)"/.exec(card.slice(0, 400))?.[1] || "0");
    if (!(total > 0) || /vehicle__button[^"]*sold-out/.test(card)) continue;
    const title = clean(/vehicle__p">\s*<strong>([\s\S]*?)<\/strong>/.exec(card)?.[1] || "");
    const subtitle = clean(/vehicle__subtitle">([\s\S]*?)<\/h5>/.exec(card)?.[1] || "").replace(/\s*or similar\s*$/i, "");
    const seats = Number(/(\d+)\s*Passengers/.exec(card)?.[1] || 0);
    // Ezi titles the card with the model; Bargain titles it with its own group name and puts the model underneath.
    const named = /\bmodels?\b/i.test(subtitle) || !subtitle ? title : `${subtitle} (${title})`;
    const cls = classifyVehicle(`${title} ${subtitle}`, seats);
    if (title && cls) out.push(quote(source, cls, named, total, days));
  }
  return out;
}

/** Omega lists every vehicle with its pay-at-counter total for the hire; closed vehicles and other hire lengths are left out. */
export function parseOmega(html: string, days: number, source: DirectSource): Quote[] {
  const out: Quote[] = [];
  const item = /'name': '([^']*)',[^{}]*?'price': '([\d.,]+)',[^{}]*?'category': '([^']*)',[^{}]*?'variant': '([^']*)'[^{}]*?'dimension3': (\d+)/g;
  for (let m = item.exec(html); m; m = item.exec(html)) {
    const [, name, price, category, state, length] = m, total = money(price);
    if (state === "Closed" || Number(length) !== days || !(total > 0)) continue;
    const vehicle = clean(name).replace(/\s*\*?Subject to availability/i, "").replace(/\s*or similar/i, "");
    const cls = classifyVehicle(`${vehicle} ${category}`);
    if (cls) out.push(quote(source, cls, vehicle, total, days));
  }
  return out;
}

export const parseDirect = (source: DirectSource, html: string, days: number) => source.kind === "omega" ? parseOmega(html, days, source) : parseCarcloud(html, days, source);
