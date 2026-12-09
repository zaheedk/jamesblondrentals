import { describe, expect, test } from 'bun:test'
import { allowedStaffCardReturnOrigin, bookingCardMerchantReference, windcaveCardOutcome, type WindcaveSession } from '../supabase/functions/_shared/booking-card-policy'

const attempt = '123e4567-e89b-42d3-a456-426614174000'
const merchantReference = bookingCardMerchantReference('AKL-04000', attempt)
const validSession = (): WindcaveSession => ({
  id: '00001200030240010c9e7ceadd26a6d8', state: 'complete', type: 'validate', amount: '0.00', currency: 'NZD',
  merchantReference, storeCard: true, storedCardIndicator: 'unscheduledcredentialonfileinitial',
  transactions: [{ id: 'txn-1', authorised: true, type: 'validate', amount: '0.00', currency: 'NZD', merchantReference, sessionId: '00001200030240010c9e7ceadd26a6d8', card: { id: '0000120001291154', type: 'visa', cardNumber: '411111........11', dateExpiryMonth: '05', dateExpiryYear: '29' } }],
})

describe('staff saved-card verification', () => {
  test('an approved zero-dollar Windcave validation saves only its token and masked card details', () => {
    expect(windcaveCardOutcome(validSession(), { sessionId: '00001200030240010c9e7ceadd26a6d8', merchantReference })).toEqual({
      status: 'active', token: '0000120001291154', transactionId: 'txn-1', brand: 'visa', last4: '1111', expiryMonth: 5, expiryYear: 2029,
    })
  })

  test.each([
    ['a purchase', { type: 'purchase', amount: '25.00' }],
    ['a nonzero validation', { amount: '0.01' }],
    ['a different booking', { merchantReference: 'JB-OTHER' }],
    ['card storage disabled', { storeCard: false }],
  ])('rejects %s even when the provider session is complete', (_name, patch) => {
    const result = windcaveCardOutcome({ ...validSession(), ...patch }, { sessionId: '00001200030240010c9e7ceadd26a6d8', merchantReference })
    expect(result.status).toBe('failed')
  })

  test('an incomplete hosted form remains pending and is not presented as a saved card', () => {
    expect(windcaveCardOutcome({ ...validSession(), state: 'init', transactions: [] }, { sessionId: '00001200030240010c9e7ceadd26a6d8', merchantReference })).toEqual({ status: 'pending' })
  })

  test('a decline cannot create a saved card', () => {
    const session = validSession()
    session.transactions = [{ authorised: false, responseText: 'DECLINED' }]
    expect(windcaveCardOutcome(session, { sessionId: '00001200030240010c9e7ceadd26a6d8', merchantReference })).toEqual({ status: 'failed', reason: 'DECLINED' })
  })
})

describe('staff card return addresses', () => {
  test.each(['https://www.jamesblond.co.nz', 'https://id-preview--example.lovable.app', 'http://localhost:8080'])('allows the app origin %s', origin => {
    expect(allowedStaffCardReturnOrigin(origin)).toBe(true)
  })
  test.each(['https://example.com', 'https://www.jamesblond.co.nz.evil.example', 'https://www.jamesblond.co.nz/redirect', 'javascript:alert(1)'])('rejects untrusted return origin %s', origin => {
    expect(allowedStaffCardReturnOrigin(origin)).toBe(false)
  })
})
