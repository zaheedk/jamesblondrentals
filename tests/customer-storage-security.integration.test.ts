import { expect, test } from 'bun:test';
import { createClient } from '@supabase/supabase-js';

const url = process.env.VITE_SUPABASE_URL;
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
const run = url && key ? test : test.skip;
run('anonymous visitors cannot list customer document, agreement or inspection files', async () => {
  if (!url || !key) throw new Error('Public test configuration missing');
  const client = createClient(url,key,{ auth: { persistSession:false,autoRefreshToken:false } });
  for (const bucket of ['customer-documents','signed-agreements','vehicle-photos']) {
    const result = await client.storage.from(bucket).list('',{limit:1});
    expect(result.data ?? []).toEqual([]);
  }
});
run('anonymous visitors cannot execute payment updates even with empty input', async () => {
  if (!url || !key) throw new Error('Public test configuration missing');
  const client = createClient(url,key,{ auth: { persistSession:false,autoRefreshToken:false } });
  const result = await client.rpc('update_booking_payment_status_by_reference',{_references:[],_payment_status:'paid',_booking_status:'confirmed'});
  expect(result.error).not.toBeNull();
});
run('deployed customer and office operations reject the anonymous client key', async () => {
  if (!url || !key) throw new Error('Public test configuration missing');
  for (const name of ['upload-vehicle-photo','save-rental-agreement','airwallex-create-payment','airwallex-verify-payment','send-email-resend','send-quote-email','send-transactional-email','send-postmark-email','sync-to-savo','batch-sync-to-savo','create-booking-account','process-infringement','scrape-vehicle-rates','rcm-sync-profile','rcm-save-card','send-booking-update']) {
    const response = await fetch(`${url}/functions/v1/${name}`, { method:'POST', headers:{'Content-Type':'application/json',apikey:key,Authorization:`Bearer ${key}`},body:'{}' });
    expect([401,403].includes(response.status)).toBe(true);
  }
}, 120000);