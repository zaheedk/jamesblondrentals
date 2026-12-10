import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@3.23.8';
import { authenticateStaff, normaliseStaffUsername, STAFF_LOGIN_ERROR } from '../_shared/staff-login-policy.ts';

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
});
const Body = z.object({ username: z.string().trim().min(1).max(80), password: z.string().min(1).max(128) }).strict();
const hash = async (value: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))).map(b => b.toString(16).padStart(2, '0')).join('');
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const text = await req.text();
    if (text.length > 2000) return json({ error: STAFF_LOGIN_ERROR }, 400);
    const parsed = Body.safeParse(JSON.parse(text));
    if (!parsed.success) return json({ error: STAFF_LOGIN_ERROR }, 400);
    const url = Deno.env.get('SUPABASE_URL'), anon = Deno.env.get('SUPABASE_ANON_KEY'), key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !anon || !key) return json({ error: 'Staff login is temporarily unavailable' }, 503);
    const options = { auth: { persistSession: false, autoRefreshToken: false } };
    const admin = createClient(url, key, options);
    const caller = createClient(url, anon, options);
    const username = normaliseStaffUsername(parsed.data.username);
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('cf-connecting-ip') || 'unknown';
    for (const [kind, value, limit] of [['ip', ip, 40], ['username', username, 10]] as const) {
      const result = await admin.rpc('booking_staff_login_allow', { _key: `${kind}:${await hash(value)}`, _limit: limit });
      if (result.error) return json({ error: 'Staff login is temporarily unavailable' }, 503);
      if (result.data !== true) return json({ error: 'Too many sign-in attempts. Please try again in 15 minutes.' }, 429);
    }
    const tokens = await authenticateStaff(username, parsed.data.password, async name => {
      // Escape LIKE metacharacters; never disclose username-to-email mappings publicly.
      const escaped = name.replace(/[\\%_]/g, c => `\\${c}`);
      const result = await admin.from('booking_staff_access').select('user_id,email,active,deleted').ilike('username', escaped).limit(2);
      if (result.error) throw new Error(STAFF_LOGIN_ERROR);
      return result.data || [];
    }, async (email, password) => {
      const { data, error } = await caller.auth.signInWithPassword({ email, password });
      return error ? null : data.session;
    });
    return json(tokens);
  } catch {
    // Provider errors and unknown/disabled/ambiguous usernames all have the same response.
    return json({ error: STAFF_LOGIN_ERROR }, 401);
  }
});