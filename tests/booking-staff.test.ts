import { test, expect } from 'bun:test';
import { staffAllows, defaultPermissions, defaultMenus, type StaffAccess } from '../supabase/functions/_shared/booking-staff-policy';
const staff=(level:string):StaffAccess=>({user_id:'staff',first_name:'Test',last_name:'Operator',username:'test',email:'test@example.com',title:'',phone:'',location_id:'Hamilton',staff_role:'standard',access_level:level,permissions:{...defaultPermissions(),charge_cards:true},menus:defaultMenus(),notes:'',active:true,deleted:false,revision:1});
for(const level of ['location_manager','location_operator']) {
 test(`${level} reads only assigned location booking data`,()=>{expect(staffAllows(staff(level),'view_bookings','Hamilton')).toBe(true);expect(staffAllows(staff(level),'view_bookings','West Auckland')).toBe(false);});
 test(`${level} reads only assigned location financial data`,()=>{expect(staffAllows(staff(level),'view_financials','Hamilton')).toBe(true);expect(staffAllows(staff(level),'view_financials','West Auckland')).toBe(false);});
 test(`${level} can create other-location bookings without reading them`,()=>{expect(staffAllows(staff(level),'new_bookings','West Auckland',true)).toBe(true);expect(staffAllows(staff(level),'edit_bookings','West Auckland')).toBe(false);});
}
test('disabled staff cannot create bookings',()=>expect(staffAllows({...staff('location_manager'),active:false},'new_bookings','Hamilton',true)).toBe(false));
test('deleted staff cannot read finances',()=>expect(staffAllows({...staff('location_operator'),deleted:true},'view_financials','Hamilton')).toBe(false));
test('permission and menu denial override location assignment',()=>{expect(staffAllows({...staff('location_manager'),permissions:{}},'view_bookings','Hamilton')).toBe(false);expect(staffAllows({...staff('location_manager'),menus:{}},'view_bookings','Hamilton')).toBe(false);});
test('head office operator can read multiple locations with permission',()=>expect(staffAllows(staff('head_office_operator'),'view_bookings','West Auckland')).toBe(true));
