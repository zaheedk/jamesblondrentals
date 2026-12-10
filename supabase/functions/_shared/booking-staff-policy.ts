import { detailedStaffMenus, staffMenuGroups } from './booking-staff-menu-catalogue.ts';
export const accessLevels = { head_office_manager: 'Head Office Manager', head_office_operator: 'Head Office Operator', location_manager: 'Location Manager', location_operator: 'Location Operator' } as const;
export const staffPermissions = { view_bookings: 'View booking data', new_bookings: 'Create bookings at any location', edit_bookings: 'Update bookings', view_financials: 'View financial data', view_cards: 'Access masked customer cards', charge_cards: 'Charge saved cards', change_rates: 'Change rates on reservations', change_fees: 'Change extra fees and kilometre charges', view_sales: 'View sales information', booking_sheet: 'View the booking sheet', refund_payments: 'Refund verified payments', documents: 'Print and send documents' } as const;
export const staffModuleMenus = { overview: 'Dashboard', reservations: 'Reservations', 'daily-activity': 'Daily activity', reports: 'Reports', vehicles: 'Vehicle maintenance', 'vehicle-status': 'Vehicle status', compliance: 'Compliance', 'system-setup': 'System setup', 'system-parameters': 'System parameters', company: 'Company', locations: 'Locations', 'category-types': 'Category types', categories: 'Categories', agencies: 'Agencies', extras: 'Extra items', staff: 'Users & permissions' } as const;
export const staffMenus = { ...staffModuleMenus, ...detailedStaffMenus };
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
export function defaultMenus() { return Object.fromEntries(Object.keys(staffMenus).map(k => [k, ['overview', 'reservations', 'daily-activity', 'reports', 'reservation:quick-reservation', 'reservation:enquiry', 'reservation:new-quotation', 'reservation:allocate', 'reservation:sheet', 'reservation:vehicle-availability', 'report:vehicle-activity-report', 'report:booking-status-report'].includes(k)])); }

export const reservationViewMenu: Record<string, string> = { enquiry: 'reservation:enquiry', sheet: 'reservation:sheet', unallocated: 'reservation:allocate', quotes: 'reservation:release-quotation', 'vehicle-check': 'reservation:vehicle-availability' };
export function staffMenuAllowed(s: StaffAccess, key: string): boolean {
 if (!s.active || s.deleted) return false;
 if (s.staff_role === 'company_admin') return true;
 if (s.staff_role !== 'standard' || !(key in staffMenus) || s.menus[key] !== true) return false;
 const prefix = key.split(':')[0];
 const parent = prefix === 'reservation' ? 'reservations' : prefix === 'report' ? 'reports' : prefix === 'fleet' ? (key === 'fleet:vehicle-categories' ? 'categories' : key === 'fleet:vehicle-type' ? 'category-types' : 'vehicles') : prefix === 'setup' ? 'system-setup' : null;
 if (parent && s.menus[parent] !== true) return false;
 if (prefix === 'reservation') {
  if (['reservation:quick-reservation','reservation:new-unallocated','reservation:quick-quote','reservation:new-quotation','reservation:quick-by-vehicle','reservation:maintenance'].includes(key)) return s.permissions.new_bookings === true;
  return s.permissions.view_bookings === true && (key !== 'reservation:sheet' || s.permissions.booking_sheet === true);
 }
 if (prefix === 'report') {
  const financial = staffMenuGroups.find(g => g.label === 'Monthly Financial Reports')?.items.some(i => i.key === key) || /sales|revenue|receipt|refund|payment|commission|deposits|fee|discount|vault-cost/.test(key);
  return s.permissions.view_bookings === true && (!financial || s.permissions.view_financials === true) && (!/sales|forecast/.test(key) || s.permissions.view_sales === true);
 }
 return true;
}
export function staffSectionAllowed(s: StaffAccess, key: string): boolean {
 if (!staffMenuAllowed(s,key)) return false;
 if (s.staff_role === 'company_admin') return true;
 if (key === 'staff') return false;
 if (key === 'reservations') return Object.keys(reservationViewMenu).some(v => staffMenuAllowed(s,reservationViewMenu[v])) || staffMenuAllowed(s,'reservation:quick-reservation') || staffMenuAllowed(s,'reservation:new-quotation');
 if (key === 'reports') return Object.keys(detailedStaffMenus).some(k => k.startsWith('report:') && staffMenuAllowed(s,k));
 if (key === 'daily-activity') return s.permissions.view_bookings === true;
 if (key === 'system-setup') return Object.keys(detailedStaffMenus).some(k => k.startsWith('setup:') && staffMenuAllowed(s,k));
 const options: Record<string,string[]> = { vehicles:['fleet:vehicle-update','fleet:fleet-manager'], 'vehicle-status':['reservation:vehicle-status','fleet:update-vehicle-current-location'], compliance:['fleet:registration-inspection','fleet:service-report'], company:['setup:company'], locations:['setup:locations'], 'system-parameters':['setup:system-parameters'], categories:['fleet:vehicle-categories'], 'category-types':['fleet:vehicle-type'], agencies:['setup:agencies'], extras:['fleet:extra-items'] };
 return !options[key] || options[key].some(k => staffMenuAllowed(s,k));
}
