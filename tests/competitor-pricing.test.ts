import { describe, expect, it } from "vitest";
import { bandDays, comparableOffers, parseOffers, planSamples, sampleDate, searchUrl, watchInScope } from "../supabase/functions/_shared/competitor-rates";
import { adviceChanges, bulkAdviceChanges, recommendRates, type MarketQuote } from "../src/lib/competitor-pricing";

const bands = [{ id: "d1", name: "Daily", from: 1, to: 1 }, { id: "d2", name: "2 Days", from: 2, to: 2 }, { id: "d3", name: "3-6", from: 3, to: 6 }, { id: "d7", name: "7-14", from: 7, to: 14 }, { id: "d15", name: "15-21", from: 15, to: 21 }, { id: "d22", name: "22+", from: 22, to: 90 }];
const q = (days: number, rates: number[], pickup = "2027-02-01"): MarketQuote[] => rates.map(r => ({ pickup_date: pickup, days, daily_rate: r, supplier: "X", vehicle: "ASX", vehicle_class: "Compact SUV" }));
const season = { id: "s", start: "2027-01-10", end: "2027-02-28" };
const settings = { strategy: "below_median" as const, offset_percent: 5, floor_rate: 45, ceiling_rate: null };

describe("competitor price collection", () => {
  it("scopes manual checks to one vehicle, one location, or every location", () => {
    const watches = [
      { location_id: "akl-city", market_code: "AKL", car_group: "small" },
      { location_id: "akl-airport", market_code: "AKL", car_group: "small" },
      { location_id: "chc", market_code: "CHC", car_group: "small" },
      { location_id: "chc", market_code: "CHC", car_group: "suvs" },
    ];
    expect(watches.filter(w => watchInScope(w, { location_id: "chc" }))).toHaveLength(2);
    expect(watches.filter(w => watchInScope(w, { location_id: "akl-city", market: "AKL", car_group: "small" }))).toEqual([watches[0]]);
    expect(watches.filter(w => watchInScope(w, {}))).toHaveLength(4);
  });
  it("prices one hire per band inside each coming season", () => {
    expect(bands.map(bandDays)).toEqual([1, 2, 4, 10, 18, 25]);
    expect(sampleDate(season, 4, "2026-12-18")).toBe("2027-01-24");
    expect(sampleDate({ id: "x", start: "2026-11-01", end: "2026-12-19" }, 1, "2026-12-18")).toBeNull();
    const plan = planSamples([season, { id: "far", start: "2027-09-01", end: "2027-10-01" }], bands, "2026-12-18");
    expect(plan).toHaveLength(6);
    expect(plan.every(s => s.pickup >= season.start && s.pickup < season.end)).toBe(true);
  });
  it("builds a dated search and reads only matching NZD offers", () => {
    const url = searchUrl("CHC", "suvs", { pickup: "2027-01-30", days: 4 });
    expect(url).toContain("puDay=30&puMonth=1&puYear=2027");
    expect(url).toContain("doDay=3&doMonth=2&doYear=2027");
    const page = "intro\n## Compact SUV\n\nMitsubishi ASX or similar\n\nPrice for 7 days:\n\nNZD\u00a01,363\n\n![Supplied by Snap Rentals](x.png)\n\n* * *\n## Special\n\nWild Card or similar\n\nPrice for 7 days:\n\nNZD 378\n\n![Supplied by Budget](y.png)\n## Compact SUV\n\nKia Seltos or similar\n\nPrice for 7 days:\n\nUSD 200\n## Compact SUV\n\nKia Seltos or similar\n\nPrice for 3 days:\n\nNZD 200\n## Compact SUV\n\nASX or similar\n\nPrice for 7 days:\n\nNZD 350\n\n![Supplied by James Blond Rentals](z.png)";
    const offers = parseOffers(page, 7);
    expect(offers.map(o => [o.vehicle_class, o.vehicle, o.supplier, o.total])).toEqual([["Compact SUV", "Mitsubishi ASX", "Snap Rentals", 1363], ["Special", "Wild Card", "Budget", 378], ["Compact SUV", "ASX", "James Blond Rentals", 350]]);
    expect(offers[0].daily_rate).toBe(194.71);
    expect(comparableOffers(offers, ["Compact SUV"]).map(o => o.supplier)).toEqual(["Snap Rentals"]);
  });
});

describe("recommended rates", () => {
  it("sits 5% under the typical price and needs at least three prices", () => {
    const advice = recommendRates(season, bands, [...q(1, [100, 120, 140]), ...q(2, [90, 95])], settings);
    expect(advice[0]).toMatchObject({ count: 3, lowest: 100, median: 120, recommended: 114 });
    expect(advice[1]).toMatchObject({ count: 2, recommended: null });
  });
  it("matches the typical price or undercuts the cheapest when chosen", () => {
    expect(recommendRates(season, bands, q(1, [100, 120, 140]), { ...settings, strategy: "match_median" })[0].recommended).toBe(120);
    expect(recommendRates(season, bands, q(1, [100, 120, 140]), { ...settings, strategy: "below_lowest" })[0].recommended).toBe(95);
  });
  it("never goes under the minimum or over the maximum", () => {
    expect(recommendRates(season, bands, q(1, [40, 42, 44]), settings)[0]).toMatchObject({ recommended: 45, note: "Held at your minimum" });
    expect(recommendRates(season, bands, q(1, [300, 320, 340]), { ...settings, ceiling_rate: 200 })[0].recommended).toBe(200);
  });
  it("ignores prices for hires that start outside the season", () => {
    expect(recommendRates(season, bands, q(1, [100, 120, 140], "2027-03-05"), settings)[0].count).toBe(0);
  });
  it("never prices a longer hire above a shorter one", () => {
    const advice = recommendRates(season, bands, [...q(1, [100, 100, 100]), ...q(2, [120, 120, 120])], settings);
    expect(advice.slice(0, 2).map(a => a.recommended)).toEqual([95, 95]);
  });
  it("keeps 22+ day hires at the 15-21 day rate in the summer peak only", () => {
    const quotes = (pickup: string) => [...q(18, [100, 100, 100], pickup), ...q(25, [80, 80, 80], pickup)];
    expect(recommendRates({ id: "p", start: "2026-12-19", end: "2027-01-10" }, bands, quotes("2026-12-28"), settings).slice(4).map(a => a.recommended)).toEqual([95, 95]);
    expect(recommendRates(season, bands, quotes("2027-02-01"), settings).slice(4).map(a => a.recommended)).toEqual([95, 76]);
  });
  it("applies only ticked bands whose rate would change", () => {
    const advice = recommendRates(season, bands, [...q(1, [100, 120, 140]), ...q(4, [80, 80, 80])], settings);
    const current = { d1: { value: 150, revision: 3 }, d3: { value: 76, revision: 1 } };
    expect(adviceChanges("cat", advice, current, () => true)).toEqual([{ category_id: "cat", band_id: "d1", daily_rate: 114, revision: 3 }]);
    expect(adviceChanges("cat", advice, current, () => false)).toEqual([]);
  });
  it("applies recommendations to several selected categories in one save list", () => {
    const advice = recommendRates(season, bands, q(1, [100, 120, 140]), settings);
    const categories = [
      { categoryId: "suv", advice, current: { d1: { value: 150, revision: 3 } } },
      { categoryId: "compact", advice, current: { d1: { value: 130, revision: 7 } } },
      { categoryId: "wagon", advice, current: { d1: { value: 140, revision: 2 } } },
    ];
    expect(bulkAdviceChanges(categories, id => id !== "wagon")).toEqual([
      { category_id: "suv", band_id: "d1", daily_rate: 114, revision: 3 },
      { category_id: "compact", band_id: "d1", daily_rate: 114, revision: 7 },
    ]);
  });
});

import { collectionBudget, PACING } from "../supabase/functions/_shared/competitor-rates";
import { classifyVehicle, DIRECT_SOURCES, parseCarcloud, parseOmega } from "../supabase/functions/_shared/competitor-direct";

describe("comparison service pacing", () => {
  it("starts a few pages, holds at the per-minute ceiling and pauses after a slow-down reply", () => {
    expect(collectionBudget({ pausedSecondsAgo: null, startedLastMinute: 0 })).toEqual({ allow: PACING.perCall, waitSeconds: 0 });
    expect(collectionBudget({ pausedSecondsAgo: null, startedLastMinute: PACING.perMinute - 2 }).allow).toBe(2);
    expect(collectionBudget({ pausedSecondsAgo: null, startedLastMinute: 300 })).toEqual({ allow: 0, waitSeconds: 20 });
    expect(collectionBudget({ pausedSecondsAgo: 30, startedLastMinute: 0 })).toEqual({ allow: 0, waitSeconds: 60 });
    expect(collectionBudget({ pausedSecondsAgo: PACING.pauseSeconds, startedLastMinute: 0 }).allow).toBe(PACING.perCall);
  });
});

describe("competitors' own websites", () => {
  const ezi = DIRECT_SOURCES.find(s => s.id === "ezi")!, bargain = DIRECT_SOURCES.find(s => s.id === "bargain")!, omega = DIRECT_SOURCES.find(s => s.id === "omega")!;
  it("lines competitor vehicles up with the classes we watch", () => {
    expect(classifyVehicle("Premium Compact Hybrid Suzuki Swift")).toBe("Economy");
    expect(classifyVehicle("Toyota Corolla Hatch GX Premium Elite Plus")).toBe("Compact");
    expect(classifyVehicle("Toyota Corolla Stationwagon Premium Elite Wagon")).toBe("Station wagon");
    expect(classifyVehicle("Toyota Corolla Cross Hybrid 2WD")).toBe("Compact SUV");
    expect(classifyVehicle("Toyota Yaris Cross Hybrid Compact SUV Hybrid")).toBe("Compact SUV");
    expect(classifyVehicle("Toyota RAV4 Hybrid AWD", 5)).toBe("Intermediate SUV");
    expect(classifyVehicle("Mitsubishi Outlander 4WD", 7)).toBe("Full-size SUV");
    expect(classifyVehicle("Large People Mover Nissan Serena", 7)).toBe("Minivan");
    expect(classifyVehicle("Touring Nissan Teana")).toBe("Intermediate");
    expect(classifyVehicle("Toyota Hilux SR PreRunner 4WD Double Cab Ute")).toBe("");
    expect(classifyVehicle("Minibus 12 seater Toyota Hiace", 12)).toBe("");
  });
  it("reads priced cards from the shared Ezi and Bargain booking pages and leaves sold-out cards out", () => {
    const card = (price: string, title: string, subtitle: string, seats: number, button = "select-vehicle available") =>
      `<div class="mix small-12 columns cars" data-price="${price}" data-offer="1.1"><h5 class="vehicle__subtitle"> ${subtitle} </h5><p class="vehicle__p"> <strong>${title}</strong> </p><li>${seats} Passengers</li><button class="btn vehicle__button ${button}">Select</button></div>`;
    const page = '<div class="mix small-12 columns rates-group-header" data-offer="0"></div>' + card("399.28", "Hybrid", "Toyota Prius or similar", 5) + card("0.00", "Toyota Camry", "Toyota Camry or similar", 5, "sold-out") + card("664.00", "Ute Canopy", "Mitsubishi Triton or similar", 5);
    expect(parseCarcloud(page, 4, bargain)).toEqual([{ vehicle_class: "Compact", vehicle: "Toyota Prius (Hybrid)", supplier: "Bargain Rental Cars", total: 399.28, daily_rate: 99.82 }]);
    expect(parseCarcloud(card("772", "Toyota RAV4 Hybrid 2WD", "2026 Model |", 5), 4, ezi)[0].vehicle).toBe("Toyota RAV4 Hybrid 2WD");
    expect(parseCarcloud(card("664", "Ford Puma Mild Hybrid 2WD", "2024 - 2025 Models | Or Similar", 5), 4, ezi)).toEqual([{ vehicle_class: "Compact SUV", vehicle: "Ford Puma Mild Hybrid 2WD", supplier: "Ezi Car Rental", total: 664, daily_rate: 166 }]);
  });
  it("reads Omega's listed totals for the requested hire length only", () => {
    const item = (name: string, price: string, category: string, state: string, days: number) => `{ 'id': '4', 'name': '${name}', 'price': '${price}', 'brand': '(not set)', 'category': '${category}', 'variant': '${state}', 'list': 'Vehicle Selection', 'dimension3': ${days} },`;
    const page = item("Mazda Demio or Toyota Vitz (1300cc) *Subject to availability", "335.0", "Premium Budget", "Open", 4) + item("Toyota Prius (1800cc)", "420.16", "Intermediate Hybrid", "Closed", 4) + item("Toyota Highlander (3500cc)", "666.0", "Large SUV", "On Request", 4) + item("Mitsubishi ASX 2WD", "300", "Compact SUV", "Open", 3);
    expect(parseOmega(page, 4, omega).map(o => [o.vehicle_class, o.vehicle, o.total, o.daily_rate])).toEqual([["Economy", "Mazda Demio or Toyota Vitz (1300cc)", 335, 83.75], ["Full-size SUV", "Toyota Highlander (3500cc)", 666, 166.5]]);
  });
});
