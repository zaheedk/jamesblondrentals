export const DEFAULT_BOOKING_WINDOW_SIZE = { width: 1276, height: 865 } as const;
// Start a new preference generation so the superseded 60% default cannot override this chosen size.
export const BOOKING_WINDOW_SIZE_KEY = 'booking-form-window-size-v2';

export type BookingWindowSize = { width: number; height: number };
type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

const keyFor = (userId: string) => `${BOOKING_WINDOW_SIZE_KEY}:${userId}`;
const bounded = (value: number, available: number) => Math.max(1, Math.min(Math.round(value), Math.max(1, Math.round(available))));
const validSize = (value: unknown): value is BookingWindowSize => {
  if (!value || typeof value !== 'object') return false;
  const size = value as Record<string, unknown>;
  return typeof size.width === 'number' && Number.isFinite(size.width) && size.width > 0
    && typeof size.height === 'number' && Number.isFinite(size.height) && size.height > 0;
};

/** The owner-selected popup size, reduced only when the current screen is smaller. */
export function defaultBookingWindowSize(availableWidth: number, availableHeight: number): BookingWindowSize {
  return {
    width: bounded(DEFAULT_BOOKING_WINDOW_SIZE.width, availableWidth),
    height: bounded(DEFAULT_BOOKING_WINDOW_SIZE.height, availableHeight),
  };
}

export function resolveBookingWindowSize(userId: string, availableWidth: number, availableHeight: number, storage?: StorageLike): BookingWindowSize {
  const fallback = defaultBookingWindowSize(availableWidth, availableHeight);
  try {
    const saved: unknown = JSON.parse((storage ?? localStorage).getItem(keyFor(userId)) || 'null');
    if (!validSize(saved)) return fallback;
    return { width: bounded(saved.width, availableWidth), height: bounded(saved.height, availableHeight) };
  } catch {
    return fallback;
  }
}

export function saveBookingWindowSize(userId: string, size: BookingWindowSize, storage?: StorageLike): boolean {
  if (!validSize(size)) return false;
  try {
    (storage ?? localStorage).setItem(keyFor(userId), JSON.stringify({ width: Math.round(size.width), height: Math.round(size.height) }));
    return true;
  } catch {
    return false;
  }
}

/** Remember a staff member's manual popup resize without storing any booking data. */
export function rememberBookingWindowSize(userId: string, target: Window = window): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const persist = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    try {
      saveBookingWindowSize(userId, { width: target.outerWidth, height: target.outerHeight }, target.localStorage);
    } catch {
      // Storage can be unavailable in a restricted browser; the form still works.
    }
  };
  const resized = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(persist, 200);
  };
  target.addEventListener('resize', resized);
  target.addEventListener('pagehide', persist);
  return () => {
    if (timer !== undefined) clearTimeout(timer);
    target.removeEventListener('resize', resized);
    target.removeEventListener('pagehide', persist);
  };
}
