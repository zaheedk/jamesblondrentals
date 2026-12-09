/** Customer numbers are display-only; secure links and provider references retain their original IDs. */
export function customerBookingNumber(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const match = /^(?:#|[A-Za-z]+[- ]?)?(\d{1,5})$/.exec(raw);
  if (!match) throw new Error('A five-digit customer booking number is required.');
  return match[1].padStart(5, '0');
}

