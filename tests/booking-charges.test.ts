import { describe, expect, it } from "vitest";
import { chargesFromBooking, statementFromBooking } from "@/lib/booking-charges";

// Shape taken from a real saved booking reply (insurance and bond), plus a chosen extra.
const insurance = { extrafeeid: 399, fees: 39, isbondfee: false, isinsurancefee: true, isoptionalfee: true, name: "Care Free $500 excess (Excludes windscreen,glass, lens and tyres)", numberofdays: 1, qty: 1, totalfeeamount: 39, type: "Daily" };
const bond = { extrafeeid: 351, fees: 300, isbondfee: true, isinsurancefee: false, isoptionalfee: false, name: "Security Bond", qty: 1, totalfeeamount: 300, type: "Fixed" };
const bundle = { extrafeeid: 386, fees: 40, isbondfee: false, isinsurancefee: false, isoptionalfee: true, name: "100 KMS Bundle - 10% Discount", qty: 2, totalfeeamount: 80, type: "Fixed" };

describe("confirmation page charges come from the saved booking", () => {
  it("shows the insurance that was selected", () => {
    expect(chargesFromBooking([insurance, bond]).insurance).toEqual({ name: insurance.name, amount: 39 });
  });

  it("shows a selected insurance that costs nothing", () => {
    const free = { ...insurance, name: "Easy Rider $3000 excess", fees: 0, totalfeeamount: 0 };
    expect(chargesFromBooking([free, bond]).insurance).toEqual({ name: "Easy Rider $3000 excess", amount: 0 });
  });

  it("shows each extra that was added, with its quantity", () => {
    expect(chargesFromBooking([insurance, bond, bundle]).extras).toEqual([{ name: "100 KMS Bundle - 10% Discount", quantity: 2, price: 40 }]);
  });

  it("keeps the bond as a compulsory fee and never lists insurance or the bond as an extra", () => {
    const charges = chargesFromBooking([insurance, bond, bundle]);
    expect(charges.mandatory).toEqual([{ name: "Security Bond", amount: 300, quantity: 1 }]);
    expect(charges.extras.map((extra) => extra.name)).not.toContain("Security Bond");
    expect(charges.extras.map((extra) => extra.name)).not.toContain(insurance.name);
  });

  it("returns nothing for a booking with no fee list", () => {
    expect(chargesFromBooking(undefined)).toEqual({ insurance: null, extras: [], mandatory: [] });
  });
});

describe("confirmation page statement matches the booking system's confirmation", () => {
  // Shape of the real booking reply for reservation 18345 (rate 0 in its own total field).
  const results = {
    bookinginfo: [{ totalcost: 0, kmcharges_description: "Charge per kms $ 0.44" }],
    rateinfo: [{ numberofdays: 1, dailyrateafterdiscount: 65, discountdescription: "50% discount included -  EarlyWeek50", ratesubtotal: 65 }],
    extrafees: [{ ...insurance, fees: 0, totalfeeamount: 0 }, bundle, bond],
    paymentinfo: [{ paidamount: 50, paymenttype: "Windcave", paymentdate: "settlement date 18/Dec/2026", billinglocation: "West Auckland - Kelston" }],
  };

  it("totals the rate plus every fee, including kilometre bundles", () => {
    expect(statementFromBooking(results).total).toBe(445);
  });

  it("lists the rate with its discount and the per-km charge", () => {
    const s = statementFromBooking(results);
    expect(s.rateLines).toEqual([{ label: "1 day @$65.00 per day (50% discount included - EarlyWeek50)", amount: 65 }]);
    expect(s.kmChargeDescription).toBe("Charge per kms $0.44");
  });

  it("takes payments off the total for the balance due", () => {
    expect(statementFromBooking(results).balance).toBe(395);
  });
});
