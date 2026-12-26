export interface StaffPasswordChangeAttributes {
  password: string;
  current_password: string;
}

type UpdatePassword = (attributes: StaffPasswordChangeAttributes) => Promise<{ error: { message: string } | null }>;

export function staffPasswordChangeError(currentPassword: string, newPassword: string, confirmPassword: string) {
  if (!currentPassword) return 'Enter your current password';
  if (newPassword.length < 8) return 'New password must be at least 8 characters';
  if (newPassword.length > 128) return 'New password must be no more than 128 characters';
  if (newPassword !== confirmPassword) return 'New passwords do not match';
  if (newPassword === currentPassword) return 'Choose a new password that is different from your current password';
  return null;
}

export async function changeOwnPassword(
  currentPassword: string,
  newPassword: string,
  confirmPassword: string,
  updatePassword: UpdatePassword,
) {
  const validation = staffPasswordChangeError(currentPassword, newPassword, confirmPassword);
  if (validation) throw new Error(validation);

  const { error } = await updatePassword({ password: newPassword, current_password: currentPassword });
  if (error) throw new Error(error.message);
}
