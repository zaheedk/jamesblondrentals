import { describe, expect, it } from "vitest";
import { hireRate, overlayJbRates, type RateTable } from "../supabase/functions/_shared/jb-hire-rate";
import { brokerRcmSelection } from "../supabase/functions/_shared/broker-jb-policy";
import { bookingPayload } from "../supabase/functions/_shared/rcm-checkout-policy";

const table: RateTable = {
  bands: [{ id: "d1", from: 1, to: 1 }, { id: "d2", from: 2, to: 2 }, { id: "d15", from: 15, to: 21 }, { id: "d22", from: 22, to: 90 }],
  seasons: [{ id: "summer", start: "2026-12-13", end: "2027-02-28", isDefault: false }, { id: "autumn", start: "2027-02-28", end: "2027-05-31", isDefault: false }, { id: "default", start: "", end: "", isDefault: true }],
  categories: new Map([["2tonbox9m312m3", "box"], ["standardmidsize", "car"]]),
  rates: new Map([["box|summer|d1", 150], ["box|summer|d2", 140], ["box|autumn|d2", 100], ["box|default|d1", 90], ["car|summer|d22", 60], ["car|summer|d15", 80]]),
};
const car = { vehiclecategoryid: 29, vehiclecategorytypeid: 12, vehiclecategory: "2 Ton Box (9m³ - 12m³)", available: 1, numberofdays: 1, numberofhours: "0", avgrate: 130, totalratebeforediscount: 130, discounteddailyrate: 65, totalrateafterdiscount: 65, totaldiscountamount: 65 };
const reply = {
  availablecars: [car], seasonalrates: [{ vehiclecategoryid: 29, dailyratebeforediscount: 130, dailyrateafterdiscount: 65, ratesubtotal: 65 }],
  insuranceoptions: [{ id: 399, name: "Care Free", totalinsuranceamount: 39 }], kmcharges: [{ id: 49, description: "Charge per kms $ 0.44", totalamount: 0 }],
  optionalfees: [{ id: 386, name: "100 KMS Bundle", totalfeeamount: 40, qtyapply: true }, { id: 318, name: "Deposit", totalfeeamount: 50, qtyapply: false }],
  mandatoryfees: [{ id: 351, name: "Security Bond", totalfeeamount: 300 }, { id: 7, name: "One Way Fee", totalfeeamount: 150 }, { id: 8, name: "After Hours Fee", totalfeeamount: 35 }],
};

describe("our hire rate on RCM's own reply", () => {
  it("prices each day at its season's rate for RCM's count of days", () => {
    expect(hireRate(table, "2 Ton Box (9m³ - 12m³)", "2027-01-12", 1, false)).toEqual({ daily: 150, rental: 150 });
    expect(hireRate(table, "2 Ton Box (9m³ - 12m³)", "2027-02-27", 2, false)).toEqual({ daily: 120, rental: 240 });
  });
  it("uses the default season where no dated season has a rate, and gives nothing when unpriced", () => {
    expect(hireRate(table, "2 Ton Box (9m³ - 12m³)", "2027-06-10", 1, false)).toEqual({ daily: 90, rental: 90 });
    expect(hireRate(table, "2 Ton Box (9m³ - 12m³)", "2027-06-10", 2, false)).toBeNull();
    expect(hireRate(table, "Unknown", "2027-01-12", 1, false)).toBeNull();
  });
  it("keeps long passenger hires at the 15-21 day rate through the summer peak", () => {
    expect(hireRate(table, "Standard Midsize", "2026-12-20", 22, true)?.rental).toBe(17 * 80 + 5 * 60);
  });
  it("replaces only the hire rate and keeps RCM's discount share and fees", () => {
    const { results, rates } = overlayJbRates(reply, table, "2027-01-12");
    expect(results.availablecars[0]).toMatchObject({ totalratebeforediscount: 150, totalrateafterdiscount: 75, totaldiscountamount: 75, avgrate: 150, discounteddailyrate: 75, numberofdays: 1 });
    expect(results.seasonalrates[0]).toMatchObject({ dailyratebeforediscount: 150, dailyrateafterdiscount: 75, ratesubtotal: 75 });
    expect(results.insuranceoptions).toBe(reply.insuranceoptions);
    expect(results.mandatoryfees).toBe(reply.mandatoryfees);
    expect(rates.get(29)).toEqual({ daily: 150, rcmDaily: 130 });
  });
  it("leaves RCM's reply alone when the rates agree, for hourly hires and for unpriced categories", () => {
    const same = { ...reply, availablecars: [{ ...car, totalratebeforediscount: 150 }] };
    expect(overlayJbRates(same, table, "2027-01-12")).toEqual({ results: same, rates: new Map() });
    const hourly = { ...reply, availablecars: [{ ...car, numberofdays: 0, numberofhours: "4" }] };
    expect(overlayJbRates(hourly, table, "2027-01-12").results).toBe(hourly);
    const other = { ...reply, availablecars: [{ ...car, vehiclecategory: "Premium Wagon" }] };
    expect(overlayJbRates(other, table, "2027-01-12").results).toBe(other);
  });
});

describe("broker choices use RCM's insurance, extras and fees", () => {
  const body = { vehiclecategoryid: 29, insuranceid: 399, extrakmsid: 49, optionalfees: [{ id: 386, qty: 2 }] };
  it("totals RCM's own amounts and separates the bond and one-way fee", () => {
    const sel = brokerRcmSelection(reply, body);
    expect(sel).toMatchObject({ rental: 65, rentalBeforeDiscount: 130, days: 1, insurance: { id: 399, total: 39 }, km: { id: 49, total: 0 }, bond: 300, oneWay: 150, counterFees: 35 });
    expect(sel.extras.total).toBe(80);
  });
  it("refuses ids RCM did not offer and quantities RCM does not allow", () => {
    expect(() => brokerRcmSelection(reply, { ...body, insuranceid: 1 })).toThrow("Invalid insuranceid");
    expect(() => brokerRcmSelection(reply, { ...body, extrakmsid: 5 })).toThrow("Invalid extrakmsid");
    expect(() => brokerRcmSelection(reply, { ...body, optionalfees: [{ id: 318, qty: 2 }] })).toThrow("Invalid optional fee or quantity");
    expect(() => brokerRcmSelection({ ...reply, availablecars: [{ ...car, available: 0 }] }, body)).toThrow("not available");
  });
});

describe("website booking request", () => {
  it("never lets the browser set a rate or discount", () => {
    const out = bookingPayload({ vehiclecategoryid: 29, dailyrate: 1, discountrate: 100, customer: { email: "ann@example.com" } })!;
    expect(out).toMatchObject({ vehiclecategoryid: 29 });
    expect(out).not.toHaveProperty("dailyrate");
    expect(out).not.toHaveProperty("discountrate");
  });
});
