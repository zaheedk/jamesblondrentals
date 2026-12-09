/** Builds the RCM-style TAX INVOICE as a self-contained HTML document. Every value is escaped. */
export type InvoiceLine = { name: string; detail?: string; unit?: number | null; total: number };
export type InvoicePayment = { label: string; date: string; amount: number };
export type InvoiceData = {
  invoiceNo: string; date: string; to: string; reference: string; renterName: string; address: string;
  pickup: string; dropoff: string; vehicle: string; kmsOut: number | null; kmsIn: number | null; fuelOut: string; fuelIn: string;
  lines: InvoiceLine[]; total: number; payments: InvoicePayment[]; balance: number; logoUrl: string; notes?: string;
};
export const JB_COMPANY = { name: 'James Blond', address: ['4004 Gt North Road', 'Glen Eden Auckland NA 0602 New Zealand'], phone: '09 813 4134', email: 'info@jamesblond.co.nz', gst: '140-174-963', bank: '02-0192-0561346-000', freephone: '0800 525 663' };

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
export const money = (n: number) => `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-NZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** NZ GST included in a GST-inclusive total (3/23). */
export const gstIncluded = (total: number) => Math.round(total * 3 / 23 * 100) / 100;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2026-11-26T09:00" → "26/Nov/2026 09:00" (date-only when no time). */
export const invoiceDate = (value: string | null | undefined) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}:\d{2}))?/.exec(value || '');
  return m ? `${m[3]}/${MONTHS[Number(m[2]) - 1]}/${m[1]}${m[4] ? ` ${m[4]}` : ''}` : (value || '');
};

export function invoiceHtml(d: InvoiceData) {
  const row = (label: string, value: string) => `<tr><td class="l">${esc(label)}</td><td>${esc(value)}</td></tr>`;
  const distance = d.kmsOut != null && d.kmsIn != null ? String(Math.max(0, d.kmsIn - d.kmsOut)) : '';
  return `<!doctype html><html><head><meta charset="utf-8"><title>Invoice ${esc(d.invoiceNo)}</title><style>
body{font-family:Segoe UI,Arial,sans-serif;color:#111;max-width:760px;margin:24px auto;padding:0 16px;font-size:14px}
.head{display:flex;justify-content:space-between;border-bottom:1px solid #333;padding-bottom:10px}.head img{height:70px}.co{text-align:right;line-height:1.45}
h1{text-align:center;font-size:17px;margin:10px 0}table{width:100%;border-collapse:collapse}td{padding:4px 2px;vertical-align:top}td.l{width:180px}
.sec{border-top:1px solid #333;margin-top:8px;padding-top:6px}.sec h2{font-size:15px;margin:4px 0}.r{text-align:right;white-space:nowrap}
.tot td{border-top:2px solid #111;font-weight:700}.bal td{border-top:1px solid #111;font-weight:700}.small{font-size:12px}.foot{margin-top:28px;line-height:1.9}
@media print{body{margin:0}}</style></head><body>
<div class="head"><img src="${esc(d.logoUrl)}" alt="James Blond Rentals"><div class="co">${esc(JB_COMPANY.name)}<br>${JB_COMPANY.address.map(esc).join('<br>')}<br>Phone: ${esc(JB_COMPANY.phone)}<br>Email: ${esc(JB_COMPANY.email)}<br>GST: ${esc(JB_COMPANY.gst)}</div></div>
<h1>TAX INVOICE</h1>
<table>${row('INVOICE#:', d.invoiceNo)}${row('Date:', d.date)}${row('To:', d.to)}${row('Account No:', '')}${row('Payment Terms:', '')}${row('Reference #:', d.reference)}${row("Renter's Name:", d.renterName)}${row('Address:', d.address)}</table>
<div class="sec"><h2>Rental Information</h2><table>${row('CONTRACT NO:', d.invoiceNo)}${row('Pickup:', d.pickup)}${row('Dropoff:', d.dropoff)}${row('Vehicle:', d.vehicle)}
<tr><td></td><td class="small">Kms Out: ${esc(d.kmsOut ?? '')} &nbsp; Kms In: ${esc(d.kmsIn ?? '')} &nbsp; Distance Travelled: ${esc(distance)}<br>Fuel Out: ${esc(d.fuelOut)} &nbsp; Fuel In: ${esc(d.fuelIn)}</td></tr></table></div>
<div class="sec"><h2>Rental Rates and Fees</h2><table>${d.lines.map(l => `<tr><td>${esc(l.name)}</td><td class="r">${esc(l.detail ?? (l.unit != null ? money(l.unit) : ''))}</td><td class="r">${esc(money(l.total))}</td></tr>`).join('')}
<tr class="tot"><td>Total Cost of Rental</td><td></td><td class="r">${esc(money(d.total))}</td></tr><tr><td></td><td></td><td class="r">(incl GST of ${esc(money(gstIncluded(d.total)))})</td></tr></table></div>
<div class="sec"><h2>Payment Details</h2><table>${d.payments.map(p => `<tr><td>${esc(p.label)}</td><td>${esc(p.date)}</td><td class="r">${esc(money(p.amount))}</td></tr>`).join('') || '<tr><td colspan="3">No payments recorded.</td></tr>'}
<tr class="bal"><td>Balance Due</td><td></td><td class="r">${esc(money(d.balance))}</td></tr></table></div>
${d.notes ? `<p>${esc(d.notes)}</p>` : ''}<div class="foot">Thanks for renting from James Blond Rentals.<br>Ph ${esc(JB_COMPANY.freephone)} or (09) 813 4134<br>Account Payment Details: ${esc(JB_COMPANY.bank)}</div></body></html>`;
}
