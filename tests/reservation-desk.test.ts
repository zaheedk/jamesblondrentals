import { test, expect } from 'bun:test';
import { createClient } from '@supabase/supabase-js';
import { instant, localTime, draftConflict, draftAllocationPayload, categoryMatches, draftVehicles, draftSchema, isReadOnlyReservation, formDataDefaults, emptyAdditionalDriver, shouldStartSheetDrag, type DeskReservation, type DeskVehicle, type DeskLocation, type DeskCategory } from '../src/lib/reservation-desk';

const id = '00000000-0000-4000-8000-000000000001';
const other = '00000000-0000-4000-8000-000000000002';
const row = { id, status:'reservation', vehicle_id:id, pickup_location_id:id, return_location_id:id, pickup_at:'2026-12-10T20:00:00Z', return_at:'2026-12-12T20:00:00Z' } as DeskReservation;
const vehicle = { id, active:true, category:'VAN', branch:'AKL' } as DeskVehicle;
const category = { id, code:'VAN', name:'Cargo Van' } as DeskCategory;
const location = { id, code:'AKL', name:'West Auckland' } as DeskLocation;
const form = { status:'reservation',pickup_location_id:id,return_location_id:id,category_id:id,vehicle_id:null,pickup_at:row.pickup_at,return_at:row.return_at,customer_first_name:'Test',customer_last_name:'Hirer',customer_email:'',customer_phone:'',driver_age:null,agent_name:'',agent_reference:'',flight_number:'',customer_id:null,customer_mobile:'',customer_dob:null,customer_address:'',customer_city:'',customer_state:'',customer_postcode:'',customer_country:'New Zealand',licence_number:'',licence_issued_in:'',licence_expiry:null,notes:'',cancel_reason:'',request_id:other,revision:1 };

test('moving a booking retains every driver field and its linked customer', () => {
  const driver = { customer_id: other, customer_mobile: '0211234567', customer_dob: '1985-03-14', customer_address: '123 Test Street', customer_city: 'Auckland', customer_state: 'Auckland', customer_postcode: '0602', customer_country: 'Australia', licence_number: 'TEST1234', licence_issued_in: 'Australia', licence_expiry: '2030-03-14' };
  const saved = { ...row, ...form, ...driver, vehicle_id: id, source: 'office', pricing_status: 'unpriced' } as DeskReservation;
  const payload = draftAllocationPayload(saved, other, other);
  for (const [key, value] of Object.entries(driver)) expect(payload[key as keyof typeof payload]).toBe(value);
  expect(payload.vehicle_id).toBe(other);
  expect(payload.category_id).toBe(other);
  expect(payload.pickup_at).toBe(saved.pickup_at);
  expect(payload.return_at).toBe(saved.return_at);
  expect(payload.request_id).toBe(saved.request_id);
  expect(payload.revision).toBe(1);
  expect(payload).not.toHaveProperty('source');
  expect(payload).not.toHaveProperty('id');
  expect(payload).not.toHaveProperty('pricing_status');
});

test('moving a booking preserves intentionally empty and nullable driver details', () => {
  const payload = draftAllocationPayload({ ...row, ...form } as DeskReservation, other, id);
  expect(payload.customer_id).toBeNull();
  expect(payload.customer_dob).toBeNull();
  expect(payload.licence_expiry).toBeNull();
  expect(payload.customer_mobile).toBe('');
  expect(payload.customer_address).toBe('');
});

test('NZ pickup times change offset across daylight saving, rather than using a fixed +13', () => {
  expect(instant('2026-12-11T09:00')).toBe('2026-12-10T20:00:00.000Z');
  expect(instant('2027-06-11T09:00')).toBe('2027-06-10T21:00:00.000Z');
  expect(localTime('2027-06-10T21:00:00Z')).toBe('2027-06-11T09:00');
});
test('NZ daylight-saving gap cannot silently change a pickup time', () => {
  expect(() => instant('2026-09-27T02:30')).toThrow('does not exist');
});
test('quotation drafts never hold a vehicle', () => {
  expect(draftConflict(id,row.pickup_at,row.return_at,[{...row,status:'quotation'}])).toBe(false);
  expect(draftSchema.safeParse({...form,status:'quotation',vehicle_id:id}).success).toBe(false);
});
test('cancelled drafts release their draft hold', () => {
  expect(draftConflict(id,row.pickup_at,row.return_at,[{...row,status:'cancelled'}])).toBe(false);
});
test('overlapping assigned drafts cannot be offered again', () => {
  expect(draftConflict(id,'2026-12-11T20:00:00Z','2026-12-13T20:00:00Z',[row])).toBe(true);
});
test('configured turnaround is included while exact adjacent intervals without it are allowed', () => {
  expect(draftConflict(id,row.return_at,'2026-12-13T20:00:00Z',[row])).toBe(false);
  expect(draftConflict(id,row.return_at,'2026-12-13T20:00:00Z',[row],undefined,2)).toBe(true);
});
test('editing a draft excludes only its own hold, not sibling holds', () => {
  expect(draftConflict(id,row.pickup_at,row.return_at,[row],id)).toBe(false);
  expect(draftConflict(id,row.pickup_at,row.return_at,[row,{...row,id:other}],id)).toBe(true);
});
test('vehicles match the registered category code or name, not a fuzzy substring', () => {
  expect(categoryMatches(vehicle,category)).toBe(true);
  expect(categoryMatches({...vehicle,category:'cargo van'},category)).toBe(true);
  expect(categoryMatches({...vehicle,category:'Minivan'},category)).toBe(false);
});
test('draft allocations respect pickup location and previous return location', () => {
  expect(draftVehicles([vehicle],[],category,location,id,row.pickup_at,row.return_at)).toHaveLength(1);
  expect(draftVehicles([{...vehicle,branch:'AAP'}],[],category,location,id,row.pickup_at,row.return_at)).toHaveLength(0);
  expect(draftVehicles([vehicle],[{...row,return_location_id:other}],category,location,id,'2026-12-13T20:00:00Z','2026-12-14T20:00:00Z')).toHaveLength(0);
});
test('draft return location cannot strand the next reservation', () => {
  expect(draftVehicles([vehicle],[{...row,pickup_location_id:other}],category,location,id,'2026-12-08T20:00:00Z','2026-12-09T20:00:00Z')).toHaveLength(0);
});
test('draft cancellation requires a reason', () => {
  expect(draftSchema.safeParse({...form,status:'cancelled'}).success).toBe(false);
  expect(draftSchema.safeParse({...form,status:'cancelled',cancel_reason:'Customer no longer requires vehicle'}).success).toBe(true);
});
test('staff booking details accept hire and return statuses without financial fields', () => {
  expect(draftSchema.safeParse({...form,status:'on_hire'}).success).toBe(true);
  expect(draftSchema.safeParse({...form,status:'returned'}).success).toBe(true);
});
test('all booking sources are editable in staff maintenance', () => {
  expect(isReadOnlyReservation({source:'rcm-import-2026-12-08',status:'reservation'})).toBe(false);
  expect(isReadOnlyReservation({source:'rcm-import-2026-12-08',status:'on_hire'})).toBe(false);
  expect(isReadOnlyReservation({source:'office',status:'cancelled'})).toBe(false);
  expect(isReadOnlyReservation({source:'office',status:'reservation'})).toBe(false);
});
test('drafts validate surname, dates, email and request identity', () => {
  expect(draftSchema.safeParse(form).success).toBe(true);
  expect(draftSchema.safeParse({...form,customer_last_name:''}).success).toBe(false);
  expect(draftSchema.safeParse({...form,return_at:form.pickup_at}).success).toBe(false);
  expect(draftSchema.safeParse({...form,customer_email:'not an email'}).success).toBe(false);
  expect(draftSchema.safeParse({...form,request_id:''}).success).toBe(false);
});
const url=process.env.VITE_SUPABASE_URL; const key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
(url&&key?test:test.skip)('anonymous callers cannot read or save independent reservations or audit history',async()=>{
  if(!url||!key) throw new Error('Public config unavailable');
  const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  for(const table of ['booking_reservations','booking_reservation_history']) {
    const r=await client.from(table).select('*'); expect(r.data??[]).toEqual([]);
  }
  const r=await client.rpc('booking_reservation_save',{_id:null,_data:form}); expect(r.error).not.toBeNull();
});
(url&&key?test:test.skip)('anonymous callers cannot read booking card metadata or provider tokens',async()=>{
  if(!url||!key) throw new Error('Public config unavailable');
  const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  for(const table of ['booking_payment_methods','booking_payment_method_secrets']) {
    const r=await client.from(table).select('*'); expect(r.data??[]).toEqual([]);
  }
});
test('mouse and pen drags start without a press-and-hold delay', () => {
  expect(shouldStartSheetDrag('mouse', 4)).toBe(true);
  expect(shouldStartSheetDrag('mouse', -4)).toBe(true);
  expect(shouldStartSheetDrag('pen', 8)).toBe(true);
  expect(shouldStartSheetDrag('mouse', 3)).toBe(false);
  expect(shouldStartSheetDrag('touch', 20)).toBe(false);
});
test('on-hire and maintenance bookings still prevent overlapping vehicle moves', () => {
  expect(draftConflict(id,row.pickup_at,row.return_at,[{...row,status:'on_hire'}])).toBe(true);
  expect(draftConflict(id,row.pickup_at,row.return_at,[{...row,status:'maintenance'}])).toBe(true);
});

import { hiddenBehindRcm } from '../src/lib/reservation-desk';
test('hides website copies merged into an RCM booking', () => expect(hiddenBehindRcm({ form_data: { merged_into: '#34676' } })).toBe(true));
test('keeps ordinary bookings visible on the sheet', () => expect(hiddenBehindRcm({ form_data: {} })).toBe(false));
