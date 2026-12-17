import { describe, expect, it } from "vitest";
import { cleanVehicleName, resolveLocationName, vehicleNameDetail } from "@/lib/booking-display";

describe("booking screens show a plain vehicle name", () => {
  it("drops the description markup the booking system appends", () => {
    expect(cleanVehicleName("2 Ton Box (9m³ - 12m³)<p>Box: 3100(L) x 1600(W) x 1800(H)")).toBe("2 Ton Box (9m³ - 12m³)");
    expect(cleanVehicleName("(S) Economy Hatch<br/>Toyota Yaris")).toBe("Economy Hatch");
  });
  it("leaves ordinary names alone and keeps text wrapped in markup", () => {
    expect(cleanVehicleName("Premium Double Cab Ute Diesel")).toBe("Premium Double Cab Ute Diesel");
    expect(cleanVehicleName("<p>12 Seater Minibus</p>")).toBe("12 Seater Minibus");
    expect(cleanVehicleName(undefined)).toBe("");
  });
});

describe("the vehicle description goes on its own line", () => {
  it("returns the text after the name, one line per paragraph", () => {
    expect(vehicleNameDetail("2 Ton Box (9m³ - 12m³)<p>Box: 3100(L) x 1600(W) x 1800(H)")).toBe("Box: 3100(L) x 1600(W) x 1800(H)");
    expect(vehicleNameDetail("3 Ton Box<p>Box: 4500(L)</p><p>Tail lift: 500kg</p>")).toBe("Box: 4500(L)\nTail lift: 500kg");
  });
  it("is empty when the name carries no description", () => {
    expect(vehicleNameDetail("Economy Hatch")).toBe("");
    expect(vehicleNameDetail("<p>12 Seater Minibus</p>")).toBe("");
  });
});

describe("booking screens show the pickup and drop-off branch", () => {
  const branches = [{ id: 1, location: "West Auckland - Kelston" }, { id: "11", name: "Wellington CBD" }];
  it("keeps a name that is already known", () => {
    expect(resolveLocationName("Hamilton", 1, branches)).toBe("Hamilton");
  });
  it("looks the branch up when the name is missing or a placeholder", () => {
    expect(resolveLocationName("", "1", branches)).toBe("West Auckland - Kelston");
    expect(resolveLocationName("Location not available", 11, branches)).toBe("Wellington CBD");
    expect(resolveLocationName("undefined", 99, branches)).toBe("");
  });
});
