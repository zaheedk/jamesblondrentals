import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

Deno.test('agreement lookup accepts verified front desk but rejects unrelated customers and failed role reads', async () => {
  const originalServe = Deno.serve;
  const originalFetch = globalThis.fetch;
  const env = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_ANON_KEY', 'RCM_API_KEY', 'RCM_API_SECRET'];
  const saved = env.map(key => Deno.env.get(key));
  let handler: (req: Request) => Promise<Response>;
  let role = 'moderator';
  let roleFailure = false;
  let upstreamCalls = 0;
  let savedBookings: { reservation_reference: string }[] = [{ reservation_reference: '03644192E6C9812' }];
  let sentBody: Record<string, unknown> = {};
  try {
    Deno.env.set('SUPABASE_URL', 'https://test.supabase.co');
    for (const key of env.slice(1)) Deno.env.set(key, 'test-only');
    Object.defineProperty(Deno, 'serve', { configurable: true, writable: true, value: (fn: typeof handler) => { handler = fn; } });
    globalThis.fetch = async (input, init) => {
      const url = String(input instanceof Request ? input.url : input);
      const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
      if (url.includes('/auth/v1/user')) return json({ id: '00000000-0000-4000-8000-000000000001', email: 'staff@example.com', email_confirmed_at: '2026-01-01' });
      if (url.includes('/rest/v1/user_roles')) return roleFailure ? json({ message: 'denied' }, 403) : json([{ role }]);
      if (url.includes('/rest/v1/bookings')) return json(savedBookings);
      if (url.includes('rentalcarmanager.com')) {
        upstreamCalls++;
        sentBody = JSON.parse(String(init?.body));
        return json({ status: 'OK', results: { bookinginfo: [{ reservationno: 34057 }], customerinfo: [{ email: 'customer@example.com' }] } });
      }
      throw new Error(`Unexpected endpoint: ${new URL(url).pathname}`);
    };
    await import('./index.ts');
    const read = (extra: Record<string, unknown> = {}) => handler(new Request('https://test/rcm-proxy', {
      method: 'POST', headers: { Authorization: 'Bearer test-only', 'Content-Type': 'application/json' },
      body: JSON.stringify({ method: 'bookinginfo', reservationno: '34057', ...extra }),
    }));
    assertEquals((await read()).status, 200);
    assertEquals(upstreamCalls, 1);
    assertEquals(sentBody, { method: 'bookinginfo', reservationref: '03644192E6C9812' });
    savedBookings = [{ reservation_reference: '34057' }];
    assertEquals((await read({ lastname: ' He ' })).status, 200);
    assertEquals(sentBody, { method: 'bookinginfo', reservationno: '34057', lastname: 'He' });
    savedBookings = [];
    assertEquals((await read({ lastname: ' He ' })).status, 200);
    assertEquals(sentBody, { method: 'bookinginfo', reservationno: '34057', lastname: 'He' });
    assertEquals((await read({ lastname: 'x'.repeat(101) })).status, 400);
    assertEquals(upstreamCalls, 3);
    role = 'admin';
    assertEquals((await read()).status, 200);
    role = 'user';
    assertEquals((await read()).status, 403);
    assertEquals(upstreamCalls, 4);
    roleFailure = true;
    assertEquals((await read()).status, 503);
    assertEquals(upstreamCalls, 4);
    assertEquals((await handler(new Request('https://test/rcm-proxy', { method: 'POST', body: JSON.stringify({ method: 'bookinginfo', reservationno: '34057' }) }))).status, 401);
  } finally {
    globalThis.fetch = originalFetch;
    Object.defineProperty(Deno, 'serve', { configurable: true, writable: true, value: originalServe });
    env.forEach((key, i) => saved[i] === undefined ? Deno.env.delete(key) : Deno.env.set(key, saved[i]!));
  }
});
