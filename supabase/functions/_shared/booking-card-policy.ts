export type CardProvider = 'windcave' | 'airwallex'

export function bookingCardMerchantReference(reservationNumber: string, attemptId: string) {
  return `JB-${reservationNumber}-${attemptId.replaceAll('-', '').slice(0, 12)}`.slice(0, 64)
}

export function bookingCardTxnId(attemptId: string) {
  return attemptId.replaceAll('-', '').slice(0, 16).toUpperCase()
}

export function allowedStaffCardReturnOrigin(value: string) {
  try {
    const url = new URL(value)
    if (url.origin !== value.replace(/\/$/, '') || url.username || url.password) return false
    if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) return false
    return ['jamesblond.co.nz', 'www.jamesblond.co.nz', 'localhost', '127.0.0.1'].includes(url.hostname)
      || url.hostname.endsWith('.lovable.app') || url.hostname.endsWith('.lovableproject.com')
  } catch { return false }
}

function escapeXml(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;')
}

function decodeXml(value: string) {
  return value.replace(/&(?:#(\d+)|#x([0-9a-f]+)|amp|lt|gt|quot|apos);/gi, (entity, decimal, hex) => {
    if (decimal || hex) {
      const point = Number.parseInt(decimal || hex, decimal ? 10 : 16)
      return Number.isSafeInteger(point) && point >= 0 && point <= 0x10ffff ? String.fromCodePoint(point) : entity
    }
    return ({ '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'" })[entity.toLowerCase()] || entity
  })
}

export function pxPayTag(xml: string, tag: string) {
  if (!/^[A-Za-z][A-Za-z0-9]*$/.test(tag)) return ''
  const matches = [...xml.matchAll(new RegExp(`<${tag}\\s*>([\\s\\S]*?)</${tag}>`, 'g'))]
  return matches.length === 1 ? decodeXml(matches[0][1].trim()) : ''
}

function validRoot(xml: string, root: 'Request' | 'Response') {
  return new RegExp(`<${root}\\b[^>]*\\bvalid=["']1["'][^>]*>`, 'i').test(xml)
}

function xmlDocument(root: 'GenerateRequest' | 'ProcessResponse', fields: Record<string, string>) {
  return `<${root}>${Object.entries(fields).map(([key, value]) => `<${key}>${escapeXml(value)}</${key}>`).join('')}</${root}>`
}

export function windcavePxPayGenerateRequest(input: { userId: string; key: string; merchantReference: string; txnId: string; returnUrl: string; callbackUrl?: string; email?: string | null; phone?: string | null }) {
  return xmlDocument('GenerateRequest', {
    PxPayUserId: input.userId,
    PxPayKey: input.key,
    MerchantReference: input.merchantReference,
    TxnType: 'Validate',
    AmountInput: '0.00',
    CurrencyInput: 'NZD',
    ...(input.email ? { EmailAddress: input.email } : {}),
    ...(input.phone ? { PhoneNumber: input.phone } : {}),
    TxnId: input.txnId,
    EnableAddBillCard: '1',
    RecurringMode: 'unscheduledcredentialonfileinitial',
    UrlSuccess: input.returnUrl,
    UrlFail: input.returnUrl,
    ...(input.callbackUrl ? { UrlCallback: input.callbackUrl } : {}),
  })
}

export function windcavePxPayProcessResponse(input: { userId: string; key: string; result: string }) {
  return xmlDocument('ProcessResponse', { PxPayUserId: input.userId, PxPayKey: input.key, Response: input.result })
}

export function windcavePxPayHostedUrl(xml: string): { url: string } | { error: string } {
  if (!validRoot(xml, 'Request')) return { error: (pxPayTag(xml, 'ResponseText') || 'Windcave refused the card-saving request').slice(0, 160) }
  try {
    const hosted = new URL(pxPayTag(xml, 'URI'))
    if (hosted.protocol !== 'https:' || hosted.hostname !== 'sec.windcave.com' || !/^\/pxmi3\/[A-Z0-9]+$/i.test(hosted.pathname) || hosted.username || hosted.password) {
      return { error: 'Windcave returned an unsafe hosted-page address' }
    }
    return { url: hosted.toString() }
  } catch { return { error: 'Windcave did not return a hosted card form' } }
}

export type WindcaveCardOutcome =
  | { status: 'pending' }
  | { status: 'failed'; reason: string }
  | { status: 'active'; token: string; transactionId: string | null; brand: string | null; last4: string | null; expiryMonth: number | null; expiryYear: number | null }

/** Only the encrypted result of the matching $0 PxPay Validate may become a reusable saved card. */
export function windcavePxPayOutcome(xml: string, expected: { txnId: string; merchantReference: string }): WindcaveCardOutcome {
  if (!validRoot(xml, 'Response')) return { status: 'failed', reason: (pxPayTag(xml, 'ResponseText') || 'Windcave returned an invalid card result').slice(0, 160) }
  if (pxPayTag(xml, 'Success') !== '1') return { status: 'failed', reason: (pxPayTag(xml, 'ResponseText') || 'Card was not accepted').slice(0, 160) }
  if (pxPayTag(xml, 'TxnId') !== expected.txnId || pxPayTag(xml, 'MerchantReference') !== expected.merchantReference) {
    return { status: 'failed', reason: 'Windcave returned a result that does not belong to this booking' }
  }
  if (pxPayTag(xml, 'TxnType') !== 'Validate' || !/^0(?:\.00)?$/.test(pxPayTag(xml, 'AmountSettlement'))
    || (pxPayTag(xml, 'CurrencySettlement') || pxPayTag(xml, 'CurrencyInput')) !== 'NZD') {
    return { status: 'failed', reason: 'Windcave did not verify a zero-dollar saved-card validation' }
  }
  const token = pxPayTag(xml, 'DpsBillingId')
  if (!/^[0-9]{16}$/.test(token)) return { status: 'failed', reason: 'Windcave did not return a reusable card token' }
  const cardNumber = pxPayTag(xml, 'CardNumber')
  // PxPay's documented mask retains the first six and final two digits.
  const masked = /^([0-9]{6})\.+([0-9]{2,4})$/.exec(cardNumber)
  if (!masked) return { status: 'failed', reason: 'Windcave did not return safe masked card details' }
  const expiry = /^(0[1-9]|1[0-2])([0-9]{2})$/.exec(pxPayTag(xml, 'DateExpiry'))
  return {
    status: 'active', token, transactionId: pxPayTag(xml, 'DpsTxnRef') || null,
    brand: pxPayTag(xml, 'CardName').slice(0, 40) || null,
    last4: masked[2], expiryMonth: expiry ? Number(expiry[1]) : null, expiryYear: expiry ? 2000 + Number(expiry[2]) : null,
  }
}
