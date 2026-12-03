import { test, expect } from "bun:test";
import maintenance from "../docs/interim-maintenance.json";

test("all 26 screenshot maintenance vehicles require staff release", () => {
  expect(maintenance.vehicles).toHaveLength(26);
  expect(new Set(maintenance.vehicles.map(v => v.registration)).size).toBe(26);
  expect(maintenance.vehicles.every(v => v.staff_release_required)).toBe(true);
});

test("long maintenance periods are retained beyond January", () => {
  expect(maintenance.vehicles.find(v => v.registration === "LYP212")?.end_date).toBe("2027-03-02");
  expect(maintenance.vehicles.find(v => v.registration === "LBW113")?.end_date).toBe("2027-02-28");
});

test("clipped maintenance dates are not invented", () => {
  const clipped = maintenance.vehicles.find(v => v.registration === "PJD133");
  expect(clipped?.start_date).toBeNull();
  expect(clipped?.end_date).toBeNull();
  expect(clipped?.staff_release_required).toBe(true);
});