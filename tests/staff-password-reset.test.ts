import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { isStaffSystemPath } from '../src/lib/booking-host';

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
