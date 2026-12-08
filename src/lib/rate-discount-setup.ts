import type { SetupConfigRecord } from './booking-system-setup';
import { safeCsvCell } from './safe-csv';

export function filterRateDiscounts(records: SetupConfigRecord[], location: string, year: string, search: string, status: string) {
 const start = year === 'all' ? '' : `${year}-01-01`;
 const query = search.trim().toLowerCase();
 return records.filter(r => r.kind === 'rate_discount'
  && (status === 'all' || r.active === (status === 'active'))
  && (location === 'all' || r.data.pickup_location === location || r.data.pickup_location === 'All')
  && (!start || !r.data.dropoff_to || String(r.data.dropoff_to) >= start)
  && [r.name, ...Object.values(r.data)].join(' ').toLowerCase().includes(query));
}
export const discountColumns = [
 ['min_hours','Minimum hours'],['hire_weekdays','Hire weekdays'],['discount_basis','Discount applies to'],['source_row','#'],['pickup_location','Pickup location'],['dropoff_location','Dropoff location'],['name','Discount name'],['rate','Rate'],['category_name','Category'],['web_discount','Web rate discount'],['min_days','Apply over or at'],['max_days','Apply under or at'],['booking_from','Booking date'],['pickup_from','Pickup & dropoff date'],['campaign_code','Campaign code'],
] as const;
export function discountCell(r: SetupConfigRecord, key: string): string {
 const d = r.data;
 if (key === 'name') return r.name;
 if (key === 'rate') return `${d.rate}%`;
 if (key === 'web_discount') return d.web_discount == null ? '—' : d.web_discount ? 'Yes' : 'No';
 if (key === 'min_days' || key === 'max_days') return d[key] == null ? '—' : `${d[key]} days`;
 if (key === 'booking_from') return d.booking_from ? `${d.booking_from} – ${d.booking_to}` : '—';
 if (key === 'pickup_from') return d.pickup_from ? `${d.pickup_from} – ${d.dropoff_to}` : '—';
 return String(d[key] ?? '—') || '—';
}
export function discountCsv(rows: SetupConfigRecord[]) {
 return '\uFEFF' + [discountColumns.map(([,label]) => label), ...rows.map(r => discountColumns.map(([key]) => discountCell(r,key)))].map(row => row.map(safeCsvCell).join(',')).join('\r\n');
}