import { describe, it, expect } from "vitest";
import src from "../supabase/functions/interim-bookings/source-data.json";
import { afterHours, extraOptions, selectExtras } from "../supabase/functions/interim-bookings/extras";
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
  it("charges $30 for each after-hours pickup and drop-off", () => {
    expect(afterHours("AKL", "2026-12-10T07:30", "2026-12-12T17:30").total).toBe(60);
    expect(afterHours("AKL", "2026-12-10T09:00", "2026-12-12T17:30").total).toBe(30);
    expect(afterHours("AKL", "2026-12-10T08:00", "2026-12-12T17:00").total).toBe(0);
    expect(afterHours("WLGAP", "2026-12-10T03:00", "2026-12-12T23:00").total).toBe(0);
  });
  it("rejects extras not offered for the category", () => {
    const opts = extraOptions(rows, { category: "Premium Compact", vehicle_type: "Car" }, 3);
    expect(() => selectExtras(opts, [{ id: "77", qty: 1 }])).toThrow();
    expect(selectExtras(opts, [{ id: "57", qty: 2 }]).total).toBe(100);
  });
});
