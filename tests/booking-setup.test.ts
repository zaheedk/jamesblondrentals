import {test,expect} from 'bun:test';
import {createClient} from '@supabase/supabase-js';
import {locationDefaults,categoryDefaults,locationSections,validateSetup,hourSchema,exceptionSchema} from '../src/lib/booking-setup';
test('every location uses a unified online setup without a separate web-location setting',()=>{
 expect(Object.keys(locationDefaults).some(k=>/web|online/.test(k))).toBe(false);
 expect(locationDefaults.allow_pickup).toBe(true);
 expect(locationDefaults.allow_dropoff).toBe(true);
 expect(locationSections.some(s=>s.fields.some(f=>f.key==='notice_hours'))).toBe(true);
});
test('location schedules use Pacific/Auckland rather than a fixed daylight-saving offset',()=>{
 expect(locationDefaults.timezone).toBe('Pacific/Auckland');
 expect(()=>validateSetup('location',{...locationDefaults,timezone:'Invalid/Zone'})).toThrow('Choose a valid time zone');
});
test('city locations cannot offer unattended after-hours returns',()=>{
 expect(()=>validateSetup('location',{...locationDefaults,unattended_return:true,airport_code:''})).toThrow('only available at airport locations');
 expect(validateSetup('location',{...locationDefaults,unattended_return:true,airport_code:'AKL'}).unattended_return).toBe(true);
});
test('category must have a real category type before saving',()=>{
 expect(()=>validateSetup('category',categoryDefaults)).toThrow();
 expect(()=>validateSetup('category',{...categoryDefaults,type_id:'00000000-0000-4000-8000-000000000123'})).not.toThrow();
});
test('hours and dated closures reject invalid intervals',()=>{
 expect(hourSchema.safeParse({day:1,closed:false,open:'17:00',close:'08:00',turnaround_staff:true}).success).toBe(false);
 expect(hourSchema.safeParse({day:0,closed:true,open:'',close:'',turnaround_staff:false}).success).toBe(true);
 expect(exceptionSchema.safeParse({start:'2026-12-26',end:'2026-12-25',closed:true,open:'',close:'',note:''}).success).toBe(false);
});
const url=process.env.VITE_SUPABASE_URL;const key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY||process.env.SUPABASE_ANON_KEY;
(url&&key?test:test.skip)('anonymous callers cannot read private booking setup or save a location',async()=>{
 if(!url||!key)throw new Error('Public config unavailable');
 const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 for(const table of ['booking_location_settings','booking_category_settings','booking_category_types']){
 const result=await client.from(table).select('*');expect(result.data??[]).toEqual([]);expect(result.error).not.toBeNull();
 }
 const save=await client.rpc('booking_save_directory',{_kind:'location',_id:null,_code:'QA-DENIED',_name:'Denied probe',_settings:locationDefaults});expect(save.error).not.toBeNull();
});
