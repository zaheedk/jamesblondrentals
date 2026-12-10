export const maintenanceFields = ['customer_first_name', 'customer_last_name', 'customer_email', 'customer_phone', 'customer_id', 'customer_mobile', 'customer_dob', 'customer_address', 'customer_city', 'customer_state', 'customer_postcode', 'customer_country', 'licence_number', 'licence_issued_in', 'licence_expiry', 'driver_age', 'flight_number', 'notes', 'form_data', 'additional_drivers', 'status', 'pickup_location_id', 'return_location_id', 'pickup_at', 'return_at', 'category_id', 'vehicle_id', 'agent_name', 'agent_reference', 'cancel_reason'] as const;
export function maintenanceDetails(value: Record<string, unknown>) {
  return Object.fromEntries(maintenanceFields.filter(key => key in value).map(key => [key, value[key]]));
}
export function maintenanceSource(row: { source?: string; interim_id?: string | null }) {
  return row.source?.startsWith('rcm-import-') === true || !!row.interim_id;
}
export function closedMaintenance(status?: string) {
  return false; // Authorised staff may maintain historical and active booking details.
}