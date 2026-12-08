export const reportGroups = ['Daily activity reports', 'Monthly financial reports', 'Hireage and sales reports', 'Other reports'] as const;
export type ReportGroup = typeof reportGroups[number];
export type ReportDefinition = { id: string; name: string; group: ReportGroup; mode: 'table' | 'activity' | 'sheet' | 'revenue' | 'receipts' | 'pending'; dependency?: string; scope?: string };
const entries: [ReportGroup, string[]][] = [
  [reportGroups[0], ['Vehicle Activity Report', 'Vehicle Availability Report', 'Vehicle Scheduling and Availability Report', 'Vehicle Overdue Report', 'Daily Receipts', 'Daily Reservation Revenue Schedule', 'Reservations Due Closed Report', 'Fleet Status', 'Vehicles On Hire by Category', 'New Booking Report', 'Operator Entry Report', 'Booking Status Report', 'Future Rentals Report', 'Vehicle Maintenance Report', 'Missing Mileage / Km Report', 'Reservation Log Report', 'View Notes', 'Extra Items Report', 'Change Vehicles Report', 'Bond Refund Report', 'Online Booking Payments', 'View SMS Text Message', 'User login Logs', 'Agent Booking List', 'Kms travelled', 'Credit Card Vault Log', 'Packages', 'Bookings w/o Authorisations']],
  [reportGroups[1], ['GL Posting Report', 'Operating Control Report', 'Receipts Audit Report', 'Monthly Receipts Report', 'Agencies Commission Report', 'Referrals Commission Report', 'Monthly Utilization Report', 'Invoice Detail Report', 'Accounts Due Report', 'Daily Hireage and Fees', 'Forward Booking Deposits', 'Historical Forward Bookings', 'Quotation Sales Report', 'Refund Report', 'Balance Due Report', 'CDW Sales Report', 'Credit Card Vault Costs', 'Payment Gateway Authorisation Status']],
  [reportGroups[2], ['Sales By Category Report', 'Sales By Source Report', 'Sales By Country Report', 'Bookings Summary', 'Sales By Location', 'Sales By Agent Report', 'Location Ins and Outs Report', 'Quotation Conversion Report', 'Forward Bookings Report', 'Allocated By Operator', 'Forecast Monthly Earnings Report', 'Quotation By Source Report', 'Hireage By Days', 'Sales vs Budget', 'One Way Hire Summary Report', 'Reservations By Extra Fee', 'Rate Discount Report', 'Category Upgrade / Downgrade', 'Sales Chart']],
  [reportGroups[3], ['Birthday Report', 'Customer Sales Report', 'Customer Age Break Down Report', 'Customer List', 'Bookings Export', 'Vehicle Export', 'Rates Export', 'GDPR Customer Management', 'ID Check', 'Booking Days Audit']],
];
export const reportId = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const ready: Record<string, { mode: ReportDefinition['mode']; scope: string }> = {
  'Vehicle Activity Report': { mode: 'activity', scope: 'Pickup/drop-off lists from the independent reservation desk.' },
  'Vehicle Scheduling and Availability Report': { mode: 'sheet', scope: 'Saved allocations on the reservation sheet; not a live availability guarantee.' },
  'Vehicle Overdue Report': { mode: 'table', scope: 'Saved Hired bookings with a scheduled return before the selected as-of time.' },
  'Fleet Status': { mode: 'table', scope: 'Current register status and saved Hired records; not a historical fleet snapshot.' },
  'Vehicles On Hire by Category': { mode: 'table', scope: 'Current saved Hired bookings grouped by category.' },
  'New Booking Report': { mode: 'table', scope: 'New local desk records by creation date; RCM import dates are not original booking dates.' },
  'Booking Status Report': { mode: 'table', scope: 'Saved bookings by pickup date and status.' },
  'Future Rentals Report': { mode: 'table', scope: 'Outstanding reservations by scheduled pickup date.' },
  'Reservation Log Report': { mode: 'table', scope: 'Local desk audit events only; not the full RCM audit history.' },
  'View Notes': { mode: 'table', scope: 'Saved booking notes by pickup date.' },
  'Extra Items Report': { mode: 'table', scope: 'Physical extra-item inventory only; booking usage is not connected.' },
  'Agent Booking List': { mode: 'table', scope: 'Saved agent names/references; no broker financial totals.' },
  'Bookings Summary': { mode: 'table', scope: 'Saved booking counts by status; no financial totals.' },
  'Location Ins and Outs Report': { mode: 'table', scope: 'Scheduled pickups and returns by their own branch and endpoint date.' },
  'Monthly Receipts Report': { mode: 'receipts', scope: 'RCM payment lines by month and payment type from the supplied booking exports; not bank settlement.' },
  'Forward Bookings Report': { mode: 'revenue', scope: 'Dated export rental-value snapshot; historical comparison is recorded hire value, not advance-booking pace.' },
  'One Way Hire Summary Report': { mode: 'table', scope: 'Non-cancelled rental bookings with different pickup/return locations.' },
  'Customer Age Break Down Report': { mode: 'table', scope: 'Booking counts using saved primary-driver ages, not unique customers or youngest-driver history.' },
  'Bookings Export': { mode: 'table', scope: 'Independent desk booking fields only; not a complete RCM-compatible export.' },
  'Vehicle Export': { mode: 'table', scope: 'Current fleet register and stored detail fields.' },
};
function dependency(name: string, group: ReportGroup) {
  if (/Vault|Authorisation|Authorisations/.test(name)) return 'Verified payment-gateway authorisations, token metadata and cost events; never card numbers or tokens.';
  if (/SMS/.test(name)) return 'Booking-linked SMS message and delivery history.';
  if (/login/.test(name)) return 'A dedicated server-side staff login audit log.';
  if (/Mileage|Kms|Booking Days/.test(name)) return 'Booking-level pickup/return odometer readings and charged-day rules.';
  if (/Maintenance/.test(name)) return 'Maintenance bookings, work orders, service completion and cost records.';
  if (/Availability/.test(name)) return 'Reviewed availability rules including all occupancy, turnaround and branch continuity sources.';
  if (/Change Vehicles|Upgrade|Allocated By|Operator Entry/.test(name)) return 'Original operator identity and allocation/change events; import timestamps are not operator history.';
  if (/Quotation/.test(name)) return 'Quote amount, source, original creation date, conversion/release events and conversion definitions.';
  if (/Historical Forward/.test(name)) return 'Historical advance-booking snapshots taken as of the comparison date; final hire exports cannot replace them.';
  if (/Budget/.test(name)) return 'Approved budgets by period and the agreed sales recognition basis.';
  if (/Forecast/.test(name)) return 'Booked rate lines and an agreed daily earned-revenue recognition method.';
  if (/Customer|Birthday|GDPR|ID Check/.test(name)) return 'Reviewed private customer reporting, verification records and retention/deletion rules.';
  if (/Rates Export/.test(name)) return 'Complete authoritative rate configuration and reviewed RCM export columns.';
  if (/Packages/.test(name)) return 'Package definitions and booking-level applied package records.';
  if (/Due Closed/.test(name)) return 'Contract closure state and agreed close-out rules.';
  if (group === reportGroups[1] || /Sales|Revenue|Receipts|Payments|Refund|Fee|Discount/.test(name)) return 'Reconciled booking rate/fee lines, invoices, receipts/refunds and approved accounting mappings; payment acceptance is not settlement.';
  return 'Reviewed report filters, source records and calculation rules.';
}
export const bookingReports: ReportDefinition[] = entries.flatMap(([group, names]) => names.map(name => ({ id: reportId(name), name, group, ...(ready[name] || { mode: 'pending' as const, dependency: dependency(name, group) }) })));