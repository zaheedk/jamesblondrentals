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
