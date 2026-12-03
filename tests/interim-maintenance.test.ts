import { test, expect } from "bun:test";
import maintenance from "../docs/interim-maintenance.json";

test("maintenance history retains all 26 vehicles with 17 still requiring release", () => {
  expect(maintenance.vehicles).toHaveLength(26);
  expect(new Set(maintenance.vehicles.map(v => v.registration)).size).toBe(26);
  expect(maintenance.vehicles.filter(v => v.staff_release_required)).toHaveLength(17);
});

test("long maintenance periods are retained beyond January", () => {
  expect(maintenance.vehicles.find(v => v.registration === "LYP212")?.end_date).toBe("2027-03-02");
  expect(maintenance.vehicles.find(v => v.registration === "LBW113")?.end_date).toBe("2027-02-28");
});

test("clipped maintenance dates are not invented", () => {
  const clipped = maintenance.vehicles.find(v => v.registration === "PJD133");
  expect(clipped?.start_date).toBeNull();
  expect(clipped?.end_date).toBeNull();
  expect(clipped?.staff_release_required).toBe(false);
});

for (const registration of ["PJD133", "JPJ616", "MQZ776", "RLF449", "PUQ670", "HPZ458", "KWZ288", "HPT710", "KNM379"]) {
  test(`${registration} is released by the owner's confirmation`, () => {
    const vehicle = maintenance.vehicles.find(v => v.registration === registration);
    expect(vehicle?.staff_release_required).toBe(false);
    expect(vehicle && "released_at" in vehicle ? vehicle.released_at : undefined).toBe("2026-12-03T20:11:00Z");
  });
}