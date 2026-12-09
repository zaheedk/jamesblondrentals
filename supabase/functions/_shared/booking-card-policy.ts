export type CardProvider = 'windcave' | 'airwallex'

export function bookingCardMerchantReference(reservationNumber: string, attemptId: string) {
  return `JB-${reservationNumber}-${attemptId.replaceAll('-', '').slice(0, 12)}`.slice(0, 64)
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

interface WindcaveCard {
  id?: string
  type?: string
  cardNumber?: string
  dateExpiryMonth?: string
  dateExpiryYear?: string
}
interface WindcaveTransaction {
  id?: string
  authorised?: boolean
  responseText?: string
  type?: string
  amount?: string
  currency?: string
  merchantReference?: string
  sessionId?: string
  card?: WindcaveCard
}
export interface WindcaveSession {
  id?: string
  state?: string
  type?: string
  amount?: string
  currency?: string
  merchantReference?: string
  storeCard?: boolean
  storedCardIndicator?: string
  transactions?: WindcaveTransaction[]
}

export type WindcaveCardOutcome =
  | { status: 'pending' }
  | { status: 'failed'; reason: string }
  | { status: 'active'; token: string; transactionId: string | null; brand: string | null; last4: string | null; expiryMonth: number | null; expiryYear: number | null }

/** Only a verified $0 Validate session may become a reusable saved card. */
export function windcaveCardOutcome(session: WindcaveSession, expected: { sessionId: string; merchantReference: string }): WindcaveCardOutcome {
  if (session.id !== expected.sessionId || session.merchantReference !== expected.merchantReference) {
    return { status: 'failed', reason: 'Windcave returned a session that does not belong to this booking' }
  }
  if (session.state !== 'complete') return { status: 'pending' }
  if (session.type !== 'validate' || Number(session.amount) !== 0 || session.currency !== 'NZD'
    || session.storeCard !== true || session.storedCardIndicator !== 'unscheduledcredentialonfileinitial') {
    return { status: 'failed', reason: 'Windcave did not verify a zero-dollar saved-card validation' }
  }
  const transaction = session.transactions?.find(item => item.authorised) || session.transactions?.[0]
  if (!transaction?.authorised) return { status: 'failed', reason: String(transaction?.responseText || 'Card was not accepted').slice(0, 160) }
  if (transaction.type !== 'validate' || Number(transaction.amount) !== 0 || transaction.currency !== 'NZD'
    || transaction.sessionId !== expected.sessionId || transaction.merchantReference !== expected.merchantReference) {
    return { status: 'failed', reason: 'Windcave transaction details did not match the saved-card request' }
  }
  const card = transaction.card
  if (!card?.id || !/^[0-9]{16}$/.test(card.id)) return { status: 'failed', reason: 'Windcave did not return a reusable card token' }
  const digits = String(card.cardNumber || '').replace(/\D/g, '')
  const month = Number(card.dateExpiryMonth)
  const rawYear = String(card.dateExpiryYear || '')
  const year = rawYear.length === 2 ? 2000 + Number(rawYear) : Number(rawYear)
  return {
    status: 'active', token: card.id, transactionId: transaction.id || null,
    brand: card.type ? card.type.slice(0, 40) : null,
    last4: digits.length >= 4 ? digits.slice(-4) : null,
    expiryMonth: month >= 1 && month <= 12 ? month : null,
    expiryYear: year >= 2000 && year <= 2200 ? year : null,
  }
}
