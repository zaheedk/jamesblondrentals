/** Explain only an explicit booking-system notice refusal; never infer it from empty stock. */
export function bookingNoticeMessage(reason: unknown): string | undefined {
  const text = reason instanceof Error ? reason.message : typeof reason === "string" ? reason : "";
  const match = text.match(/does not accept bookings less than\s+(\d+)\s+days?\s+from today/i);
  const days = match ? Number(match[1]) : 0;
  if (!days) return undefined;
  return `This branch requires at least ${days} ${days === 1 ? "day's" : "days'"} notice for online bookings. Choose a later pickup time or call 0800 525 663 for same-day hire.`;
}