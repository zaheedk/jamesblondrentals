import { z } from 'npm:zod@4';

export const captchaSubmissionSchema = z.object({
  enquiryType: z.enum(['contact', 'winz', 'interest']),
  requestId: z.uuid(),
  details: z.record(z.string().max(40), z.string().max(5000)),
  captcha: z.string().min(1).max(4096).optional(),
}).strict();

export async function captchaBinding(input: { enquiryType: string; requestId: string; details: Record<string, string> }) {
  // Values are trimmed so the proof made from what the customer typed still matches the tidied values the form sends.
  const text = JSON.stringify([input.enquiryType, input.requestId,
    Object.entries(input.details).map(([k, v]) => [k, v.trim()]).sort(([a], [b]) => a.localeCompare(b))]);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

export const captchaPayloadSchema = z.object({
  algorithm: z.literal('SHA-256'), challenge: z.string().regex(/^[a-f0-9]{64}$/),
  salt: z.string().max(512), signature: z.string().regex(/^[a-f0-9]{64}$/),
  number: z.number().int().min(0).max(300000), // must cover contactChallenge maxNumber
}).strip();