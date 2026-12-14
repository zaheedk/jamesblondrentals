import { createChallenge, extractParams, verifySolution } from 'npm:altcha-lib@2.10.0/v1';
import { captchaBinding, captchaPayloadSchema, captchaSubmissionSchema } from './contact-captcha-policy.ts';
import { AccessError } from './customer-access.ts';

function secret() {
  const key = Deno.env.get('CONTACT_CAPTCHA_SECRET');
  if (!key) throw new AccessError('Security check unavailable. Please try again later.', 503);
  return key;
}
export async function contactChallenge(raw: unknown) {
  const input = captchaSubmissionSchema.parse(raw);
  return createChallenge({ hmacKey: secret(), algorithm: 'SHA-256', maxNumber: 300000,
    expires: new Date(Date.now() + 10 * 60 * 1000), params: { binding: await captchaBinding(input) } });
}
/** Verifies the proof and returns how many seconds ago the challenge was issued. */
export async function verifyContactCaptcha(raw: unknown): Promise<number> {
  const key = secret();
  try {
    const input = captchaSubmissionSchema.parse(raw);
    if (!input.captcha) throw new Error('Missing proof');
    const payload = captchaPayloadSchema.parse(JSON.parse(atob(input.captcha)));
    const params = extractParams(payload);
    const expiry = Number(params.expires);
    if (!Number.isFinite(expiry) || expiry <= Date.now() / 1000 || expiry > Date.now() / 1000 + 601 ||
      params.binding !== await captchaBinding(input) || !await verifySolution(payload, key, true)) throw new Error('Invalid proof');
    return 600 - (expiry - Date.now() / 1000);
  } catch {
    throw new AccessError('Please complete the security check again before sending.', 400);
  }
}