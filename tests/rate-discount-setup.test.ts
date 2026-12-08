import { test, expect } from 'bun:test';
import supplied from './fixtures/rcm-rate-discounts.json';
import { validateConfig, configDefaults, type SetupConfigRecord } from '../src/lib/booking-system-setup';
import { filterRateDiscounts, discountCsv } from '../src/lib/rate-discount-setup';
const records: SetupConfigRecord[] = supplied.map(({row,name,...data})=>({id:String(row),kind:'rate_discount',name,code:'',rcm_id:null,active:true,revision:1,notes:'',data:{...data,...(data.campaign_code==='earlyweekcommercial50'?{min_hours:4,hire_weekdays:'Monday to Thursday',discount_basis:'Hire rates only'}:{})}}));
const payload=(data:Record<string,unknown>)=>({name:'Test discount',code:'',rcm_id:null,active:true,notes:'',data:{...configDefaults('rate_discount'),category_name:'High Roof Van',rate:25,...data}});
test('all 751 supplied source rows validate without merging duplicates',()=>{
 expect(records).toHaveLength(751);
 expect(new Set(supplied.map(r=>r.row)).size).toBe(751);
 for(const r of records) expect(()=>validateConfig('rate_discount',r)).not.toThrow();
 expect(records[76].data).toEqual({...records[77].data,source_row:77});
});
test('the screenshot has 13 EarlyWeek50 and seven EarlyWeek25 entries, all web discounts capped at three days',()=>{
 const early=records.filter(r=>r.name.startsWith('EarlyWeek'));
 expect(early).toHaveLength(20);
 expect(early.filter(r=>r.name==='EarlyWeek50')).toHaveLength(13);
 expect(early.filter(r=>r.name==='EarlyWeek25')).toHaveLength(7);
 for(const r of early){expect(r.data.rate).toBe(r.name==='EarlyWeek50'?50:25);expect(r.data.max_days).toBe(3);expect(r.data.min_days).toBeNull();expect(r.data.web_discount).toBe(true);expect(r.data.pickup_from).toBe('');}
});
test('Double11 keeps the supplied 15 percent, 1–30 days and both exact date ranges',()=>{
 const d=records[0].data;
 expect(d).toMatchObject({rate:15,min_days:1,max_days:30,booking_from:'2026-10-14',booking_to:'2026-12-01',pickup_from:'2026-11-07',dropoff_to:'2026-12-16',campaign_code:'DDJB26',web_discount:null});
 expect(records.filter(r=>r.name==='Double11')).toHaveLength(512);
});
test('2027 pickup filtering retains the 20 undated screenshot entries without inventing 2027 dates',()=>{
 expect(filterRateDiscounts(records,'all','2027','','active')).toHaveLength(20);
 expect(filterRateDiscounts(records,'all','2026','','active')).toHaveLength(751);
 expect(filterRateDiscounts(records,'AKL','2027','','active')).toHaveLength(20);
 expect(filterRateDiscounts(records,'all','all','earlyweekcommercial25','active')).toHaveLength(7);
});
test('discounts reject percentages outside 0–100 and reversed day limits',()=>{
 expect(()=>validateConfig('rate_discount',payload({rate:101}))).toThrow();
 expect(()=>validateConfig('rate_discount',payload({rate:-1}))).toThrow();
 expect(()=>validateConfig('rate_discount',payload({min_days:4,max_days:3}))).toThrow('Maximum days');
});
test('discount date ranges must be complete and chronological',()=>{
 expect(()=>validateConfig('rate_discount',payload({booking_from:'2026-10-14'}))).toThrow('both dates');
 expect(()=>validateConfig('rate_discount',payload({pickup_from:'2026-12-16',dropoff_to:'2026-11-07'}))).toThrow('after');
});
test('CSV exports protect spreadsheet formulas in user-entered campaign codes',()=>{
 const csv=discountCsv([{...records[0],data:{...records[0].data,campaign_code:'=1+1'}}]);
 expect(csv).toContain("'=1+1");
});
const earlyWeek = () => ({...records[722],data:{...records[722].data}});
test('EarlyWeek50 preserves the owner-confirmed 50 percent hire-rate discount',()=>{
 expect(()=>validateConfig('rate_discount',earlyWeek())).not.toThrow();
 const r=earlyWeek();r.data.rate=25;
 expect(()=>validateConfig('rate_discount',r)).toThrow('50%');
});
test('EarlyWeek50 requires exactly the four-hour minimum, never three hours',()=>{
 const r=earlyWeek();expect(r.data.min_hours).toBe(4);
 r.data.min_hours=3;
 expect(()=>validateConfig('rate_discount',r)).toThrow('4 hours');
});
test('EarlyWeek50 retains Monday through Thursday, excluding Friday',()=>{
 const r=earlyWeek();expect(r.data.hire_weekdays).toBe('Monday to Thursday');
 r.data.hire_weekdays='Monday to Friday';
 expect(()=>validateConfig('rate_discount',r)).toThrow();
});
test('EarlyWeek50 is restricted to hire rates, not the booking total or extras',()=>{
 const r=earlyWeek();expect(r.data.discount_basis).toBe('Hire rates only');
 r.data.discount_basis='Booking total';
 expect(()=>validateConfig('rate_discount',r)).toThrow();
});