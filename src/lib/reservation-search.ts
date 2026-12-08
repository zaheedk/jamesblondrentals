import type { DeskReservation, DeskVehicle } from './reservation-desk';

export const reservationSearchFields = [
  { key: 'reference', label: 'Reservation no. / reference no.' },
  { key: 'email', label: 'Email' },
  { key: 'surname', label: 'Customer last name' },
  { key: 'rego', label: 'Rego' },
  { key: 'mobile', label: 'Mobile' },
] as const;
export type ReservationSearchField = typeof reservationSearchFields[number]['key'];
export type ReservationSearch = Partial<Record<ReservationSearchField, string>>;
export const hasReservationSearch = (search: ReservationSearch) => Object.values(search).some(value => value?.trim());
const compact = (value: string) => value.replace(/[^a-z0-9]/gi, '').toLowerCase();
export function reservationNumberDigits(reference: string) {
  const value = reference.trim().replace(/^#/, '');
  return value.match(/^(?:[a-z][a-z0-9]*-)?(\d+)$/i)?.[1] || value;
}

export function matchesReservationSearch(row: DeskReservation, search: ReservationSearch, vehicles: DeskVehicle[]) {
  if (!hasReservationSearch(search)) return true;
  const values: Record<ReservationSearchField, string[]> = {
    reference: [row.reservation_no, row.agent_reference],
    email: [row.customer_email],
    surname: [row.customer_last_name],
    rego: [vehicles.find(vehicle => vehicle.id === row.vehicle_id)?.rego || ''],
    mobile: [row.customer_mobile, row.customer_phone],
  };
  return reservationSearchFields.some(({ key }) => {
    const term = search[key]?.trim();
    if (!term) return false;
    if (key === 'reference' && /^\d+$/.test(term)) {
      const digits = reservationNumberDigits(row.reservation_no);
      if (/^\d+$/.test(digits) && digits.replace(/^0+(?=\d)/, '') === term.replace(/^0+(?=\d)/, '')) return true;
    }
    const normalise = key === 'mobile' || key === 'rego' ? compact : (text: string) => text.trim().toLowerCase();
    const needle = normalise(term);
    return needle.length > 0 && values[key].some(value => normalise(value || '').includes(needle));
  });
}