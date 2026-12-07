import { test, expect } from 'bun:test';
import { dueState, kmState } from '../src/lib/fleet-management';
import { createClient } from '@supabase/supabase-js';
test('compliance separates overdue, upcoming and missing dates', () => {
 expect(dueState('2026-12-06','2026-12-07')).toBe('overdue');
 expect(dueState('2026-12-07','2026-12-07')).toBe('soon');
 expect(dueState('2027-01-06','2026-12-07')).toBe('soon');
 expect(dueState('2027-01-07','2026-12-07')).toBe('current');
 expect(dueState(null,'2026-12-07')).toBe('missing');
});
test('kilometre checks do not assume an unknown odometer', () => {
 expect(kmState(100000,100000)).toBe('overdue');
 expect(kmState(101000,100000)).toBe('soon');
 expect(kmState(101001,100000)).toBe('current');
 expect(kmState(100000,null)).toBe('missing');
});
const url = process.env.VITE_SUPABASE_URL;
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
const live = url && key ? test : test.skip;
live('anonymous users cannot read private fleet details', async () => {
 if (!url || !key) throw new Error('Public configuration missing');
 const client = createClient(url,key,{ auth: { persistSession:false,autoRefreshToken:false } });
 const result = await client.from('fleet_vehicle_details').select('*');
 expect(result.data ?? []).toEqual([]);
});
live('anonymous users cannot create extra items', async () => {
 if (!url || !key) throw new Error('Public configuration missing');
 const client = createClient(url,key,{ auth: { persistSession:false,autoRefreshToken:false } });
 const result = await client.from('fleet_extra_items').insert({name:'Denied security probe'});
 expect(result.error).not.toBeNull();
});
live('anonymous users cannot save fleet vehicles', async () => {
 if (!url || !key) throw new Error('Public configuration missing');
 const client = createClient(url,key,{ auth: { persistSession:false,autoRefreshToken:false } });
 const result = await client.rpc('fleet_save_vehicle',{_id:null,_vehicle:{rego:'DENIED'},_details:{}});
 expect(result.error).not.toBeNull();
});
