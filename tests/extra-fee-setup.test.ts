import { test, expect } from 'bun:test';
import fees from './fixtures/rcm-extra-fees.json';
import { configDefaults, validateConfig, setupModule } from '../src/lib/booking-system-setup';
const payload = (data: Record<string,unknown>) => ({name:'Test fee',code:'',rcm_id:null,active:true,notes:'',data:{...configDefaults('extra_fee'),...data}});
test('all 98 supplied fee rows remain separate and retain supplied signed amounts',()=>{
 expect(fees).toHaveLength(98);
 expect(fees.filter(f=>f.name==='One Way Fee').map(f=>f.rate)).toEqual([1600,800,700,1100,300]);
 for(const {row,name,...data} of fees) expect(validateConfig('extra_fee',{...payload(data),name}).data.rate).toBe(data.rate);
});
test('supplied percentage discounts are -25 and -1, not positive charges',()=>{
 expect(fees.filter(f=>f.fee_type==='Percentage').map(f=>f.rate)).toEqual([-25,-1]);
 expect(()=>validateConfig('extra_fee',payload({fee_type:'Percentage',rate:-101}))).toThrow();
});
test('security bond refunds preserve -200 and -300 with bond flag separate from fees',()=>{
 expect(fees.filter(f=>f.name==='Security Bond Refund').map(f=>f.rate)).toEqual([-200,-300,-300,-200,-200,-300,-300]);
 expect(fees.filter(f=>f.name==='Security Bond Refund').every(f=>f.bond&&!f.mandatory&&!f.apply_gst)).toBe(true);
});
test('blank group orders and tied orders are valid, negative and fractional orders are rejected',()=>{
 const p=(n:number|null)=>({...payload({}),data:{order_number:n}});
 expect(()=>validateConfig('extra_fee_group',p(null))).not.toThrow();
 expect(()=>validateConfig('extra_fee_group',p(2))).not.toThrow();
 expect(()=>validateConfig('extra_fee_group',p(-1))).toThrow();
 expect(()=>validateConfig('extra_fee_group',p(1.5))).toThrow();
});
test('unexported commission and merchant flags stay unset, never default to no',()=>{
 const d=configDefaults('extra_fee');
 for(const key of ['agency_commission','referral_commission','operator_commission','merchant_service_fee','percentage_on_total','prepaid_fuel','allow_edit_name']) expect(d[key]).toBeNull();
});
test('trackable group capture requires a supplied physical item',()=>{
 expect(()=>validateConfig('extra_fee',payload({fee_type:'Fixed',rate:25,trackable_group:'Baby Seats'}))).toThrow('physical items');
 expect(()=>validateConfig('extra_fee',payload({fee_type:'Fixed',rate:25,trackable_group:'Baby Seats',item_supplied:true}))).not.toThrow();
});
test('trackable item selection accepts exactly the five supplied choices or no item',()=>{
 const choices=['Baby Seats','Car Transporter Heavy Duty Strops','GPS','Hand Trolley','Ratchet Straps'];
 expect(setupModule('extra_fee')?.fields.find(f=>f.key==='trackable_group')?.options).toEqual(choices);
 for(const trackable_group of [...choices,null]) expect(()=>validateConfig('extra_fee',payload({fee_type:'Fixed',rate:25,item_supplied:true,trackable_group}))).not.toThrow();
 expect(()=>validateConfig('extra_fee',payload({fee_type:'Fixed',rate:25,item_supplied:true,trackable_group:'Trailer'}))).toThrow('Choose');
});