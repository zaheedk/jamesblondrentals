import { test, expect } from 'bun:test';
import { authenticateStaff, normaliseStaffUsername, STAFF_LOGIN_ERROR, type LoginStaff } from '../supabase/functions/_shared/staff-login-policy';
const staff: LoginStaff = { user_id: 'staff-id', email: 'staff@example.com', active: true, deleted: false };
const session = { access_token: 'test-access', refresh_token: 'test-refresh', user: { id: 'staff-id' } };
test('staff username is trimmed and case insensitive', () => expect(normaliseStaffUsername('  Abizer  ')).toBe('abizer'));
test('username login privately authenticates the matching saved account', async () => {
  let searched = '', authenticated = '';
  const result = await authenticateStaff(' Abizer ', 'test-password', async name => { searched = name; return [staff]; }, async email => { authenticated = email; return session; });
  expect(searched).toBe('abizer'); expect(authenticated).toBe('staff@example.com');
  expect(result).toEqual({ access_token: 'test-access', refresh_token: 'test-refresh' });
  expect(result).not.toHaveProperty('email');
});
for (const [name, matches] of [['unknown', []], ['disabled', [{ ...staff, active: false }]], ['deleted', [{ ...staff, deleted: true }]], ['duplicate', [staff, staff]]] as const) {
  test(`${name} staff cannot authenticate or self-register`, async () => {
    let called = false;
    await expect(authenticateStaff('abizer', 'test-password', async () => [...matches], async () => { called = true; return session; })).rejects.toThrow(STAFF_LOGIN_ERROR);
    expect(called).toBe(false);
  });
}
test('wrong password returns generic failure', async () => { await expect(authenticateStaff('abizer', 'wrong-password', async () => [staff], async () => null)).rejects.toThrow(STAFF_LOGIN_ERROR); });
test('a session belonging to another account is rejected', async () => { await expect(authenticateStaff('abizer', 'test-password', async () => [staff], async () => ({ ...session, user: { id: 'other' } }))).rejects.toThrow(STAFF_LOGIN_ERROR); });