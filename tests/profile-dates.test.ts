import { describe, expect, it } from "vitest";
import { isValidBirthDate, isValidLicenceExpiry, licenceExpiryForBooking } from "@/lib/profile-dates";

describe("licence expiry sent with a booking", () => {
  it("never sends a saved expiry with an incomplete year", () => {
    expect(isValidLicenceExpiry("0237-01-10")).toBe(false);
    expect(licenceExpiryForBooking("0237-01-10")).toBe("");
    expect(licenceExpiryForBooking("0002-06-03")).toBe("");
  });

  it("sends a normal expiry as dd/mm/yyyy and accepts a lifetime licence (year 3000)", () => {
    expect(licenceExpiryForBooking("2037-01-10")).toBe("10/01/2037");
    expect(licenceExpiryForBooking("3000-01-01")).toBe("01/01/3000");
    expect(licenceExpiryForBooking("3001-01-01")).toBe("");
  });

  it("rejects dates that do not exist and empty values", () => {
    expect(licenceExpiryForBooking("2037-02-31")).toBe("");
    expect(licenceExpiryForBooking(null)).toBe("");
  });

  it("accepts only real past birth dates from 1920", () => {
    const today = new Date("2026-12-17T00:00:00Z");
    expect(isValidBirthDate("1961-06-05", today)).toBe(true);
    expect(isValidBirthDate("0961-06-05", today)).toBe(false);
    expect(isValidBirthDate("2027-01-01", today)).toBe(false);
  });
});
