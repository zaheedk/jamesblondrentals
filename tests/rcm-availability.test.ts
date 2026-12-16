import { describe, expect, it } from "vitest";
import { applyRcmSearch, interpretRcmStep2, rcmStep2Request } from "../supabase/functions/_shared/rcm-availability";

const reply = (available: number) => ({ status: "OK", results: { availablecars: [{ vehiclecategory: "2 Ton Box", available, availablemessage: "Fully booked" }] } });
describe("RCM availability gate", () => {
  it("blocks an RCM-unavailable vehicle in Step 2 and removes unverified next dates", () => {
    const rows = applyRcmSearch([{ category: "2 Ton Box", count: 2, available: true, next_available_date: "2027-01-10T09:00" }], reply(0), true);
    expect(rows[0]).toMatchObject({ count: 0, available: false, rcm_check: { result: "unavailable" } });
    expect(rows[0].next_available_date).toBeUndefined();
  });
  it("omits RCM-unavailable vehicles from available-only search", () => {
    expect(applyRcmSearch([{ category: "2 Ton Box", count: 2 }], reply(0), false)).toEqual([]);
  });
  it("never overrides local unavailability when RCM has stock", () => {
    expect(applyRcmSearch([{ category: "2 Ton Box", count: 0, available: false }], reply(1), true)[0]).toMatchObject({ count: 0, available: false });
  });
  it.each([null, { status: "ERR", error: "down" }, { status: "OK", results: {} }, reply(1)])("never offers unconfirmed categories when RCM cannot answer or omits them: %j", data => {
    const local = [{ category: "Economy", count: 2, available: true, next_available_date: "2027-01-10T09:00" }];
    const rows = applyRcmSearch(local, data, true);
    expect(rows[0]).toMatchObject({ count: 0, available: false, rcm_check: { result: "unchecked" }, unavailable_message: "Availability could not be confirmed. Please try again or call us." });
    expect(rows[0].next_available_date).toBeUndefined();
    expect(applyRcmSearch(local, data, false)).toEqual([]);
  });
  it.each([1, 2])("offers local stock only after RCM confirms availability status %i without replacing our rate", status => {
    const rows = applyRcmSearch([{ category: "2 Ton Box", count: 2, available: true, daily_rate: 131 }], reply(status), false);
    expect(rows[0]).toMatchObject({ count: 2, available: true, daily_rate: 131, rcm_check: { result: "available" } });
  });
  it("uses the same fresh RCM reply for category photos", () => {
    const data = { status: "OK", results: { availablecars: [{ vehiclecategory: "2 Ton Box", available: 1, imageurl: "//images.example.com/truck.jpg" }] } };
    expect(applyRcmSearch([{ category: "2 Ton Box", count: 1 }], data, true)[0].image_url).toBe("https://images.example.com/truck.jpg");
  });
  it("refuses when RCM says the category is fully booked", () => expect(interpretRcmStep2(reply(0), "2 Ton Box").result).toBe("unavailable"));
  it("allows when RCM shows the category available", () => expect(interpretRcmStep2(reply(1), "2 ton box").result).toBe("available"));
  it("confirms without a check when RCM errors", () => expect(interpretRcmStep2({ status: "ERR", error: "down" }, "2 Ton Box").result).toBe("unchecked"));
  it("confirms without a check when RCM does not list the category", () => expect(interpretRcmStep2(reply(0), "Economy").result).toBe("unchecked"));
  it("maps branch, dates and the nearest driver age band", () => {
    const setup = { locations: [{ id: 7, location: "Hamilton" }], driverages: [{ id: 1, driverage: 21 }, { id: 2, driverage: 25 }] };
    expect(rcmStep2Request({ branch: "HML", pickup: "2026-12-20T09:30", dropoff: "2026-12-22T16:00", age: 24, category: "x" }, setup))
      .toMatchObject({ pickuplocationid: 7, pickupdate: "20/12/2026", pickuptime: "09:30", dropoffdate: "22/12/2026", ageid: 1 });
  });
});
