import { customerBookingNumber } from './customer-booking-number.ts'

export type CardProvider = 'windcave'

export function bookingCardMerchantReference(reservationNumber: string, _attemptId: string) {
  const number = customerBookingNumber(reservationNumber)
  if (!number) throw new Error('A five-digit booking number is required for Windcave.')
  return number
}

/** Only accept the exact legacy reference bound to this card-save attempt. */
export function bookingCardResultReference(reservationNumber: string, attemptId: string, xml: string) {
  const legacy = `JB-${reservationNumber}-${attemptId.replaceAll('-', '').slice(0, 12)}`.slice(0, 64)
  return pxPayTag(xml, 'MerchantReference') === legacy ? legacy : bookingCardMerchantReference(reservationNumber, attemptId)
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

export const WINDCAVE_MAX_AMOUNT = 20000

/** A staff-entered NZD amount: positive, whole cents and within the gateway limit. */
export function validPaymentAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= WINDCAVE_MAX_AMOUNT && Math.round(value * 100) === value * 100
}
export const pxAmount = (value: number) => value.toFixed(2)

function txnDocument(fields: Record<string, string>) {
  return `<Txn>${Object.entries(fields).map(([key, value]) => `<${key}>${escapeXml(value)}</${key}>`).join('')}</Txn>`
}

export function windcavePxPostCharge(input: { username: string; password: string; token: string; amount: number; txnId: string; merchantReference: string }) {
  return txnDocument({
    PostUsername: input.username, PostPassword: input.password, TxnType: 'Purchase', InputCurrency: 'NZD', Amount: pxAmount(input.amount),
    DpsBillingId: input.token, EnableAddBillCard: '0', RecurringMode: 'unscheduledcredentialonfile', TxnId: input.txnId, MerchantReference: input.merchantReference,
  })
}
export function windcavePxPostRefund(input: { username: string; password: string; originalReference: string; amount: number; txnId: string; merchantReference: string }) {
  return txnDocument({
    PostUsername: input.username, PostPassword: input.password, TxnType: 'Refund', InputCurrency: 'NZD', Amount: pxAmount(input.amount),
    DpsTxnRef: input.originalReference, TxnId: input.txnId, MerchantReference: input.merchantReference,
  })
}
export function windcavePxPostStatus(input: { username: string; password: string; txnId: string }) {
  return txnDocument({ PostUsername: input.username, PostPassword: input.password, TxnType: 'Status', TxnId: input.txnId })
}

export type PxPostOutcome = { status: 'succeeded'; reference: string; amount: number } | { status: 'failed'; reason: string } | { status: 'review'; reason: string }

/** A Windcave charge/refund counts only when the matching transaction is authorised for the exact NZD amount. */
export function windcavePxPostOutcome(xml: string, expected: { txnId: string; amount: number; type: 'Purchase' | 'Refund' }): PxPostOutcome {
  if (!/<Txn\b/i.test(xml)) return { status: 'review', reason: 'Windcave did not return a readable result; check the status before trying again' }
  if (pxPayTag(xml, 'StatusRequired') === '1') return { status: 'review', reason: 'Windcave has not finished this transaction; check the status' }
  const reason = (pxPayTag(xml, 'MerchantResponseText') || pxPayTag(xml, 'ResponseText') || 'Declined').slice(0, 160)
  const txnRef = pxPayTag(xml, 'TxnRef') || pxPayTag(xml, 'TxnId')
  if (txnRef && txnRef !== expected.txnId) return { status: 'review', reason: 'Windcave returned a different transaction' }
  if (pxPayTag(xml, 'Authorized') !== '1' || pxPayTag(xml, 'Success') !== '1') return { status: 'failed', reason }
  const amount = Number(pxPayTag(xml, 'Amount'))
  const reference = pxPayTag(xml, 'DpsTxnRef')
  const type = pxPayTag(xml, 'TxnType')
  const currency = pxPayTag(xml, 'InputCurrencyName') || pxPayTag(xml, 'CurrencyName')
  if (type !== expected.type || amount !== expected.amount || !/^[0-9a-f]{16}$/i.test(reference) || (currency && currency !== 'NZD')) {
    return { status: 'review', reason: 'Windcave approved a transaction that does not match this request' }
  }
  return { status: 'succeeded', reference, amount }
}

export function windcavePxPayPurchaseRequest(input: { userId: string; key: string; merchantReference: string; txnId: string; amount: number; returnUrl: string; callbackUrl: string; email?: string | null; phone?: string | null }) {
  return xmlDocument('GenerateRequest', {
    PxPayUserId: input.userId, PxPayKey: input.key, MerchantReference: input.merchantReference, TxnType: 'Purchase',
    AmountInput: pxAmount(input.amount), CurrencyInput: 'NZD',
    ...(input.email ? { EmailAddress: input.email } : {}), ...(input.phone ? { PhoneNumber: input.phone } : {}),
    TxnId: input.txnId, UrlSuccess: input.returnUrl, UrlFail: input.returnUrl, UrlCallback: input.callbackUrl,
  })
}

/** A hosted website payment settles only for the matching approved Purchase. */
export function windcavePxPayPurchaseOutcome(xml: string, expected: { txnId: string; merchantReference: string; amount: number }): PxPostOutcome {
  if (!validRoot(xml, 'Response')) return { status: 'review', reason: 'Windcave returned an invalid payment result' }
  if (pxPayTag(xml, 'TxnId') !== expected.txnId || pxPayTag(xml, 'MerchantReference') !== expected.merchantReference) return { status: 'review', reason: 'Payment result does not belong to this booking' }
  if (pxPayTag(xml, 'Success') !== '1') return { status: 'failed', reason: (pxPayTag(xml, 'ResponseText') || 'Payment was not approved').slice(0, 160) }
  const amount = Number(pxPayTag(xml, 'AmountSettlement'))
  const reference = pxPayTag(xml, 'DpsTxnRef')
  if (pxPayTag(xml, 'TxnType') !== 'Purchase' || amount !== expected.amount || (pxPayTag(xml, 'CurrencySettlement') || pxPayTag(xml, 'CurrencyInput')) !== 'NZD' || !reference) {
    return { status: 'review', reason: 'Windcave approved a payment that does not match this booking' }
  }
  return { status: 'succeeded', reference, amount }
}
