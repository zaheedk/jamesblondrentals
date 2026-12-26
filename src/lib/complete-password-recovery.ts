export const PASSWORD_RECOVERY_DESTINATION = '/member-dashboard?tab=profile';

// Keep the recovery session: updating the password does not require another sign-in.
export async function completePasswordRecovery(
  password: string,
  updatePassword: (password: string) => Promise<{ error: { message: string } | null }>,
  verifyUser: () => Promise<boolean>,
  openAccount: (destination: string) => void,
) {
  const { error } = await updatePassword(password);
  if (error) throw new Error(error.message);
  if (!await verifyUser()) {
    throw new Error('Your password was saved, but your session could not be verified. Please sign in to continue.');
  }
  openAccount(PASSWORD_RECOVERY_DESTINATION);
}
export const PASSWORD_RESET_PAGE = '/reset-password';

// A reset email that returns someone to any other page (the homepage, for older emails)
// must still end on the page where the new password is typed.
export function recoveryRedirect(event: string, pathname: string): string | null {
  return event === 'PASSWORD_RECOVERY' && pathname !== PASSWORD_RESET_PAGE ? PASSWORD_RESET_PAGE : null;
}
