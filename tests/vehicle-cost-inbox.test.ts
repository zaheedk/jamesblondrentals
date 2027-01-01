import { expect, test } from 'bun:test';
import { paidMessagesPath, paidAttachmentsPath } from '../supabase/functions/vehicle-cost-inbox/folder';

test('invoice lists read the verified accounts Paid folder, never the general inbox', () => {
  expect(decodeURIComponent(paidMessagesPath())).toBe('/me/mailFolders/AAMkADRiODU4MGIxLWJiNzItNGJjNy1hZWMzLTI5YzhmMDU5NzkxYQAuAAAAAAAnWIEa45GZR7TAp05M5KESAQAcOxjk0yHmTZGp8ML5BePXAAUneGZkAAA=/messages');
});

test('both attachment operations remain scoped to Paid and encode supplied IDs', () => {
  expect(paidAttachmentsPath('message/with?chars')).toBe(paidMessagesPath() + '/message%2Fwith%3Fchars/attachments');
  expect(paidAttachmentsPath('m', 'a/1')).toBe(paidMessagesPath() + '/m/attachments/a%2F1');
});