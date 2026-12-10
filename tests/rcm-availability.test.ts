import { describe, expect, it } from "vitest";
import { interpretRcmStep2, rcmStep2Request } from "../supabase/functions/_shared/rcm-availability";

const reply = (available: number) => ({ status: "OK", results: { availablecars: [{ vehiclecategory: "2 Ton Box", available, availablemessage: "Fully booked" }] } });
describe("RCM availability gate", () => {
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
