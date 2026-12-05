import DOMPurify from 'dompurify';
/** Customer-facing external HTML may format text, but must never execute code. */
export const safeHtml = (html: string) => DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });