// Server-only Windcave calls. Credentials come from project secrets and never reach browsers.
export class WindcaveError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}
async function post(url: string, document: string) {
  let response: Response
  try {
    response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/xml; charset=utf-8' }, body: document, signal: AbortSignal.timeout(45000) })
  } catch { throw new WindcaveError('Windcave did not answer', 502) }
  const text = await response.text()
  if (!response.ok) { console.error('Windcave HTTP request failed', response.status); throw new WindcaveError(`Windcave returned HTTP ${response.status}`, 502) }
  return text
}
export function pxPayCredentials() {
  const userId = Deno.env.get('WINDCAVE_PXPAY_USERID'), key = Deno.env.get('WINDCAVE_PXPAY_KEY')
  if (!userId || !key) throw new WindcaveError('Windcave card payments are not configured yet', 503)
  return { userId, key }
}
export function pxPostCredentials() {
  const username = Deno.env.get('WINDCAVE_PXPOST_USERID'), password = Deno.env.get('WINDCAVE_PXPOST_KEY')
  if (!username || !password) throw new WindcaveError('Windcave charging is not configured yet', 503)
  return { username, password }
}
export const pxPayConfigured = () => Boolean(Deno.env.get('WINDCAVE_PXPAY_USERID') && Deno.env.get('WINDCAVE_PXPAY_KEY'))
export const pxPayRequest = (document: string) => post('https://sec.windcave.com/pxaccess/pxpay.aspx', document)
export const pxPostRequest = (document: string) => post('https://sec.windcave.com/pxpost.aspx', document)
