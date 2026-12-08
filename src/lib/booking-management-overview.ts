import { dueState, kmState } from './fleet-management';
import { localTime, type DeskReservation } from './reservation-desk';
import type { FleetVehicle } from '@/components/admin/FleetVehicleEditor';

export type OverviewReservation = Pick<DeskReservation, 'id' | 'reservation_no' | 'customer_first_name' | 'customer_last_name' | 'status' | 'pickup_at' | 'return_at' | 'pickup_location_id' | 'return_location_id' | 'vehicle_id'>;
export type ActivityKind = 'pickups' | 'dropoffs';

// Completion reflects saved booking status, not an assumed elapsed pickup time.
export function activityProgress<T extends OverviewReservation>(rows: T[], kind: ActivityKind, from: string, to = from, location = '') {
  const eligible = rows.filter(row => {
    const day = localTime(kind === 'pickups' ? row.pickup_at : row.return_at).slice(0, 10);
    return ['reservation', 'on_hire', 'returned'].includes(row.status) && day >= from && day <= to && (!location || (kind === 'pickups' ? row.pickup_location_id : row.return_location_id) === location);
  }).sort((a, b) => Date.parse(kind === 'pickups' ? a.pickup_at : a.return_at) - Date.parse(kind === 'pickups' ? b.pickup_at : b.return_at));
  const completed = eligible.filter(row => kind === 'pickups' ? ['on_hire', 'returned'].includes(row.status) : row.status === 'returned');
  const remaining = eligible.filter(row => !completed.some(done => done.id === row.id));
  return { rows: eligible, completed, remaining, total: eligible.length, percent: eligible.length ? completed.length / eligible.length * 100 : 0 };
}

export function dailyActivity(rows: OverviewReservation[], today: string, location = '') {
  const onDay = (value: string) => localTime(value).slice(0, 10) === today;
  const pickups = rows.filter(r => r.status === 'reservation' && onDay(r.pickup_at) && (!location || r.pickup_location_id === location));
  const dropoffs = rows.filter(r => r.status === 'on_hire' && onDay(r.return_at) && (!location || r.return_location_id === location));
  const byTime = (kind: ActivityKind) => (a: OverviewReservation, b: OverviewReservation) => Date.parse(kind === 'pickups' ? a.pickup_at : a.return_at) - Date.parse(kind === 'pickups' ? b.pickup_at : b.return_at);
  return { pickups: pickups.sort(byTime('pickups')), dropoffs: dropoffs.sort(byTime('dropoffs')) };
}

export function activityByHour(rows: OverviewReservation[], kind: ActivityKind) {
  return Array.from({ length: 11 }, (_, index) => {
    const hour = index + 8;
    const count = rows.filter(row => row.status === (kind === 'pickups' ? 'reservation' : 'on_hire') && Number(localTime(kind === 'pickups' ? row.pickup_at : row.return_at).slice(11, 13)) === hour).length;
    return { hour: `${String(hour).padStart(2, '0')}:00`, count };
  });
}

export function forwardBookings(rows: OverviewReservation[], today: string, days: number, location = '') {
  const end = new Date(today + 'T00:00:00Z');
  end.setUTCDate(end.getUTCDate() + days);
  const endKey = end.toISOString().slice(0, 10);
  return rows.filter(row => {
    const date = localTime(row.pickup_at).slice(0, 10);
    return row.status === 'reservation' && date >= today && date <= endKey && (!location || row.pickup_location_id === location);
  });
}

export function fleetUtilisation(vehicles: FleetVehicle[], rows: OverviewReservation[], location = '') {
  const branchVehicles = vehicles.filter(vehicle => !location || vehicle.branch === location);
  const active = branchVehicles.filter(vehicle => vehicle.active);
  const activeIds = new Set(active.map(vehicle => vehicle.id));
  const onHire = new Set(rows.filter(row => row.status === 'on_hire' && row.vehicle_id && activeIds.has(row.vehicle_id)).map(row => row.vehicle_id)).size;
  return { available: active.length - onHire, onHire, offFleet: branchVehicles.length - active.length, total: branchVehicles.length };
}

export function complianceExpiries(vehicles: FleetVehicle[], field: 'registration_due' | 'inspection_due', today: string, location = '') {
  return vehicles.filter(vehicle => {
    const state = dueState(vehicle.details?.[field], today);
    return vehicle.active && (state === 'overdue' || state === 'soon') && (!location || vehicle.branch === location);
  }).sort((a, b) => String(a.details?.[field]).localeCompare(String(b.details?.[field])));
}

export function maintenanceDue(vehicles: FleetVehicle[], location = '') {
  return vehicles.filter(vehicle => {
    const state = kmState(vehicle.details?.service_due_km, vehicle.details?.odometer);
    return vehicle.active && (state === 'overdue' || state === 'soon') && (!location || vehicle.branch === location);
  }).sort((a, b) => ((a.details?.service_due_km || 0) - (a.details?.odometer || 0)) - ((b.details?.service_due_km || 0) - (b.details?.odometer || 0)));
}
