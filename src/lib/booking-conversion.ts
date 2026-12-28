/**
 * Reports a completed booking to Google Ads with its real hire total.
 * One report per booking reference per browser session, so a reload never counts twice.
 */
export const GOOGLE_ADS_ID = "AW-11070147455";
export const COMPLETED_BOOKING = `${GOOGLE_ADS_ID}/Us8gCObpsbIaEP-W1J4p`;

export interface CompletedBooking { reference?: string | null; total?: number | string | null }
export interface ConversionPayload { send_to: string; transaction_id: string; value?: number; currency?: string }

/** The value is sent only when the booking total is known; an unknown total is never replaced by a made-up amount. */
export function bookingConversion({ reference, total }: CompletedBooking): ConversionPayload {
  const value = Math.round(Number(total) * 100) / 100;
  return {
    send_to: COMPLETED_BOOKING,
    transaction_id: String(reference ?? "").trim(),
    ...(Number.isFinite(value) && value > 0 ? { value, currency: "NZD" } : {}),
  };
}

interface Deps {
  gtag: (...args: unknown[]) => void;
  store?: Pick<Storage, "getItem" | "setItem"> | null;
}

export function reportCompletedBooking(booking: CompletedBooking, deps: Deps): boolean {
  const payload = bookingConversion(booking);
  const key = payload.transaction_id ? `jb-ads-booking:${payload.transaction_id}` : "";
  try { if (key && deps.store?.getItem(key)) return false; } catch { /* storage unavailable: still report */ }
  deps.gtag("event", "conversion", payload);
  try { if (key) deps.store?.setItem(key, "1"); } catch { /* ignore */ }
  return true;
}

/** Browser entry point: makes sure the Google tag is present, then reports the booking. */
export function trackCompletedBooking(booking: CompletedBooking): boolean {
  if (typeof window === "undefined") return false;
  try {
    const w = window as any;
    w.dataLayer = w.dataLayer || [];
    w.gtag = w.gtag || function () { w.dataLayer.push(arguments); };
    if (!document.querySelector('script[src*="googletagmanager.com/gtag/js"]')) {
      const s = document.createElement("script");
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtag/js?id=${GOOGLE_ADS_ID}`;
      document.head.appendChild(s);
      w.gtag("js", new Date());
    }
    w.gtag("config", GOOGLE_ADS_ID);
    let store: Storage | null = null;
    try { store = window.sessionStorage; } catch { store = null; }
    return reportCompletedBooking(booking, { gtag: w.gtag, store });
  } catch (err) {
    console.warn("Booking conversion report failed:", err);
    return false;
  }
}
