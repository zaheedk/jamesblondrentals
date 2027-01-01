import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';

const id = z.string().min(1).max(2048).refine(v => !/[\r\n]/.test(v), 'Invalid message or attachment ID');
const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('list'), skip: z.number().int().min(0).max(10000).default(0) }),
  z.object({ action: z.literal('attachments'), messageId: id }),
  z.object({ action: z.literal('file'), messageId: id, attachmentId: id }),
]);
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const GATEWAY = 'https://connector-gateway.lovable.dev/microsoft_outlook';
const extensions = new Set(['pdf', 'jpg', 'jpeg', 'png', 'webp', 'heic', 'eml', 'msg']);
const limit = 20 * 1024 * 1024;

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  try {
    const auth = req.headers.get('Authorization');
    if (!auth?.startsWith('Bearer ')) return json({ error: 'Sign in to the booking system' }, 401);
    const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
    const { data: { user }, error } = await client.auth.getUser();
    if (error || !user) return json({ error: 'Sign in to the booking system' }, 401);
    const permitted = await client.rpc('booking_staff_company_admin', { _user: user.id });
    if (permitted.error || permitted.data !== true) return json({ error: 'Only company administrators can read the connected invoice inbox' }, 403);
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: 'Invalid request', fields: parsed.error.flatten() }, 400);
    const key = Deno.env.get('LOVABLE_API_KEY'), outlook = Deno.env.get('MICROSOFT_OUTLOOK_API_KEY');
    if (!key || !outlook) return json({ error: 'The Outlook invoice inbox is not connected' }, 503);
    const headers = { Authorization: `Bearer ${key}`, 'X-Connection-Api-Key': outlook, Prefer: 'outlook.body-content-type="text", IdType="ImmutableId"' };
    const b = parsed.data;
    let path: string;
    if (b.action === 'list') {
      const query = new URLSearchParams({ '$top': '25', '$skip': String(b.skip), '$filter': 'receivedDateTime ge 1900-01-01T00:00:00Z and hasAttachments eq true', '$select': 'id,subject,from,receivedDateTime,hasAttachments,isDraft', '$orderby': 'receivedDateTime desc' });
      path = '/me/mailFolders/inbox/messages?' + query;
    } else if (b.action === 'attachments') {
      path = `/me/mailFolders/inbox/messages/${encodeURIComponent(b.messageId)}/attachments?$select=id,name,contentType,size,isInline`;
    } else {
      path = `/me/mailFolders/inbox/messages/${encodeURIComponent(b.messageId)}/attachments/${encodeURIComponent(b.attachmentId)}`;
    }
    const response = await fetch(GATEWAY + path, { headers, signal: AbortSignal.timeout(20000) });
    if (!response.ok) {
      const details = await response.text();
      console.error(`Outlook invoice inbox [${response.status}]: ${details}`);
      return json({ error: 'Outlook could not read the invoice inbox', status: response.status, details }, response.status);
    }
    const data = await response.json();
    if (b.action === 'list') return json({ messages: (data.value || []).filter((m: any) => !m.isDraft).map((m: any) => ({ id: m.id, subject: m.subject || '(no subject)', sender: m.from?.emailAddress?.address || '', received: m.receivedDateTime })), next: !!data['@odata.nextLink'] });
    if (b.action === 'attachments') return json({ attachments: (data.value || []).filter((a: any) => !a.isInline && a['@odata.type'] === '#microsoft.graph.fileAttachment' && a.size > 0 && a.size <= limit && extensions.has(String(a.name || '').split('.').pop()?.toLowerCase() || '')).map((a: any) => ({ id: a.id, name: a.name, size: a.size, type: a.contentType || 'application/octet-stream' })) });
    const extension = String(data.name || '').split('.').pop()?.toLowerCase() || '';
    if (data['@odata.type'] !== '#microsoft.graph.fileAttachment' || !extensions.has(extension) || data.size <= 0 || data.size > limit || !data.contentBytes || data.contentBytes.length > Math.ceil(limit / 3) * 4) return json({ error: 'Choose a PDF, photo or saved email attachment of 20 MB or smaller' }, 400);
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(b.messageId + ':' + b.attachmentId));
    const sourceKey = 'outlook:' + [...new Uint8Array(hash)].map(n => n.toString(16).padStart(2, '0')).join('');
    return json({ name: data.name, type: data.contentType || 'application/octet-stream', content: data.contentBytes, sourceKey });
  } catch (e) {
    console.error('Outlook invoice inbox request failed', e instanceof Error ? e.message : String(e));
    return json({ error: 'The Outlook invoice inbox could not be read. Please try again.' }, 500);
  }
});
