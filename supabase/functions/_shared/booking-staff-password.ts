// Never persist passwords in staff records, history, or application logs.
export function staffPasswordError(password: unknown, confirmation?: string): string | null {
 if (password === undefined || password === '') return confirmation ? 'Enter the new password' : null;
 if (typeof password !== 'string' || password.length < 8 || password.length > 128) return 'Password must contain 8–128 characters';
 if (confirmation !== undefined && password !== confirmation) return 'Passwords do not match';
 return null;
}

export async function setStaffPassword(
 userId: string,
 password: string,
 updateUser: (id: string, attributes: { password: string; email_confirm: boolean }) => PromiseLike<{ error: { message: string } | null }>,
): Promise<string | null> {
 const error = staffPasswordError(password);
 if (error) return error;
 if (!password) return null;
 const failure = 'Staff details saved, but the password was not changed. Check the password requirements and try again.';
 try {
  const result = await updateUser(userId, { password, email_confirm: true });
  return result.error ? failure : null;
 } catch {
  return failure;
 }
}