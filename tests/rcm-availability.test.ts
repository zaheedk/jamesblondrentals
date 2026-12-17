import { describe, expect, it } from "vitest";
import { applyRcmSearch, confirmNextDates, withoutNextDates, interpretRcmStep2, rcmStep2Request } from "../supabase/functions/_shared/rcm-availability";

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
  it("offers a category RCM confirms even when our own records hold every unit", () => {
    expect(applyRcmSearch([{ category: "2 Ton Box", count: 0, stock: 1, available: false, next_available_date: "2026-12-24T08:00" }], reply(1), true)[0]).toMatchObject({ count: 1, available: true, rcm_check: { result: "available" } });
  });
  it("never offers a category we cannot price or have no usable unit for, whatever RCM says", () => {
    expect(applyRcmSearch([{ category: "2 Ton Box", count: 0, stock: 0, available: false }], reply(1), true)[0]).toMatchObject({ count: 0, available: false });
    expect(applyRcmSearch([{ category: "2 Ton Box", count: 0, stock: 1, available: false, unavailable_message: "Please contact us for a quote." }], reply(1), true)[0]).toMatchObject({ count: 0, available: false });
  });
  it("never offers our own free stock when RCM says it is fully booked", () => {
    expect(applyRcmSearch([{ category: "2 Ton Box", count: 2, stock: 2, available: true }], reply(0), true)[0]).toMatchObject({ count: 0, available: false });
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
  describe("next available dates", () => {
    const check = (result: "available" | "unavailable" | "unchecked") => ({ result, reason: "", checked_at: "" });
    const row = (extra = {}) => ({ category: "2 Ton Box", available: false, next_available_date: "local-guess", next_available_offsets: [1, 2, 3], rcm_check: check("unavailable"), ...extra });
    const dateFor = (offset: number) => `day+${offset}`;
    it("shows the earliest later start that RCM confirms, not our own first guess", async () => {
      const asked: number[] = [];
      const rows = await confirmNextDates([row()], async offset => { asked.push(offset); return reply(offset >= 2 ? 1 : 0); }, dateFor);
      expect(rows[0].next_available_date).toBe("day+2");
      expect(rows[0]).not.toHaveProperty("next_available_offsets");
      expect(asked).toEqual([1, 2, 3]);
    });
    it("shows no date when RCM confirms none or cannot answer", async () => {
      expect((await confirmNextDates([row()], async () => reply(0), dateFor))[0].next_available_date).toBeUndefined();
      expect((await confirmNextDates([row()], async () => null, dateFor))[0].next_available_date).toBeUndefined();
      expect((await confirmNextDates([row()], async () => { throw new Error("down"); }, dateFor))[0].next_available_date).toBeUndefined();
    });
    it("never asks RCM about later dates when the main search was unconfirmed, and never dates an available vehicle", async () => {
      let calls = 0; const snap = async () => { calls++; return reply(1); };
      const rows = await confirmNextDates([row({ rcm_check: check("unchecked") }), row({ category: "Economy", available: true, rcm_check: check("available") })], snap, dateFor);
      expect(rows.map(r => r.next_available_date)).toEqual([undefined, undefined]);
      expect(calls).toBe(0);
    });
    it("fast search never shows an unconfirmed date and flags only rows RCM can still be asked about", () => {
      const rows = withoutNextDates([{ ...row(), next_available_date: "local-guess" }, row({ category: "B", rcm_check: check("unchecked") }), row({ category: "C", next_available_offsets: [] }), row({ category: "D", available: true, rcm_check: check("available") })]);
      expect(rows.map(r => r.next_available_date)).toEqual([undefined, undefined, undefined, undefined]);
      expect(rows.map(r => r.next_date_pending)).toEqual([true, false, false, false]);
      expect(rows[0]).not.toHaveProperty("next_available_offsets");
    });
    it("only asks about dates our own records can honour", async () => {
      const asked: number[] = [];
      const rows = await confirmNextDates([row({ next_available_offsets: [4] })], async offset => { asked.push(offset); return reply(1); }, dateFor);
      expect(asked).toEqual([4]);
      expect(rows[0].next_available_date).toBe("day+4");
    });
  });
});
