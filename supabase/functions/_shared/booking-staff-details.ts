import type { StaffAccess } from './booking-staff-policy.ts';

// Reads include database metadata; writes must include only editable staff fields.
export function staffEditableDetails(staff: StaffAccess) {
 return {
  first_name: staff.first_name, last_name: staff.last_name,
  username: staff.username, title: staff.title, email: staff.email, phone: staff.phone,
  location_id: staff.location_id, staff_role: staff.staff_role, access_level: staff.access_level,
  permissions: staff.permissions, menus: staff.menus, notes: staff.notes,
  active: staff.active, deleted: staff.deleted,
 };
}