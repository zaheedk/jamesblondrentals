import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { QUOTE_LINK_LIFETIME_MS, quoteLinkMatches, validQuoteReference, validQuoteToken } from './rcm-quote-policy.ts';

export function quoteAdmin() {
  const url = Deno.env.get('SUPABASE_URL'), key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('Quote access unavailable');
  return createClient(url, key, { auth: { persistSession: false } });
}
export async function quoteHash(value: string) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))).map(b => b.toString(16).padStart(2, '0')).join('');
}
export async function readRcmQuote(reference: string): Promise<Record<string, any>> {
  if (!validQuoteReference(reference)) throw new Error('Invalid reference');
  const key = Deno.env.get('RCM_API_KEY'), secret = Deno.env.get('RCM_API_SECRET');
  if (!key || !secret) throw new Error('Quote service unavailable');
  const body = JSON.stringify(/^\d{1,7}$/.test(reference) ? { method: 'bookinginfo', reservationno: reference } : { method: 'bookinginfo', reservationref: reference });
  const signingKey = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret.trim()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', signingKey, new TextEncoder().encode(body)))).map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  const response = await fetch(`https://apis.rentalcarmanager.com/booking/v3.2/${encodeURIComponent(key.trim())}?apikey=${encodeURIComponent(key.trim())}`, { method: 'POST', headers: { 'Content-Type': 'application/json', signature }, body, signal: AbortSignal.timeout(25000) });
  if (!response.ok) throw new Error('Quote lookup unavailable');
  const result = await response.json();
  if (result?.status !== 'OK' || !result.results?.bookinginfo?.[0] || result.results?.customerinfo?.length !== 1) throw new Error('Quote lookup unavailable');
  return result.results;
}
export async function issueQuoteLink(admin: SupabaseClient, reference: string, expectedEmail?: string) {
  const results = await readRcmQuote(reference);
  const email = String(results.customerinfo[0].email || '').trim().toLowerCase();
  const ref = String(results.bookinginfo[0].reservationref || '');
  if (!validQuoteReference(ref) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || (expectedEmail && email !== expectedEmail.trim().toLowerCase())) throw new Error('Quote email needs staff review');
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32))).map(b => b.toString(16).padStart(2, '0')).join('');
  const { error } = await admin.from('rcm_quote_access').insert({ token_hash: await quoteHash(token), reservation_ref: ref, email, expires_at: new Date(Date.now() + QUOTE_LINK_LIFETIME_MS).toISOString() });
  if (error) throw new Error('Quote link could not be saved');
  // Fragment credentials are not sent in HTTP URLs or ordinary referrers.
  return { url: `https://www.jamesblond.co.nz/complete-booking/${encodeURIComponent(ref)}#quote_token=${token}`, email };
}
export async function verifiedQuote(admin: SupabaseClient, reference: string, token: string) {
  if (!validQuoteToken(token) || !validQuoteReference(reference)) throw new Error('Quote link expired or invalid');
  const { data, error } = await admin.from('rcm_quote_access').select('reservation_ref,email,expires_at').eq('token_hash', await quoteHash(token)).maybeSingle();
  if (error || !data || data.reservation_ref !== reference || !(Date.parse(data.expires_at) > Date.now())) throw new Error('Quote link expired or invalid');
  const results = await readRcmQuote(reference);
  if (!quoteLinkMatches(data, String(results.bookinginfo[0].reservationref), String(results.customerinfo[0].email || ''))) throw new Error('Quote link expired or invalid');
  return results;
}