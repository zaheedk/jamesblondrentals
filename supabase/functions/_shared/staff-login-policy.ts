export const STAFF_LOGIN_ERROR = 'Invalid username or password';
export const normaliseStaffUsername = (value: string) => value.trim().toLowerCase();
export type LoginStaff = { user_id: string; email: string; active: boolean; deleted: boolean };
type Tokens = { access_token: string; refresh_token: string; user: { id: string } };
export async function authenticateStaff(
  username: string,
  password: string,
  lookup: (username: string) => Promise<LoginStaff[]>,
  signIn: (email: string, password: string) => Promise<Tokens | null>,
) {
  const matches = await lookup(normaliseStaffUsername(username));
  const staff = matches.length === 1 ? matches[0] : undefined;
  if (!staff?.active || staff.deleted || !staff.email) throw new Error(STAFF_LOGIN_ERROR);
  const session = await signIn(staff.email, password);
  if (!session || session.user.id !== staff.user_id) throw new Error(STAFF_LOGIN_ERROR);
  return { access_token: session.access_token, refresh_token: session.refresh_token };
}