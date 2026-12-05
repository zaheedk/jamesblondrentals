// Never accept arbitrary RCM operations, even from authenticated callers.
export const PUBLIC_METHODS = new Set(['step1', 'step2', 'step3', 'officetimes']);
export const CUSTOMER_METHODS = new Set(['bookinginfo', 'findbooking']);

export function accessForMethod(method: string): 'public' | 'customer' | 'denied' {
  if (PUBLIC_METHODS.has(method)) return 'public';
  if (CUSTOMER_METHODS.has(method)) return 'customer';
  return 'denied';
}

export function ownsBooking(
  booking: { user_id?: string | null; customer_email?: string | null },
  user: { id: string; email?: string | null; emailConfirmed: boolean },
): boolean {
  return booking.user_id === user.id || Boolean(
    user.emailConfirmed && user.email && booking.customer_email &&
    booking.customer_email.trim().toLowerCase() === user.email.trim().toLowerCase(),
  );
}

export function parseProxyBody(input: unknown): Record<string, unknown> | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const envelope = input as Record<string, unknown>;
  const body = envelope.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const fields = body as Record<string, unknown>;
  if (typeof fields.method !== 'string' || fields.method.length > 40) return null;
  // Refuse credential overrides rather than silently relying on them.
  if (['apiKey', 'apiSecret', 'signature'].some(key => key in envelope || key in fields)) return null;
  return fields;
}