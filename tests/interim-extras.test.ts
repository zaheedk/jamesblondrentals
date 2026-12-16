import { describe, it, expect } from "vitest";
import src from "../supabase/functions/interim-bookings/source-data.json";
import { afterHours, checkOpen, extraOptions, selectExtras } from "../supabase/functions/interim-bookings/extras";
const rows = (src as any).extras.map((r: any) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v == null ? "" : String(v)])));
describe("interim extras", () => {
  it("offers km bundles only to their own category", () => {
    const names = extraOptions(rows, { category: "3 Ton Box (16m³-18m³)Tail Lift", vehicle_type: "Truck" }, 2).map(o => `${o.name}:${o.unit_price}`);
    expect(names).toContain("100 Kms Bundle - 10% Discount:55");
    expect(names).toContain("250 Kms Bundle - 15% Discount:130");
    expect(names.some(n => n.includes(":40"))).toBe(false);
    expect(names.some(n => /Child/.test(n))).toBe(false);
  });
  it("does not offer truck bundles or penalties to cars", () => {
    const names = extraOptions(rows, { category: "Premium Compact", vehicle_type: "Car" }, 3).map(o => o.name);
    expect(names.some(n => /Bundle|Smoking|Cleaning|One Way/.test(n))).toBe(false);
    expect(names).toContain("Child Seat");
  });
  const cfg = {
    AKL: { hours: [0,1,2,3,4,5,6].map(day => ({ day, closed: false, open: "08:00", close: "17:00", am_from: "07:00", am_until: "08:00", pm_from: "17:00", pm_until: "18:00" })), after_hours: false, fee: 0 },
    AAP: { hours: [0,1,2,3,4,5,6].map(day => ({ day, closed: false, open: "08:00", close: "17:00", am_from: "00:00", am_until: "07:55", pm_from: "17:00", pm_until: "23:55" })), after_hours: true, fee: 30 },
    WLG: { hours: [1,2,3,4,5,6].map(day => ({ day, closed: false, open: "08:00", close: "17:00" })), after_hours: true, fee: 30 },
  };
  it("charges the configured fee for each after-hours pickup and return", () => {
    expect(afterHours(cfg, "AAP", "2026-12-10T06:00", "2026-12-12T20:00").total).toBe(60);
    expect(afterHours(cfg, "AAP", "2026-12-10T09:00", "2026-12-12T20:00").total).toBe(30);
    expect(afterHours(cfg, "AAP", "2026-12-10T08:00", "2026-12-12T17:00").total).toBe(0);
  });
  it("rejects times outside hours where after-hours is off, and closed days", () => {
    expect(() => checkOpen(cfg, "AKL", "2026-12-10T07:30", "2026-12-12T10:00")).toThrow();
    expect(() => checkOpen(cfg, "AKL", "2026-12-10T08:00", "2026-12-12T17:00")).not.toThrow();
    expect(() => checkOpen(cfg, "WLG", "2026-12-13T10:00", "2026-12-14T10:00")).toThrow(); // Sunday
    expect(() => checkOpen(cfg, "CHC", "2026-12-10T03:00", "2026-12-12T23:00")).not.toThrow(); // no hours configured
  });
  it("checks a one-way return against the return branch's hours", () => {
    // Sunday return: Wellington CBD is closed, West Auckland is open.
    expect(() => checkOpen(cfg, "WLG", "2026-12-11T10:00", "2026-12-13T10:00", "AKL")).not.toThrow();
    expect(() => checkOpen(cfg, "AKL", "2026-12-11T10:00", "2026-12-13T10:00", "WLG")).toThrow();
  });
  it("rejects extras not offered for the category", () => {
    const opts = extraOptions(rows, { category: "Premium Compact", vehicle_type: "Car" }, 3);
    expect(() => selectExtras(opts, [{ id: "77", qty: 1 }])).toThrow();
    expect(selectExtras(opts, [{ id: "57", qty: 2 }]).total).toBe(100);
  });
});
