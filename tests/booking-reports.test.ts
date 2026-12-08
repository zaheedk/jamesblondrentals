import { describe, expect, test } from 'bun:test';
import { buildBookingReport, bookingReportCsv, reportRangeValid, type ReportData, type ReportFilters } from '../src/lib/booking-reports';

const booking = (id: string, status = 'reservation', changes: Partial<ReportData['bookings'][number]> = {}) => ({
  id, reservation_no: `#${id}`, status, pickup_at: '2026-12-07T20:00:00Z', return_at: '2026-12-08T03:00:00Z', pickup_location_id: 'akl', return_location_id: 'akl', category_id: 'van', vehicle_id: 'v1', customer_first_name: 'Alex', customer_last_name: 'Example', agent_name: '', agent_reference: '', notes: '', source: 'local', created_at: '2026-12-07T23:00:00Z', driver_age: null, ...changes,
} as ReportData['bookings'][number]);
const data = (bookings: ReportData['bookings']): ReportData => ({
  bookings, vehicles: [{ id: 'v1', rego: 'ABC123', make: 'Toyota', model: 'Hiace', category: 'Van', branch: 'AKL', active: true, details: { odometer: 0 } } as ReportData['vehicles'][number]],
  branches: [{ id: 'akl', code: 'AKL', name: 'West Auckland' }, { id: 'wlg', code: 'WLG', name: 'Wellington' }] as ReportData['branches'],
  categories: [{ id: 'van', name: 'Van', code: 'VAN' }] as ReportData['categories'], history: [], extras: [],
});
const filters: ReportFilters = { from: '2026-12-08', to: '2026-12-08', location: '', locationBasis: 'pickup', category: '', status: 'all', search: '', asOf: '2026-12-08T02:00:00Z' };

describe('independent booking reports', () => {
  test('overdue means saved Hired and return strictly before as-of, not an assumed return', () => {
    const records = data([booking('1', 'on_hire', { return_at: '2026-12-08T01:59:00Z' }), booking('2', 'on_hire', { return_at: filters.asOf }), booking('3', 'returned', { return_at: '2026-12-08T01:00:00Z' }), booking('4', 'reservation', { return_at: '2026-12-08T01:00:00Z' })]);
    expect(buildBookingReport('vehicle-overdue-report', records, filters).rows.map(row => row.id)).toEqual(['1']);
  });
  test('location ins/outs use separate endpoint dates and branches, not pickup filters for both', () => {
    const records = data([booking('1', 'reservation', { return_location_id: 'wlg' }), booking('2', 'cancelled', { return_location_id: 'wlg' })]);
    expect(buildBookingReport('location-ins-and-outs-report', records, filters).rows.map(row => row.values)).toEqual([['AKL', 1, 0, -1], ['WLG', 0, 1, 1]]);
    expect(buildBookingReport('location-ins-and-outs-report', records, { ...filters, location: 'wlg' }).rows[0].values).toEqual(['WLG', 0, 1, 1]);
  });
  test('new booking report excludes RCM import timestamps', () => {
    const records = data([booking('1'), booking('2', 'reservation', { source: 'rcm-import-2026-12-08' })]);
    expect(buildBookingReport('new-booking-report', records, filters).rows.map(row => row.id)).toEqual(['1']);
  });
  test('future rentals exclude elapsed pickups, cancelled and quotes', () => {
    const records = data([booking('1', 'reservation', { pickup_at: '2026-12-08T02:00:00Z' }), booking('2'), booking('3', 'cancelled', { pickup_at: '2026-12-08T03:00:00Z' }), booking('4', 'quotation', { pickup_at: '2026-12-08T03:00:00Z' })]);
    expect(buildBookingReport('future-rentals-report', records, filters).rows.map(row => row.id)).toEqual(['1']);
  });
  test('status and category filters apply before booking summaries', () => {
    const records = data([booking('1'), booking('2', 'on_hire'), booking('3', 'reservation', { category_id: 'car' })]);
    expect(buildBookingReport('bookings-summary', records, { ...filters, status: 'reservation', category: 'van' }).rows.map(row => row.values)).toEqual([['Reservation', 1]]);
  });
  test('one-way report excludes cancelled/quotes and same-branch hires', () => {
    const records = data([booking('1', 'reservation', { return_location_id: 'wlg' }), booking('2', 'cancelled', { return_location_id: 'wlg' }), booking('3'), booking('4', 'quotation', { return_location_id: 'wlg' })]);
    expect(buildBookingReport('one-way-hire-summary-report', records, filters).rows.map(row => row.id)).toEqual(['1']);
  });
  test('age breakdown preserves missing ages and counts bookings, not inferred customers', () => {
    const records = data([booking('1', 'reservation', { driver_age: 24 }), booking('2', 'reservation', { driver_age: 25 }), booking('3')]);
    expect(buildBookingReport('customer-age-break-down-report', records, filters).rows.map(row => row.values)).toEqual([['25–34', 1], ['Not recorded', 1], ['Under 25', 1]]);
  });
  test('booking audit filters by event date rather than pickup date', () => {
    const records = data([booking('1', 'reservation', { pickup_at: '2027-01-01T00:00:00Z' })]);
    records.history = [{ id: 'event', reservation_id: '1', created_at: '2026-12-08T00:00:00Z', action: 'created', detail: {}, changed_by: null }];
    expect(buildBookingReport('reservation-log-report', records, filters).rows.map(row => row.id)).toEqual(['event']);
  });
  test('exports include all matching rows, preserve original numbers and neutralise spreadsheet formulas', () => {
    const records = data(Array.from({ length: 75 }, (_, i) => booking(String(i), 'reservation', { notes: '=HYPERLINK("https://example.invalid")' })));
    const result = buildBookingReport('bookings-export', records, filters);
    const csv = bookingReportCsv(result);
    expect(result.rows.length).toBe(75);
    expect(csv.split('\r\n').length).toBe(76);
    expect(csv).toContain('"#0"');
    expect(csv).toContain('"\'=HYPERLINK');
    expect(buildBookingReport('bookings-export', records, { ...filters, search: '#74' }).rows.length).toBe(1);
  });
  test('invalid and reversed date ranges cannot run', () => {
    expect(reportRangeValid('2026-12-08', '2026-12-08')).toBe(true);
    expect(reportRangeValid('2026-12-09', '2026-12-08')).toBe(false);
    expect(reportRangeValid('2026-02-30', '2026-12-08')).toBe(false);
    expect(reportRangeValid('', '')).toBe(false);
  });
});