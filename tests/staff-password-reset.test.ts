import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { isStaffSystemPath } from '../src/lib/booking-host';
import { requestStaffPasswordRecovery } from '../supabase/functions/_shared/booking-staff-password';

test('administrator staff recovery emails request the booking system reset page', async () => {
  let sent: unknown;
  await requestStaffPasswordRecovery('staff@example.invalid', async (email, options) => {
    sent = { email, ...options };
    return { error: null };
  });
  expect(sent).toEqual({ email: 'staff@example.invalid', redirectTo: 'https://bookings.jamesblond.co.nz/reset-password' });
});

const staffLoginForm = readFileSync('src/components/auth/StaffLoginForm.tsx', 'utf8');

test('the staff sign-in screen offers a way to start a password reset', () => {
  expect(staffLoginForm).toContain('to="/forgot-password"');
  expect(staffLoginForm).toContain('Forgot password?');
});

test('the password reset pages stay reachable on the booking system address', () => {
  expect(isStaffSystemPath('/forgot-password')).toBe(true);
  expect(isStaffSystemPath('/reset-password')).toBe(true);
});

import { recoveryRedirect } from '../src/lib/complete-password-recovery';

test('a reset link that lands on the homepage is taken to the page where the password is set', () => {
  expect(recoveryRedirect('PASSWORD_RECOVERY', '/')).toBe('/reset-password');
  expect(recoveryRedirect('PASSWORD_RECOVERY', '/reset-password')).toBeNull();
  expect(recoveryRedirect('SIGNED_IN', '/')).toBeNull();
});
