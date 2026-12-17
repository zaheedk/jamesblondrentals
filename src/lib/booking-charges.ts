// What a saved booking was charged for, read from the booking system's own fee list.
// The confirmation page uses this rather than the browser's remembered choices, which
// are cleared once payment succeeds and so vanish on a second read of the page.

export type BookingInsurance = { name: string; amount: number };
export type BookingExtra = { name: string; quantity: number; price: number };
export type BookingFee = { name: string; amount: number; quantity: number };

const money = (value: unknown): number => {
  const n = typeof value === "number" ? value : parseFloat(String(value ?? ""));
  return Number.isFinite(n) ? n : 0;
};
const feeTotal = (fee: Record<string, unknown>) =>
  fee.totalfeeamount !== undefined && fee.totalfeeamount !== null && fee.totalfeeamount !== "" ? money(fee.totalfeeamount) : money(fee.fees);

/** Splits the booking's fee list into the chosen insurance, the chosen extras and the compulsory fees. */
export function chargesFromBooking(extraFees: unknown): { insurance: BookingInsurance | null; extras: BookingExtra[]; mandatory: BookingFee[] } {
  const fees = (Array.isArray(extraFees) ? extraFees : []).filter(
    (fee): fee is Record<string, unknown> => !!fee && typeof fee === "object",
  );
  const named = (fee: Record<string, unknown>) => String(fee.name ?? "").trim();

  const cover = fees.find((fee) => fee.isinsurancefee === true && named(fee));
  const extras = fees
    .filter((fee) => fee.isoptionalfee === true && fee.isinsurancefee !== true && fee.isbondfee !== true && named(fee))
    .map((fee) => {
      const quantity = Math.max(1, Math.round(money(fee.qty)) || 1);
      return { name: named(fee), quantity, price: Math.round((feeTotal(fee) / quantity) * 100) / 100 };
    });
  const mandatory = fees
    .filter((fee) => fee.isoptionalfee !== true && fee.isinsurancefee !== true && named(fee))
    .map((fee) => ({ name: named(fee), amount: feeTotal(fee), quantity: 1 }));

  return { insurance: cover ? { name: named(cover), amount: feeTotal(cover) } : null, extras, mandatory };
}

export type BookingRateLine = { label: string; amount: number };
export type BookingPayment = { label: string; detail: string; amount: number };
export type BookingStatement = {
  rateLines: BookingRateLine[];
  kmChargeDescription: string;
  payments: BookingPayment[];
  total: number | null;
  paid: number;
  balance: number | null;
};

const text = (value: unknown) => String(value ?? "").replace(/\s+/g, " ").trim();
const nzd = (n: number) => `$${n.toFixed(2)}`;

/**
 * The booking's statement the way the booking system's own confirmation lists it: each rate period
 * with its discount, the per-km charge, the total of the rate plus every fee, and each payment.
 * The booking's own `totalcost` can read 0, so the total is rebuilt from its parts.
 */
export function statementFromBooking(results: unknown): BookingStatement {
  const r = (results && typeof results === "object" ? results : {}) as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? v : []).filter((x): x is Record<string, unknown> => !!x && typeof x === "object");
  const info = list(r.bookinginfo)[0] ?? {};

  const rateLines = list(r.rateinfo).map((rate) => {
    const days = money(rate.numberofdays), hours = money(rate.numberofhours);
    const daily = money(rate.dailyrateafterdiscount);
    const period = days > 0 ? `${days} ${days === 1 ? "day" : "days"} @${nzd(daily)} per day` : `${hours} hours`;
    const discount = text(rate.discountdescription);
    return { label: discount ? `${period} (${discount})` : period, amount: money(rate.ratesubtotal) };
  });

  const feesTotal = list(r.extrafees).reduce((sum, fee) => sum + feeTotal(fee), 0);
  const total = rateLines.length > 0 ? Math.round((rateLines.reduce((s, l) => s + l.amount, 0) + feesTotal) * 100) / 100 : null;

  const payments = list(r.paymentinfo).map((p) => ({
    label: text(p.paymenttype) || "Payment",
    detail: [text(p.paymentdate), text(p.billinglocation)].filter(Boolean).join(" "),
    amount: money(p.paidamount),
  }));
  const paid = Math.round(payments.reduce((s, p) => s + p.amount, 0) * 100) / 100;

  return {
    rateLines,
    kmChargeDescription: text(info.kmcharges_description).replace(/\$\s+/, "$"),
    payments,
    total,
    paid,
    balance: total === null ? null : Math.round((total - paid) * 100) / 100,
  };
}
