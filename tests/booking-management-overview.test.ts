import { describe, expect, test } from 'bun:test';
import { activityByHour, complianceExpiries, dailyActivity, fleetUtilisation, forwardBookings, maintenanceDue, type OverviewReservation } from '../src/lib/booking-management-overview';
import type { FleetVehicle } from '../src/components/admin/FleetVehicleEditor';

const row = (id: string, status: string, pickup_at: string, return_at: string, vehicle_id: string | null = null, pickup_location_id = 'AKL', return_location_id = pickup_location_id): OverviewReservation => ({
  id, reservation_no: id, customer_first_name: 'Test', customer_last_name: 'Customer', status, pickup_at, return_at, vehicle_id, pickup_location_id, return_location_id,
});
const vehicle = (id: string, active = true, details?: Partial<FleetVehicle['details']>): FleetVehicle => ({ id, rego: id, active, branch: 'AKL', details, make: null, model: null, year: null, category: null, created_at: '', updated_at: '' } as FleetVehicle);

describe('booking management overview', () => {
  const rows = [
    row('pickup', 'reservation', '2026-12-07T20:00:00Z', '2026-12-09T20:00:00Z', 'v1'),
    row('dropoff', 'on_hire', '2026-12-05T20:00:00Z', '2026-12-07T21:00:00Z', 'v2'),
    row('returned', 'returned', '2026-12-07T20:00:00Z', '2026-12-07T21:00:00Z', 'v3'),
    row('cancelled', 'cancelled', '2026-12-07T20:00:00Z', '2026-12-09T20:00:00Z', 'v4'),
  ];
  test('daily activity excludes cancelled and returned bookings', () => {
    const result = dailyActivity(rows, '2026-12-08');
    expect(result.pickups.map(r => r.id)).toEqual(['pickup']);
    expect(result.dropoffs.map(r => r.id)).toEqual(['dropoff']);
  });
  test('location filtering uses pickup and return branches independently', () => {
    const other = row('other', 'reservation', '2026-12-07T20:00:00Z', '2026-12-09T20:00:00Z', null, 'WLG');
    expect(dailyActivity([...rows, other], '2026-12-08', 'WLG').pickups.map(r => r.id)).toEqual(['other']);
    expect(dailyActivity([...rows, other], '2026-12-08', 'WLG').dropoffs).toEqual([]);
  });
  test('hourly activity uses local hours and excludes inactive booking states', () => {
    expect(activityByHour(rows, 'pickups').find(item => item.hour === '09:00')?.count).toBe(1);
    expect(activityByHour(rows, 'dropoffs').find(item => item.hour === '10:00')?.count).toBe(1);
  });
  test('forward bookings include the final day and exclude cancelled records', () => {
    const thirty = row('thirty', 'reservation', '2027-01-07T09:00:00Z', '2027-01-08T09:00:00Z');
    const after = row('after', 'reservation', '2027-01-08T09:00:00Z', '2027-01-09T09:00:00Z');
    expect(forwardBookings([...rows, thirty, after], '2026-12-08', 30).map(r => r.id)).toEqual(['pickup', 'thirty']);
  });
  test('utilisation counts each on-hire vehicle once and keeps off-fleet separate', () => {
    const result = fleetUtilisation([vehicle('v1'), vehicle('v2'), vehicle('v3', false)], [...rows, { ...rows[1], id: 'duplicate-hire' }]);
    expect(result).toEqual({ available: 1, onHire: 1, offFleet: 1, total: 3 });
  });
  test('compliance and maintenance lists contain only active vehicles requiring attention', () => {
    const vehicles = [
      vehicle('overdue', true, { registration_due: '2026-12-01', inspection_due: null, service_due_km: 9000, odometer: 10000 }),
      vehicle('future', true, { registration_due: '2027-03-01', inspection_due: null, service_due_km: 20000, odometer: 10000 }),
      vehicle('inactive', false, { registration_due: '2026-12-01', inspection_due: null, service_due_km: 9000, odometer: 10000 }),
    ];
    expect(complianceExpiries(vehicles, 'registration_due', '2026-12-08').map(v => v.id)).toEqual(['overdue']);
    expect(maintenanceDue(vehicles).map(v => v.id)).toEqual(['overdue']);
  });
});
