import { assertEquals, assertRejects } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { createChallenge } from 'npm:altcha-lib@2.10.0/v1';
import { captchaBinding } from '../_shared/contact-captcha-policy.ts';
import { contactChallenge, verifyContactCaptcha } from '../_shared/contact-captcha.ts';
import { publicEnquiry } from '../_shared/public-enquiry-policy.ts';

const key = 'test-only-captcha-key-not-a-production-secret';
const input = { enquiryType: 'contact', requestId: '123e4567-e89b-42d3-a456-426614174000',
  details: { name: 'Captcha Test', email: 'captcha@example.com', phone: '021234567', message: 'A test contact enquiry.' } };
async function proof(expires = new Date(Date.now() + 600000)) {
  Deno.env.set('CONTACT_CAPTCHA_SECRET', key);
  const challenge = await createChallenge({ hmacKey: key, number: 7, algorithm: 'SHA-256',
    expires, params: { binding: await captchaBinding(input) } });
  return btoa(JSON.stringify({ ...challenge, number: 7 }));
}
Deno.test('contact CAPTCHA accepts a signed solution for the exact enquiry', async () => {
  await verifyContactCaptcha({ ...input, captcha: await proof() });
});
Deno.test('contact CAPTCHA accepts tidied values when the customer typed stray spaces', async () => {
  Deno.env.set('CONTACT_CAPTCHA_SECRET', key);
  const typed = { ...input, details: { ...input.details, name: ' Captcha Test ', message: 'A test contact enquiry.\n' } };
  const challenge = await createChallenge({ hmacKey: key, number: 250000, algorithm: 'SHA-256',
    expires: new Date(Date.now() + 600000), params: { binding: await captchaBinding(typed) } });
  // The form sends trimmed values, and the solution may be any number up to the issued 300000 limit.
  await verifyContactCaptcha({ ...input, captcha: btoa(JSON.stringify({ ...challenge, number: 250000 })) });
});
Deno.test('all public enquiry types reject missing CAPTCHA', async () => {
  Deno.env.set('CONTACT_CAPTCHA_SECRET', key);
  for (const enquiryType of ['contact', 'winz', 'interest']) {
    await assertRejects(() => verifyContactCaptcha({ ...input, enquiryType }), Error, 'security check');
  }
});
Deno.test('contact CAPTCHA rejects forged or malformed solutions', async () => {
  const captcha = await proof();
  const payload = JSON.parse(atob(captcha));
  for (const changed of [{ ...payload, number: 8 }, { ...payload, signature: '0'.repeat(64) }]) {
    await assertRejects(() => verifyContactCaptcha({ ...input, captcha: btoa(JSON.stringify(changed)) }), Error, 'security check');
  }
  await assertRejects(() => verifyContactCaptcha({ ...input, captcha: 'malformed' }), Error, 'security check');
});
Deno.test('contact CAPTCHA expires after ten minutes', async () => {
  const captcha = await proof(new Date(Date.now() - 1000));
  await assertRejects(() => verifyContactCaptcha({ ...input, captcha }), Error, 'security check');
});
Deno.test('contact CAPTCHA cannot be replayed for another request or changed message', async () => {
  const captcha = await proof();
  for (const changed of [{ ...input, requestId: '123e4567-e89b-42d3-a456-426614174001' },
    { ...input, details: { ...input.details, message: 'Different message' } }, { ...input, enquiryType: 'interest' }]) {
    await assertRejects(() => verifyContactCaptcha({ ...changed, captcha }), Error, 'security check');
  }
});
Deno.test('issued contact challenges expire within ten minutes and bind the enquiry', async () => {
  Deno.env.set('CONTACT_CAPTCHA_SECRET', key);
  const challenge = await contactChallenge(input);
  const params = new URLSearchParams(challenge.salt.split('?')[1]);
  assertEquals(params.get('binding'), await captchaBinding(input));
  assertEquals(Number(params.get('expires')) <= Math.floor(Date.now() / 1000) + 600, true);
  assertEquals(challenge.maxnumber, 300000);
});
Deno.test('CAPTCHA never permits public enquiry recipients or HTML to be supplied', () => {
  assertEquals(publicEnquiry({ ...input, captcha: 'proof', to: 'attacker@example.com' }), null);
  assertEquals(publicEnquiry({ ...input, captcha: 'proof', html: '<script>bad</script>' }), null);
});