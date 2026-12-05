import { supabase } from '@/integrations/supabase/client';

export const PRIVATE_PHOTO_TTL_SECONDS = 600;
/** Storage checks the current user's booking/staff permissions before signing. */
export async function privatePhotoUrl(path: string, thumbnail = false): Promise<string> {
  const { data, error } = await supabase.storage.from('vehicle-photos').createSignedUrl(path, PRIVATE_PHOTO_TTL_SECONDS,
    thumbnail ? { transform: { width: 320, height: 320, resize: 'cover', quality: 60 } } : undefined);
  if (error || !data?.signedUrl) throw new Error('Photo access denied or expired; reload to retry');
  return data.signedUrl;
}