export const accessLevels = { head_office_manager: 'Head Office Manager', head_office_operator: 'Head Office Operator', location_manager: 'Location Manager', location_operator: 'Location Operator' } as const;
export const staffPermissions = { view_bookings: 'View booking data', new_bookings: 'Create bookings at any location', edit_bookings: 'Update bookings', view_financials: 'View financial data', view_cards: 'Access masked customer cards', charge_cards: 'Charge saved cards', change_rates: 'Change rates on reservations', change_fees: 'Change extra fees and kilometre charges', view_sales: 'View sales information', booking_sheet: 'View the booking sheet', refund_payments: 'Refund verified payments', documents: 'Print and send documents' } as const;
export const staffMenus = { overview: 'Dashboard', reservations: 'Reservations', 'daily-activity': 'Daily activity', reports: 'Reports', vehicles: 'Vehicle maintenance', 'vehicle-status': 'Vehicle status', compliance: 'Compliance', 'system-setup': 'System setup', 'system-parameters': 'System parameters', company: 'Company', locations: 'Locations', 'category-types': 'Category types', categories: 'Categories', agencies: 'Agencies', extras: 'Extra items', staff: 'Users & permissions' } as const;
export type StaffAccess = { user_id: string; first_name: string; last_name: string; username: string; title: string; email: string; phone: string; location_id: string | null; staff_role: string; access_level: string; permissions: Record<string, boolean>; menus: Record<string, boolean>; notes: string; active: boolean; deleted: boolean; revision: number };
export function locationScoped(s: Pick<StaffAccess, 'staff_role' | 'access_level'>) { return s.staff_role !== 'company_admin' && ['location_manager', 'location_operator'].includes(s.access_level); }
export function staffAllows(s: StaffAccess, key: string, location?: string | null, creating = false) {
 if (!s.active || s.deleted) return false;
 if (s.staff_role === 'company_admin') return true;
 if (s.staff_role !== 'standard' || !s.permissions[key] || !s.menus.reservations) return false;
 if (creating) return key === 'new_bookings';
 return !locationScoped(s) || (!!location && s.location_id === location);
}
export function defaultPermissions() { return Object.fromEntries(Object.keys(staffPermissions).map(k => [k, ['view_bookings', 'new_bookings', 'edit_bookings', 'view_financials', 'change_fees', 'booking_sheet', 'documents'].includes(k)])); }
export function defaultMenus() { return Object.fromEntries(Object.keys(staffMenus).map(k => [k, ['overview', 'reservations', 'daily-activity', 'reports'].includes(k)])); }
