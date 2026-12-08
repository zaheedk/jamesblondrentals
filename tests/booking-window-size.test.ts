import { describe, expect, test } from 'bun:test';
import { defaultBookingWindowSize, resolveBookingWindowSize, saveBookingWindowSize } from '../src/lib/booking-window-size';
import { openDeskFormWindow } from '../src/lib/reservation-desk';

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
}

describe('booking form window size', () => {
  test('new booking windows use the selected 1276 by 865 dimensions', () => {
    expect(defaultBookingWindowSize(1440, 1000)).toEqual({ width: 1276, height: 865 });
    expect(defaultBookingWindowSize(1200, 800)).toEqual({ width: 1200, height: 800 });
  });

  test('the popup opener applies the selected dimensions', () => {
    const previousWindow = globalThis.window;
    const previousStorage = globalThis.localStorage;
    const storage = memoryStorage();
    let features = '';
    globalThis.localStorage = storage as unknown as Storage;
    globalThis.window = {
      screen: { availWidth: 1440, availHeight: 1000 },
      localStorage: storage,
      open: (_url: string, _target: string, actual: string) => { features = actual; return null; },
    } as unknown as Window & typeof globalThis;
    try {
      openDeskFormWindow('/admin/management', { form: 'new', kind: 'reservation' }, 'staff-one');
    } finally {
      globalThis.window = previousWindow;
      globalThis.localStorage = previousStorage;
    }
    expect(features).toContain('width=1276');
    expect(features).toContain('height=865');
    expect(features).toContain('popup=yes');
  });

  test('a resized preference is reused for the same staff member only', () => {
    const storage = memoryStorage();
    expect(saveBookingWindowSize('staff-one', { width: 973, height: 642 }, storage)).toBe(true);
    expect(resolveBookingWindowSize('staff-one', 1440, 1000, storage)).toEqual({ width: 973, height: 642 });
    expect(resolveBookingWindowSize('staff-two', 1440, 1000, storage)).toEqual({ width: 1276, height: 865 });
  });

  test('a saved size is constrained to a smaller current screen', () => {
    const storage = memoryStorage();
    saveBookingWindowSize('staff-one', { width: 973, height: 642 }, storage);
    expect(resolveBookingWindowSize('staff-one', 800, 600, storage)).toEqual({ width: 800, height: 600 });
  });

  test('invalid or unavailable preferences fall back safely', () => {
    const storage = memoryStorage();
    storage.setItem('booking-form-window-size-v2:staff-one', '{bad json');
    expect(resolveBookingWindowSize('staff-one', 1440, 1000, storage)).toEqual({ width: 1276, height: 865 });
    expect(saveBookingWindowSize('staff-one', { width: -1, height: 600 }, storage)).toBe(false);
  });
});
