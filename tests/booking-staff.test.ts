import { test, expect } from 'bun:test';
import { staffAllows, staffMenuAllowed, staffSectionAllowed, defaultPermissions, defaultMenus, type StaffAccess } from '../supabase/functions/_shared/booking-staff-policy';
import { staffPasswordError, setStaffPassword } from '../supabase/functions/_shared/booking-staff-password';
import { staffEditableDetails } from '../supabase/functions/_shared/booking-staff-details';
import { setStaffEmail } from '../supabase/functions/_shared/booking-staff-email';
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
test('blank password preserves existing credentials',async()=>{let called=false;expect(await setStaffPassword('staff','',async()=>{called=true;return {error:null};})).toBeNull();expect(called).toBe(false);});
test('password confirmation must match',()=>{expect(staffPasswordError('ExamplePass123','OtherPass123')).toBe('Passwords do not match');expect(staffPasswordError('ExamplePass123','ExamplePass123')).toBeNull();});
test('password boundaries reject too-short and oversized credentials',()=>{expect(staffPasswordError('1234567')).not.toBeNull();expect(staffPasswordError('12345678')).toBeNull();expect(staffPasswordError('x'.repeat(129))).not.toBeNull();});
test('administrator password update targets the saved staff identity',async()=>{let target='';let confirmed=false;let matched=false;expect(await setStaffPassword('saved-staff','ExamplePass123',async(id,attributes)=>{target=id;confirmed=attributes.email_confirm;matched=attributes.password==='ExamplePass123';return {error:null};})).toBeNull();expect(target).toBe('saved-staff');expect(confirmed).toBe(true);expect(matched).toBe(true);});
test('provider failure reports partial save without exposing credentials',async()=>{const message=await setStaffPassword('staff','ExamplePass123',async()=>({error:{message:'ExamplePass123 provider failure'}}));expect(message).toContain('Staff details saved');expect(message).not.toContain('ExamplePass123');});

test('administrator email change updates the matching sign-in account',async()=>{
 let target='';let attributes:unknown;
 const result=await setStaffEmail('saved-staff','old@example.com','New@Example.com',async(id,next)=>{target=id;attributes=next;return {error:null};});
 expect(result).toEqual({changed:true,error:null});expect(target).toBe('saved-staff');expect(attributes).toEqual({email:'new@example.com',email_confirm:true});
});
test('an unchanged email does not rewrite the sign-in account',async()=>{let called=false;const result=await setStaffEmail('staff','same@example.com','Same@Example.com',async()=>{called=true;return {error:null};});expect(result).toEqual({changed:false,error:null});expect(called).toBe(false);});
test('an email rejection prevents the staff details save',async()=>{const result=await setStaffEmail('staff','old@example.com','taken@example.com',async()=>({error:{message:'Email already in use'}}));expect(result.changed).toBe(false);expect(result.error).toContain('Email already in use');});
test('reservation shortcut is hidden without its individual right',()=>{const s=staff('location_operator');expect(staffMenuAllowed(s,'reservation:quick-reservation')).toBe(true);expect(staffMenuAllowed({...s,menus:{...s.menus,'reservation:quick-reservation':false}},'reservation:quick-reservation')).toBe(false);});
test('sheet needs both menu and booking sheet permission',()=>{const s=staff('location_operator');expect(staffMenuAllowed(s,'reservation:sheet')).toBe(true);expect(staffMenuAllowed({...s,permissions:{...s.permissions,booking_sheet:false}},'reservation:sheet')).toBe(false);});
test('report right is independent of access to the report module',()=>{const s=staff('head_office_operator');expect(staffMenuAllowed(s,'report:booking-status-report')).toBe(true);expect(staffMenuAllowed(s,'report:vehicle-overdue-report')).toBe(false);expect(staffMenuAllowed({...s,menus:{...s.menus,reports:false}},'report:booking-status-report')).toBe(false);});
test('financial report cannot be shown without financial rights',()=>{const s=staff('location_manager');const allowed={...s,menus:{...s.menus,'report:monthly-receipts-report':true}};expect(staffMenuAllowed(allowed,'report:monthly-receipts-report')).toBe(true);expect(staffMenuAllowed({...allowed,permissions:{...s.permissions,view_financials:false}},'report:monthly-receipts-report')).toBe(false);});
test('unassigned or unknown menu rights never grant visibility',()=>{expect(staffMenuAllowed(staff('location_operator'),'setup:season')).toBe(false);expect(staffMenuAllowed({...staff('location_operator'),menus:{'setup:unknown':true}},'setup:unknown')).toBe(false);});
test('module disappears when all child rights are denied',()=>{const s=staff('location_operator');expect(staffSectionAllowed(s,'reports')).toBe(true);expect(staffSectionAllowed({...s,menus:{reports:true}},'reports')).toBe(false);});
test('disabled company administrator has no menu access',()=>{const s={...staff('head_office_manager'),staff_role:'company_admin'};expect(staffMenuAllowed(s,'setup:staff')).toBe(true);expect(staffMenuAllowed({...s,active:false},'setup:staff')).toBe(false);});
test('existing staff saves exclude timestamps and all database metadata',()=>{
 const record={...staff('location_manager'),created_at:'2026-12-10T19:00:00Z',updated_at:'2026-12-10T20:00:00Z',unexpected_metadata:'not editable'};
 const details=staffEditableDetails(record);
 expect(Object.keys(details).sort()).toEqual(['first_name','last_name','username','title','email','phone','location_id','staff_role','access_level','permissions','menus','notes','active','deleted'].sort());
 expect(details.location_id).toBe('Hamilton');expect(details.permissions).toEqual(record.permissions);expect(details.menus).toEqual(record.menus);
});
test('staff account actions retain their requested active and deleted values',()=>{
 expect(staffEditableDetails({...staff('location_operator'),active:false}).active).toBe(false);
 expect(staffEditableDetails({...staff('location_operator'),active:false,deleted:true}).deleted).toBe(true);
});
