// Verified Paid folder in the accounts mailbox. Never fall back to another inbox.
const paidFolderId = 'AAMkADRiODU4MGIxLWJiNzItNGJjNy1hZWMzLTI5YzhmMDU5NzkxYQAuAAAAAAAnWIEa45GZR7TAp05M5KESAQAcOxjk0yHmTZGp8ML5BePXAAUneGZkAAA=';
export function paidMessagesPath() {
  return `/me/mailFolders/${encodeURIComponent(paidFolderId)}/messages`;
}
export function paidAttachmentsPath(messageId: string, attachmentId?: string) {
  const path = `${paidMessagesPath()}/${encodeURIComponent(messageId)}/attachments`;
  return attachmentId === undefined ? path : `${path}/${encodeURIComponent(attachmentId)}`;
}