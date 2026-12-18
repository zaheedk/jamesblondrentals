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
