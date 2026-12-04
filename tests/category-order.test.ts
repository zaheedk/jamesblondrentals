import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  BOOKING_CATEGORY_ORDER,
  CATEGORY_TYPE_ORDER,
  categoryRank,
  compareBookingCategories,
} from "../src/lib/booking-category-order";
import { BOOKING_CATEGORY_ORDER as EDGE_ORDER } from "../supabase/functions/_shared/booking-category-order";

const edgeSource = readFileSync("supabase/functions/_shared/booking-category-order.ts", "utf8");
const clientSource = readFileSync("src/lib/booking-category-order.ts", "utf8");

describe("booking category display order", () => {
  test("website and server share the same category order", () => {
    expect(EDGE_ORDER).toEqual(BOOKING_CATEGORY_ORDER);
    expect(edgeSource).toBe(clientSource);
  });

  test("categories follow the RCM export order: cars, people movers, vans, trucks, utes, trailers", () => {
    const sorted = [
      "Caged Standard Trailer", "2 Ton Tipper", "Premium Compact", "Standard 12 Seat Minibus",
      "Jumbo Van (Diesel)", "Single Cab Ute (Diesel)", "Premium Cargo Van",
    ].sort(compareBookingCategories);
    expect(sorted).toEqual([
      "Premium Compact", "Standard 12 Seat Minibus", "Premium Cargo Van", "Jumbo Van (Diesel)",
      "2 Ton Tipper", "Single Cab Ute (Diesel)", "Caged Standard Trailer",
    ]);
    expect(CATEGORY_TYPE_ORDER).toEqual(["Car", "People Mover", "Standard Van", "Jumbo Van", "Truck", "UTE", "TRAILER"]);
  });

  test("the test category sorts last and unknown categories sort after known ones", () => {
    expect(categoryRank("TESTING - Do not rent")).toBe(BOOKING_CATEGORY_ORDER.length - 1);
    expect(compareBookingCategories("Premium Compact", "TESTING - Do not rent")).toBeLessThan(0);
    expect(compareBookingCategories("Something New", "Premium Compact")).toBeGreaterThan(0);
    expect(compareBookingCategories("Another New", "Something New")).toBeLessThan(0);
  });

  test("truck categories keep the booking system's order, including the tail-lift variants", () => {
    const trucks = [
      "3 Ton Box (19m³-20m³)Tail Lift", "2 Ton Box (9m³ - 12m³)", "2 Ton Tipper",
      "2 Ton Box (16m³-18m³)", "3 Ton Box (16m³-18m³)Tail Lift", "2 Ton Box (9m³-12m³) Tail Lift",
    ].sort(compareBookingCategories);
    expect(trucks).toEqual([
      "2 Ton Box (16m³-18m³)", "2 Ton Box (9m³ - 12m³)", "2 Ton Box (9m³-12m³) Tail Lift",
      "2 Ton Tipper", "3 Ton Box (16m³-18m³)Tail Lift", "3 Ton Box (19m³-20m³)Tail Lift",
    ]);
  });
});
