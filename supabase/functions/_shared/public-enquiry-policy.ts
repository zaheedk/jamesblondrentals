export function escapeEmailText(value: string) {
  return value.replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char] ?? char));
}
const fields: Record<string, string[]> = {
  contact: ['name','email','phone','message'],
  winz: ['firstName','lastName','email','phone','winzClientNumber','vehicleType','pickupDate','returnDate','pickupLocation','returnLocation','additionalRequirements'],
  interest: ['name','email','phone'],
};
export function publicEnquiry(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const body = input as Record<string, unknown>;
  if (Object.keys(body).some(key => !['enquiryType','details','requestId','captcha'].includes(key))) return null;
  if (typeof body.enquiryType !== 'string' || !fields[body.enquiryType]) return null;
  if (typeof body.requestId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.requestId)) return null;
  if (!body.details || typeof body.details !== 'object' || Array.isArray(body.details)) return null;
  const details = body.details as Record<string, unknown>;
  const allowed = fields[body.enquiryType];
  if (Object.keys(details).some(key => !allowed.includes(key))) return null;
  for (const key of allowed) {
    if (key === 'additionalRequirements' && details[key] === undefined) continue;
    if (typeof details[key] !== 'string' || String(details[key]).length > (['message','additionalRequirements'].includes(key) ? 5000 : 254)) return null;
    if (key !== 'additionalRequirements' && !String(details[key]).trim()) return null;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(details.email))) return null;
  if (body.enquiryType === 'winz' && !/^\d{9}$/.test(String(details.winzClientNumber))) return null;
  const title = {contact:'New Contact Form Submission',winz:'New WINZ Quote Request',interest:'Earn From Your Van or Truck – New Interest'}[body.enquiryType] ?? 'Website enquiry';
  return {
    to: body.enquiryType === 'interest' ? 'zaheed@jamesblond.co.nz' : 'info@jamesblond.co.nz',
    subject: title,
    html: `<h2>${title}</h2><p>Unverified website enquiry</p>` + allowed.map(key => `<p><strong>${key}:</strong> ${escapeEmailText(String(details[key] ?? ''))}</p>`).join(''),
    replyTo: String(details.email), requestId: body.requestId,
  };
}
/** Spam signals seen in real bot submissions (14 Dec 2026): a phone number that is neither NZ (0… / 64…)
 *  nor written as international (+…), or a form solved faster than a person can type. Matching enquiries are dropped silently. */
export function looksLikeSpam(input: unknown, challengeAgeSeconds: number | null) {
  const body = input as { details?: Record<string, unknown> };
  const phone = String(body?.details?.phone ?? '').trim();
  const digits = phone.replace(/\D/g, '');
  const plausible = /^0\d{7,10}$/.test(digits) || /^64\d{8,11}$/.test(digits) || (phone.startsWith('+') && digits.length >= 8 && digits.length <= 15);
  if (!plausible) return true;
  return challengeAgeSeconds !== null && challengeAgeSeconds < 3;
}
