const READ_ONLY_METHODS = new Set(["step1", "step2", "step3", "bookinginfo"]);

/**
 * The agent service is only an outage fallback for reads. Booking, payment,
 * cancellation and profile writes must never be replayed onto another API:
 * an ambiguous first request could otherwise create a duplicate or charge twice.
 */
export function shouldTryAgentFallback(
  method: string,
  status: number,
  contentType: string,
  responseText: string,
): boolean {
  if (!READ_ONLY_METHODS.has(method)) return false;
  if (status === 403 || status >= 500) return true;
  if (contentType.includes("text/html")) return true;
  return /API access is currently restricted/i.test(responseText);
}
