import { expect, test } from 'bun:test';
import { changeOwnPassword, staffPasswordChangeError } from '../src/lib/staff-password-change';

test('a signed-in password change sends the current and new passwords together', async () => {
  let saved: unknown;
  await changeOwnPassword('current-password', 'new-password', 'new-password', async attributes => {
    saved = attributes;
    return { error: null };
  });
  expect(saved).toEqual({ password: 'new-password', current_password: 'current-password' });
});

test('the current password is required before any account update', async () => {
  let called = false;
  await expect(changeOwnPassword('', 'new-password', 'new-password', async () => {
    called = true;
    return { error: null };
  })).rejects.toThrow('Enter your current password');
  expect(called).toBe(false);
});

test('new password rules match the existing eight-character account policy', () => {
  expect(staffPasswordChangeError('current-password', '1234567', '1234567')).toBe('New password must be at least 8 characters');
  expect(staffPasswordChangeError('current-password', '12345678', '12345678')).toBeNull();
  expect(staffPasswordChangeError('current-password', 'x'.repeat(129), 'x'.repeat(129))).toBe('New password must be no more than 128 characters');
});

test('a mismatched confirmation never reaches the account update', async () => {
  let called = false;
  await expect(changeOwnPassword('current-password', 'new-password', 'different-password', async () => {
    called = true;
    return { error: null };
  })).rejects.toThrow('New passwords do not match');
  expect(called).toBe(false);
});

test('an account rejection is shown instead of reporting success', async () => {
  await expect(changeOwnPassword('wrong-password', 'new-password', 'new-password', async () => ({
    error: { message: 'Current password is incorrect' },
  }))).rejects.toThrow('Current password is incorrect');
});
