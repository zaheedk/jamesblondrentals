import { test, expect } from 'bun:test';
import { additionalDriverSchema, additionalDriverFromCustomer, draftAllocationPayload, draftSchema, emptyAdditionalDriver, formDataDefaults, type DeskReservation } from '../src/lib/reservation-desk';

const id = '00000000-0000-4000-8000-000000000001';
const other = '00000000-0000-4000-8000-000000000002';
const form = { status:'reservation',pickup_location_id:id,return_location_id:id,category_id:id,vehicle_id:null,pickup_at:'2026-12-10T20:00:00Z',return_at:'2026-12-12T20:00:00Z',customer_first_name:'Test',customer_last_name:'Hirer',customer_email:'',customer_phone:'',driver_age:null,agent_name:'',agent_reference:'',flight_number:'',customer_id:null,customer_mobile:'',customer_dob:null,customer_address:'',customer_city:'',customer_state:'',customer_postcode:'',customer_country:'New Zealand',licence_number:'',licence_issued_in:'',licence_expiry:null,notes:'',cancel_reason:'',request_id:other,revision:1 };

const driver = { ...emptyAdditionalDriver(), first_name: 'Alex', last_name: 'Driver', email: 'ALEX@EXAMPLE.COM', mobile: '0211234567', licence_number: 'DA123456', licence_class: 'Full Class-1' };

test('an additional driver with contact, address and licence details is accepted', () => {
  const parsed = additionalDriverSchema.parse(driver);
  expect(parsed.first_name).toBe('Alex');
  expect(parsed.mobile).toBe('0211234567');
  expect(parsed.licence_number).toBe('DA123456');
  expect(parsed.country).toBe('New Zealand');
});

test('additional drivers require a surname and a valid email when supplied', () => {
  expect(additionalDriverSchema.safeParse({ ...driver, last_name: '' }).success).toBe(false);
  expect(additionalDriverSchema.safeParse({ ...driver, email: 'not-an-email' }).success).toBe(false);
});

test('a booking accepts up to eight additional drivers and rejects a ninth', () => {
  const eight = Array.from({ length: 8 }, (_, index) => ({ ...driver, id: crypto.randomUUID(), last_name: `Driver ${index + 1}` }));
  expect(draftSchema.safeParse({ ...form, form_data: formDataDefaults, additional_drivers: eight }).success).toBe(true);
  expect(draftSchema.safeParse({ ...form, form_data: formDataDefaults, additional_drivers: [...eight, { ...driver, id: crypto.randomUUID() }] }).success).toBe(false);
});

test('moving a reservation retains additional drivers and all RCM-style booking details', () => {
  const details = { ...formDataDefaults, customer_company: 'Example Ltd', customer_fax: '039123456', licence_class: 'Full Class-1', collection_point: 'Airport terminal', travellers: 3, do_not_move: true };
  const saved = { ...form, id, form_data: details, additional_drivers: [driver], source: 'office', pricing_status: 'unpriced' } as DeskReservation;
  const payload = draftAllocationPayload(saved, other, other);
  expect(payload.additional_drivers).toEqual([driver]);
  expect(payload.form_data).toEqual(details);
  expect(payload.vehicle_id).toBe(other);
});

test('a lifetime licence does not require an expiry date', () => {
  expect(additionalDriverSchema.safeParse({ ...driver, licence_lifetime: true, licence_expiry: null }).success).toBe(true);
});

test('selecting an existing customer fills additional-driver contact, address and licence details without replacing the booking driver ID', () => {
  const selected = additionalDriverFromCustomer(driver, { last_name: 'Example', first_name: 'Sam', email: 'SAM@EXAMPLE.COM', phone: '091234567', mobile: '0219876543', dob: '1980-02-03', address: '10 Example Road', city: 'Auckland', suburb: 'Henderson', state_province: 'Auckland', postcode: '0610', country: 'New Zealand', license_number: 'AB123456', license_country: 'New Zealand', license_expiry: '2030-02-03' });
  expect(selected.id).toBe(driver.id);
  expect(selected.last_name).toBe('Example');
  expect(selected.email).toBe('sam@example.com');
  expect(selected.mobile).toBe('0219876543');
  expect(selected.address).toBe('10 Example Road');
  expect(selected.licence_number).toBe('AB123456');
  expect(selected.licence_expiry).toBe('2030-02-03');
  expect(additionalDriverSchema.safeParse(selected).success).toBe(true);
});

test('selecting a different customer clears details absent from their record rather than carrying over another driver licence or contact', () => {
  const selected = additionalDriverFromCustomer({ ...driver, licence_lifetime: true, local_address: 'Old address' }, { last_name: 'Other', first_name: null, email: null, phone: null, mobile: null, dob: null, address: null, city: null, suburb: 'Wellington', state_province: null, postcode: null, country: null, license_number: null, license_country: null, license_expiry: null });
  expect(selected.licence_number).toBe('');
  expect(selected.mobile).toBe('');
  expect(selected.licence_class).toBe('');
  expect(selected.licence_lifetime).toBe(false);
  expect(selected.local_address).toBe('');
  expect(selected.city).toBe('Wellington');
});
