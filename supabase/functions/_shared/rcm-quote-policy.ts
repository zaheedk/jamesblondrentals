export const QUOTE_LINK_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;
export const validQuoteToken = (token: string) => /^[a-f0-9]{64}$/.test(token);
export const validQuoteReference = (reference: string) => /^[A-Za-z0-9_-]{1,120}$/.test(reference);
export function quoteLinkMatches(link: { reservation_ref: string; email: string; expires_at: string }, reference: string, liveEmail: string, now = Date.now()) {
  return link.reservation_ref === reference && Date.parse(link.expires_at) > now &&
    Boolean(liveEmail.trim()) && link.email.trim().toLowerCase() === liveEmail.trim().toLowerCase();
}

// A quote link authorises the quote summary only, not a customer record or file.
export function publicQuoteSummary(results: Record<string, unknown>) {
  const booking = Array.isArray(results.bookinginfo) ? results.bookinginfo[0] : null;
  if (!booking || typeof booking !== 'object') throw new Error('Quote unavailable');
  const allowed = ['reservationref','reservationno','vehiclemake','vehiclemodel','vehicledescription1','vehiclecategory','vehicleimage','pickupdate','pickuptime','dropoffdate','dropofftime','pickuplocationname','pickuplocation','dropofflocationname','dropofflocation','numberofdays','dailyrate','totalrateafterdiscount','totalcost','payment','balancedue','isquotation','isclosed','reservationstatus','kmcharges_description'];
  const info: Record<string, unknown> = {};
  for (const key of allowed) if (['string','number','boolean'].includes(typeof booking[key])) info[key] = booking[key];
  const customer = Array.isArray(results.customerinfo) ? results.customerinfo[0] : null;
  const fees = Array.isArray(results.extrafees) ? results.extrafees : [];
  const rates = Array.isArray(results.rateinfo) ? results.rateinfo : [];
  const amount = (v: unknown) => (typeof v === 'number' || typeof v === 'string' ? v : 0);
  return {
    bookinginfo: [info],
    customerinfo: [{ firstname: typeof customer?.firstname === 'string' ? customer.firstname : '' }],
    // Pricing lines only (names, flags, quantities and amounts) so the quote page can list what was quoted.
    extrafees: fees.filter(f => f && typeof f === 'object').map(f => ({
      name: typeof f.name === 'string' ? f.name : '', isbondfee: f.isbondfee === true, isinsurancefee: f.isinsurancefee === true, isoptionalfee: f.isoptionalfee === true,
      qty: amount(f.qty), fees: amount(f.fees), totalfeeamount: amount(f.totalfeeamount),
    })),
    rateinfo: rates.filter(r => r && typeof r === 'object').map(r => ({
      numberofdays: amount(r.numberofdays), numberofhours: amount(r.numberofhours), dailyrateafterdiscount: amount(r.dailyrateafterdiscount),
      discountdescription: typeof r.discountdescription === 'string' ? r.discountdescription : '', ratesubtotal: amount(r.ratesubtotal),
    })),
  };
}