import { customerAccess, AccessError } from './customer-access.ts';
function sameSecret(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i=0; i<a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
/** Internal service calls or a validated office account; never an anonymous key. */
export async function privilegedAccess(req: Request, adminOnly = false) {
  const token = req.headers.get('Authorization')?.replace(/^Bearer /, '') ?? '';
  if (sameSecret(token, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')) return;
  const access = await customerAccess(req);
  if (!access.staff) throw new AccessError('Office access required', 403);
  if (adminOnly) {
    const { data, error } = await access.admin.from('user_roles').select('id').eq('user_id', access.user.id).eq('role', 'admin').limit(1);
    if (error || !data?.length) throw new AccessError('Administrator access required', 403);
  }
}