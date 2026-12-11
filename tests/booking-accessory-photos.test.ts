import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { bookingAccessoryPhoto } from "../src/lib/booking-accessory-photos";

test("booking accessories reuse the existing fleet accessory photographs", () => {
  for (const name of ["Child Seat", "Booster Seat", "Pallet Jack", "Straps & Ratchet", "Hand Trolley", "Large Hand Trolley", "Big Hand Trolley", "Truck Ratchet Straps (Pair)"]) {
    const photo = bookingAccessoryPhoto(name);
    expect(photo).toBeDefined();
    expect(existsSync(`public${photo}`)).toBe(true);
  }
  expect(bookingAccessoryPhoto("Big Hand Trolley")).toBe(bookingAccessoryPhoto("Large Hand Trolley"));
  expect(bookingAccessoryPhoto("Truck Ratchet Straps")).toBe(bookingAccessoryPhoto("Straps & Ratchet"));
});

test("fees without a matching product have no substitute photograph", () => {
  expect(bookingAccessoryPhoto("Security Bond")).toBeUndefined();
  expect(bookingAccessoryPhoto("After Hours Fee")).toBeUndefined();
});