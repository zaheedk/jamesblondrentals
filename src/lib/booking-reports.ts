import { isValid, parseISO } from 'date-fns';
import { deskDate, localTime, type DeskReservation, type DeskCategory, type DeskLocation } from './reservation-desk';
import type { FleetVehicle } from '@/components/admin/FleetVehicleEditor';
import type { Tables } from '@/integrations/supabase/types';
import { safeCsvCell } from './safe-csv';

export type ReportFilters = { from: string; to: string; location: string; locationBasis: 'pickup' | 'return' | 'either'; category: string; status: string; search: string; asOf: string };
export type ReportData = { bookings: DeskReservation[]; vehicles: FleetVehicle[]; branches: DeskLocation[]; categories: DeskCategory[]; history: Tables<'booking_reservation_history'>[]; extras: Tables<'fleet_extra_items'>[] };
export type ReportRow = { id: string; bookingId?: string; values: (string | number | null)[] };
export type ReportResult = { columns: string[]; rows: ReportRow[]; basis: string };
export function reportRangeValid(from: string, to: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to) && isValid(parseISO(from)) && isValid(parseISO(to)) && to >= from;
}
const rental = (row: DeskReservation) => ['reservation', 'on_hire', 'returned'].includes(row.status);
const statusLabel = (value: string) => ({ reservation: 'Reservation', on_hire: 'Hired', returned: 'Returned', quotation: 'Quotation draft', cancelled: 'Cancelled' }[value] || value);

export function buildBookingReport(id: string, data: ReportData, filters: ReportFilters): ReportResult {
  const { bookings, vehicles, branches, categories, history, extras } = data;
  const branch = (key: string) => branches.find(item => item.id === key)?.code || key;
  const categoryName = (key: string) => categories.find(item => item.id === key)?.name || key;
  const car = (key: string | null) => vehicles.find(item => item.id === key);
  const inRange = (value: string) => { const date = localTime(value).slice(0, 10); return date >= filters.from && date <= filters.to; };
  const matchesLocation = (row: DeskReservation) => !filters.location || (filters.locationBasis === 'pickup' ? row.pickup_location_id === filters.location : filters.locationBasis === 'return' ? row.return_location_id === filters.location : [row.pickup_location_id, row.return_location_id].includes(filters.location));
  const selected = bookings.filter(row => matchesLocation(row) && (!filters.category || row.category_id === filters.category) && (filters.status === 'all' || row.status === filters.status));
  const search = (rows: ReportRow[]) => rows.filter(row => row.values.join(' ').toLowerCase().includes(filters.search.trim().toLowerCase()));
  const result = (columns: string[], rows: ReportRow[], basis: string): ReportResult => ({ columns, rows: search(rows), basis });
  const bookingColumns = ['Reservation', 'Status', 'Customer', 'Pickup', 'Pickup date/time', 'Return', 'Return date/time', 'Category', 'Registration', 'Agent', 'Agent reference'];
  const bookingRows = (rows: DeskReservation[]): ReportRow[] => rows.sort((a, b) => a.pickup_at.localeCompare(b.pickup_at)).map(row => ({ id: row.id, bookingId: row.id, values: [row.reservation_no, statusLabel(row.status), [row.customer_first_name, row.customer_last_name].filter(Boolean).join(' '), branch(row.pickup_location_id), deskDate(row.pickup_at), branch(row.return_location_id), deskDate(row.return_at), categoryName(row.category_id), car(row.vehicle_id)?.rego || 'Unallocated', row.agent_name, row.agent_reference] }));
  const dated = selected.filter(row => inRange(row.pickup_at));
  const group = (rows: DeskReservation[], key: (row: DeskReservation) => string) => {
    const counts = new Map<string, number>(); rows.forEach(row => counts.set(key(row), (counts.get(key(row)) || 0) + 1));
    return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([name, count]) => ({ id: name, values: [name, count] }));
  };
  if (id === 'vehicle-overdue-report') return result(bookingColumns, bookingRows(selected.filter(row => row.status === 'on_hire' && Date.parse(row.return_at) < Date.parse(filters.asOf))), 'As-of time; saved Hired records only, regardless of pickup date.');
  if (id === 'vehicles-on-hire-by-category') return result(['Category', 'Hired bookings'], group(selected.filter(row => row.status === 'on_hire'), row => categoryName(row.category_id)), 'Current saved Hired status; counts bookings, not historical fleet utilisation.');
  if (id === 'bookings-summary') return result(['Status', 'Bookings'], group(dated, row => statusLabel(row.status)), 'Scheduled pickup date.');
  if (id === 'customer-age-break-down-report') return result(['Primary-driver age', 'Bookings'], group(dated.filter(rental), row => row.driver_age == null ? 'Not recorded' : row.driver_age < 25 ? 'Under 25' : row.driver_age < 35 ? '25–34' : row.driver_age < 50 ? '35–49' : row.driver_age < 65 ? '50–64' : '65+'), 'Scheduled pickup date; one saved primary-driver age per rental booking.');
  if (id === 'location-ins-and-outs-report') {
    const counts = new Map<string, { pickups: number; returns: number }>();
    bookings.filter(row => rental(row) && (!filters.category || row.category_id === filters.category) && (filters.status === 'all' || row.status === filters.status)).forEach(row => {
      for (const [key, date, field] of [[row.pickup_location_id, row.pickup_at, 'pickups'], [row.return_location_id, row.return_at, 'returns']] as const) {
        if (!inRange(date) || (filters.location && key !== filters.location)) continue;
        const count = counts.get(key) || { pickups: 0, returns: 0 }; count[field]++; counts.set(key, count);
      }
    });
    return result(['Location', 'Scheduled pickups', 'Scheduled returns', 'Net scheduled in'], [...counts.entries()].sort(([a], [b]) => branch(a).localeCompare(branch(b))).map(([key, count]) => ({ id: key, values: [branch(key), count.pickups, count.returns, count.returns - count.pickups] })), 'Each scheduled endpoint uses its own location/date, including same-day hires.');
  }
  if (id === 'reservation-log-report') {
    const byId = new Map(selected.map(row => [row.id, row]));
    return result(['Reservation', 'Event date/time', 'Action', 'Changed by', 'Detail'], history.filter(item => byId.has(item.reservation_id) && inRange(item.created_at)).sort((a, b) => b.created_at.localeCompare(a.created_at)).map(item => ({ id: item.id, bookingId: item.reservation_id, values: [byId.get(item.reservation_id)?.reservation_no || '', deskDate(item.created_at), item.action, item.changed_by || 'Import / system', JSON.stringify(item.detail)] })), 'Local audit event date; imported events are import history, not original RCM activity.');
  }
  if (id === 'extra-items-report') return result(['Item', 'Serial number', 'Branch', 'Status', 'Notes'], extras.filter(item => !filters.location || item.branch === branch(filters.location)).map(item => ({ id: item.id, values: [item.name, item.serial_number, item.branch, item.status, item.notes] })), 'Current physical item inventory; no booking usage or availability calculation.');
  if (id === 'fleet-status' || id === 'vehicle-export') {
    const category = categories.find(item => item.id === filters.category);
    const filtered = vehicles.filter(v => (!filters.location || v.branch === branch(filters.location)) && (!category || [category.name, category.code].includes(v.category || '')));
    const columns = ['Registration', 'Make', 'Model', 'Category', 'Branch', 'Register status', 'Saved hired bookings'];
    if (id === 'vehicle-export') columns.push('Year', 'Fleet number', 'VIN', 'Engine number', 'Colour', 'Transmission', 'Fuel type', 'Odometer', 'Inspection due', 'Registration due');
    return result(columns, filtered.map(v => {
      const values: ReportRow['values'] = [v.rego, v.make || '', v.model || '', v.category || '', v.branch || '', v.active ? 'Active' : 'Inactive', bookings.filter(row => row.vehicle_id === v.id && row.status === 'on_hire').length];
      if (id === 'vehicle-export') values.push(v.year, v.details?.fleet_number || '', v.details?.vin || '', v.details?.engine_number || '', v.details?.colour || '', v.details?.transmission || '', v.details?.fuel_type || '', v.details?.odometer ?? null, v.details?.inspection_due || '', v.details?.registration_due || '');
      return { id: v.id, values };
    }), 'Current fleet register; date/status filters do not create historical vehicle snapshots.');
  }
  if (id === 'view-notes') return result(['Reservation', 'Customer', 'Pickup', 'Pickup date/time', 'Notes'], dated.filter(row => row.notes.trim()).map(row => ({ id: row.id, bookingId: row.id, values: [row.reservation_no, `${row.customer_first_name} ${row.customer_last_name}`.trim(), branch(row.pickup_location_id), deskDate(row.pickup_at), row.notes] })), 'Scheduled pickup date; saved notes only.');
  if (id === 'new-booking-report') return result(bookingColumns.concat('Created date/time'), bookingRows(selected.filter(row => !row.source.startsWith('rcm-import-') && inRange(row.created_at))).map(item => ({ ...item, values: [...item.values, deskDate(bookings.find(row => row.id === item.id)?.created_at || filters.asOf)] })), 'Local record creation date; RCM imports excluded because original DateBooked is not in the desk.');
  let rows = dated;
  if (id === 'future-rentals-report') rows = rows.filter(row => row.status === 'reservation' && Date.parse(row.pickup_at) >= Date.parse(filters.asOf));
  if (id === 'one-way-hire-summary-report') rows = rows.filter(row => rental(row) && row.pickup_location_id !== row.return_location_id);
  if (id === 'agent-booking-list') rows = rows.filter(row => row.agent_name.trim() || row.agent_reference.trim());
  if (id === 'bookings-export') return result(bookingColumns.concat('Email', 'Mobile', 'Phone', 'Driver age', 'Flight', 'Notes', 'Record source', 'Pricing status'), bookingRows(rows).map(item => {
    const row = bookings.find(booking => booking.id === item.id);
    return { ...item, values: [...item.values, row?.customer_email || '', row?.customer_mobile || '', row?.customer_phone || '', row?.driver_age ?? null, row?.flight_number || '', row?.notes || '', row?.source || '', row?.pricing_status || ''] };
  }), 'Scheduled pickup date; independent desk fields only.');
  return result(bookingColumns, bookingRows(rows), 'Scheduled pickup date; saved records only.');
}

export function bookingReportCsv(result: ReportResult) {
  return '\uFEFF' + [result.columns, ...result.rows.map(row => row.values)].map(row => row.map(safeCsvCell).join(',')).join('\r\n');
}