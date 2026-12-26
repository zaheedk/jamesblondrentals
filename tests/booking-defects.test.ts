import { expect, test } from 'bun:test';
import { defectError, defectNumber, defectOutstanding, defectPayload, defectReview, emptyDefect } from '../src/lib/booking-defects';

const valid = { ...emptyDefect, title: 'Booking form will not save', area: 'Reservations and booking form', steps: 'Opened a booking and pressed Save', actual: 'An error appeared' };

test('a defect needs a title, the affected area, what the user did and what happened', () => {
  expect(defectError(valid)).toBeNull();
  expect(defectError({ ...valid, title: ' ' })).toBe('Give the defect a short title');
  expect(defectError({ ...valid, area: '' })).toBe('Choose the part of the system affected');
  expect(defectError({ ...valid, steps: '  ' })).toBe('Describe what you were doing when it happened');
  expect(defectError({ ...valid, actual: '' })).toBe('Describe what actually happened');
  expect(defectError({ ...valid, severity: 'urgent' })).toBe('Choose how serious the defect is');
});

test('a staff report never carries a status, resolution or reporter', () => {
  const payload = defectPayload({ ...valid, title: '  Booking form will not save  ', ...({ status: 'fixed', resolution: 'done', reported_by: 'someone' } as object) });
  expect(Object.keys(payload).sort()).toEqual(['actual', 'area', 'booking_reference', 'expected', 'severity', 'steps', 'title']);
  expect(payload.title).toBe('Booking form will not save');
  expect(() => defectPayload({ ...valid, title: '' })).toThrow('Give the defect a short title');
});

test('administrator reviews accept only known statuses', () => {
  expect(defectReview('fixed', ' Corrected the save ')).toEqual({ status: 'fixed', resolution: 'Corrected the save' });
  expect(() => defectReview('deleted', '')).toThrow('Choose a valid status');
});

test('defect numbers are padded and open or in-progress defects are outstanding', () => {
  expect(defectNumber(7)).toBe('DEF-0007');
  expect(defectNumber(12345)).toBe('DEF-12345');
  expect(['open', 'in_progress', 'fixed', 'closed', 'not_a_defect'].map(defectOutstanding)).toEqual([true, true, false, false, false]);
});
