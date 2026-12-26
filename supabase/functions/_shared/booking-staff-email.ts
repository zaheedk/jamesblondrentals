// Keep the staff directory and the private sign-in identity on the same address.
export function normaliseStaffEmail(email: string) {
 return email.trim().toLowerCase();
}

type UpdateEmail = (id: string, attributes: { email: string; email_confirm: boolean }) => PromiseLike<{ error: { message: string } | null }>;

export async function setStaffEmail(userId: string, currentEmail: string, nextEmail: string, updateUser: UpdateEmail) {
 const current = normaliseStaffEmail(currentEmail);
 const next = normaliseStaffEmail(nextEmail);
 if (current === next) return { changed: false, error: null };
 try {
  const result = await updateUser(userId, { email: next, email_confirm: true });
  if (result.error) return { changed: false, error: `The sign-in email was not changed: ${result.error.message}` };
  return { changed: true, error: null };
 } catch {
  return { changed: false, error: 'The sign-in email was not changed. Please try again.' };
 }
}
