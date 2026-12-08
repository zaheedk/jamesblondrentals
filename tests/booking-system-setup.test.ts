import { test, expect } from 'bun:test';
import { createClient } from '@supabase/supabase-js';
import { configDefaults, validateConfig, rateCoverage, type SetupConfigRecord } from '../src/lib/booking-system-setup';
const payload = (kind: string, data: Record<string, unknown> = {}) => ({ name: 'Reviewed setup', code: '', rcm_id: null, active: true, notes: '', data: { ...configDefaults(kind), ...data } });
const location = '00000000-0000-4000-8000-000000000111';
test('RCM identifiers remain positive original numeric IDs rather than invented strings', () => {
 expect(validateConfig('rental_source', { ...payload('rental_source'), rcm_id: 11 }).rcm_id).toBe(11);
 expect(() => validateConfig('rental_source', { ...payload('rental_source'), rcm_id: 0 })).toThrow();
 expect(() => validateConfig('rental_source', { ...payload('rental_source'), rcm_id: 11.5 })).toThrow();
});
test('setup rejects unrelated fields including any separate web-location setting', () => {
 expect(() => validateConfig('season', payload('season', { location_id: location, start_date: '2026-12-01', end_date: '2027-01-01', web_location: true }))).toThrow('Unsupported');
});
test('season and rate provenance supports supplied locations without inventing a branch', () => {
 expect(validateConfig('season', payload('season', { location_id: null, source_location: 'Mt Wellington', start_date: '2026-12-01', end_date: '2027-01-01' })).data.source_location).toBe('Mt Wellington');
 expect(() => validateConfig('season', payload('season', { location_id: null, source_location: '', start_date: '2026-12-01', end_date: '2027-01-01' }))).toThrow('source name');
});
test('insurance and one-way fee date rules reject partial or reversed ranges', () => {
 expect(validateConfig('insurance', payload('insurance', { fee_type: 'Daily', rate: 30, age_from: 21, age_to: 99 })).data.rate).toBe(30);
 expect(() => validateConfig('insurance', payload('insurance', { fee_type: 'Daily', rate: 30, age_from: 25, age_to: 21 }))).toThrow('age range');
 expect(() => validateConfig('relocation_fee', payload('relocation_fee', { rate: 800, pickup_from: '2026-12-01', pickup_to: '' }))).toThrow('relocation date');
});
test('seasons use real dates, positive half-open intervals and a protected Default fallback', () => {
 expect(() => validateConfig('season', payload('season', { location_id: location, start_date: '2026-12-01', end_date: '2026-12-01' }))).toThrow();
 expect(() => validateConfig('season', payload('season', { location_id: location, start_date: '2026-02-30', end_date: '2026-03-10' }))).toThrow();
 expect(() => validateConfig('season', { ...payload('season', { location_id: location, start_date: '2026-12-01', end_date: '2027-01-01' }), name: 'Default' })).toThrow();
 expect(() => validateConfig('season', payload('season', { location_id: location, start_date: '2026-12-01', end_date: '2027-01-01' }))).not.toThrow();
});
test('RCM zero To Day means open-ended and reversed bands fail', () => {
 expect(validateConfig('rate_band', payload('rate_band', { from_day: 15, to_day: 0 })).data.to_day).toBe(0);
 expect(() => validateConfig('rate_band', payload('rate_band', { from_day: 15, to_day: 14 }))).toThrow();
 expect(() => validateConfig('rate_band', payload('rate_band', { from_day: 0, to_day: 6 }))).toThrow();
});
test('rate coverage reports gaps and missing open-ended duration without fabricating rates', () => {
 const band = (id: string, from: number, to: number): SetupConfigRecord => ({ id, kind: 'rate_band', name: id, code: '', rcm_id: null, active: true, notes: '', revision: 1, data: { from_day: from, to_day: to } });
 expect(rateCoverage([band('a',1,6),band('b',7,0)])).toEqual([]);
 expect(rateCoverage([band('a',1,6),band('b',8,14)])).toEqual(['Duration coverage gap before day 8','No open-ended rate structure']);
});
test('GST-inclusive NZD rental amounts are retained exactly, never uplifted', () => {
 const result = validateConfig('rate',payload('rate',{location_id:location,category_id:location,band_id:location,daily_rate:210,currency:'NZD'}));
 expect(result.data.daily_rate).toBe(210);
 expect(() => validateConfig('rate',payload('rate',{location_id:location,category_id:location,band_id:location,daily_rate:210,currency:'AUD'}))).toThrow('NZD');
});
test('fee rates preserve refunds, percentages stay bounded and caps remain explicit', () => {
 expect(validateConfig('extra_fee',payload('extra_fee',{fee_type:'Fixed',rate:-200})).data.rate).toBe(-200);
 expect(() => validateConfig('extra_fee',payload('extra_fee',{fee_type:'Percentage',rate:101}))).toThrow();
 expect(validateConfig('extra_fee',payload('extra_fee',{fee_type:'Daily',rate:5,max_price:30})).data.max_price).toBe(30);
});
test('bonds cannot become cancellation or recovered-expense classifications', () => {
 expect(() => validateConfig('extra_fee',payload('extra_fee',{fee_type:'Fixed',rate:200,bond:true,cancellation_fee:true}))).toThrow('Keep bonds separate');
 expect(() => validateConfig('extra_fee',payload('extra_fee',{fee_type:'Fixed',rate:200,bond:true,recovered_expense:true}))).toThrow('Keep bonds separate');
});
test('tracked items must also be physical items', () => {
 expect(() => validateConfig('extra_fee',payload('extra_fee',{fee_type:'Fixed',rate:10,trackable_item:true}))).toThrow('physical items');
 expect(() => validateConfig('extra_fee',payload('extra_fee',{fee_type:'Fixed',rate:10,trackable_item:true,item_supplied:true}))).not.toThrow();
});
test('unlimited mileage preserves RCM zeros and zero free km retains commercial excess charges', () => {
 expect(validateConfig('mileage',payload('mileage',{daily_rate:0,included_km:0,unlimited:true,additional_per_km:0,from_day:1,to_day:0})).data.included_km).toBe(0);
 expect(() => validateConfig('mileage',payload('mileage',{daily_rate:0,included_km:0,unlimited:true,additional_per_km:0.1,from_day:1,to_day:0}))).toThrow('zero excess');
 expect(validateConfig('mileage',payload('mileage',{daily_rate:0,included_km:0,unlimited:false,additional_per_km:0.44,from_day:1,to_day:0})).data.additional_per_km).toBe(0.44);
});
test('mileage date eligibility cannot silently apply partial or reversed ranges', () => {
 const d={daily_rate:0,included_km:100,additional_per_km:0.1,from_day:1,to_day:0,date_range:true,pickup_from:'2026-12-01',dropoff_to:'2027-01-01',booking_from:'2026-11-01',booking_to:'2026-12-01'};
 expect(()=>validateConfig('mileage',payload('mileage',d))).not.toThrow();
 expect(()=>validateConfig('mileage',payload('mileage',{...d,booking_to:''}))).toThrow('Complete');
 expect(()=>validateConfig('mileage',payload('mileage',{...d,date_range:false}))).toThrow('Enable');
 expect(()=>validateConfig('mileage',payload('mileage',{...d,booking_to:'2026-10-31'}))).toThrow('Date ranges');
});
test('merchant fees require both an explicit tender flag and a fee reference',()=>{
 expect(()=>validateConfig('tender',payload('tender',{apply_merchant_fee:true}))).toThrow();
 expect(()=>validateConfig('tender',payload('tender',{merchant_fee_id:location}))).toThrow();
 expect(()=>validateConfig('tender',payload('tender',{apply_merchant_fee:true,merchant_fee_id:location}))).not.toThrow();
});
test('states require codes and paired tax fields, rather than inventing a tax rate',()=>{
 expect(()=>validateConfig('state',{...payload('state'),code:'NZ'})).not.toThrow();
 expect(()=>validateConfig('state',{...payload('state',{tax_name:'Local tax'}),code:'NZ'})).toThrow();
 expect(()=>validateConfig('state',{...payload('state',{tax_rate:0}),code:'NZ'})).toThrow();
});
test('referral percentages and contact email are bounded',()=>{
 expect(()=>validateConfig('referral',{...payload('referral',{commission:101}),code:'REF'})).toThrow();
 expect(()=>validateConfig('referral',{...payload('referral',{email:'not-an-email'}),code:'REF'})).toThrow('email');
 expect(()=>validateConfig('referral',{...payload('referral',{commission:15,email:'referral@example.test'}),code:'REF'})).not.toThrow();
});
test('card classifications record only bounded lengths, never card numbers',()=>{
 expect(()=>validateConfig('card_type',payload('card_type',{digits:16}))).not.toThrow();
 expect(()=>validateConfig('card_type',payload('card_type',{digits:20}))).toThrow();
 expect(()=>validateConfig('card_type',payload('card_type',{digits:16,card_number:'4111111111111111'}))).toThrow('Unsupported');
});
const url=process.env.VITE_SUPABASE_URL;const key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
(url&&key?test:test.skip)('anonymous callers cannot read setup/history, write setup or execute its guarded save',async()=>{
 if(!url||!key)throw new Error('Public config unavailable');
 const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 for(const table of ['booking_system_setup','booking_system_setup_history']){
  const read=await client.from(table).select('id');expect(read.data??[]).toEqual([]);expect(read.error).not.toBeNull();
 }
 const save=await client.rpc('booking_system_setup_save',{_kind:'rental_source',_id:crypto.randomUUID(),_revision:0,_payload:payload('rental_source')});expect(save.error).not.toBeNull();
 const insert=await client.from('booking_system_setup').insert({id:crypto.randomUUID(),kind:'rental_source',name:'Denied security probe'});expect(insert.error).not.toBeNull();
});