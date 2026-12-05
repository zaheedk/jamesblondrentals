/** Untrusted spreadsheet cells are text, never executable formulas. */
export function safeCsvCell(value: unknown) {
  if (value === null || value === undefined) return '';
  const text = String(value);
  const safe = typeof value === 'string' && /^[\s\uFEFF]*[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}