import { describe, expect, test } from 'bun:test'
import {
  allowedStaffCardReturnOrigin, bookingCardMerchantReference, bookingCardResultReference, bookingCardTxnId, pxPayTag,
  windcavePxPayGenerateRequest, windcavePxPayHostedUrl, windcavePxPayOutcome, windcavePxPayProcessResponse,
} from '../supabase/functions/_shared/booking-card-policy'

const attempt = '123e4567-e89b-42d3-a456-426614174000'
const merchantReference = bookingCardMerchantReference('AKL-04000', attempt)
const txnId = bookingCardTxnId(attempt)
const validResponse = () => `<Response valid="1"><Success>1</Success><TxnType>Validate</TxnType><CurrencyInput>NZD</CurrencyInput><MerchantReference>${merchantReference}</MerchantReference><TxnId>${txnId}</TxnId><CardName>Visa</CardName><CardNumber>411111........11</CardNumber><DateExpiry>0529</DateExpiry><DpsTxnRef>00000006049d1234</DpsTxnRef><DpsBillingId>0000060004444444</DpsBillingId><AmountSettlement>0.00</AmountSettlement><CurrencySettlement>NZD</CurrencySettlement><ResponseText>APPROVED</ResponseText></Response>`

describe('PxPay hosted card setup', () => {
  test('sends only the five-digit booking number with no prefix or attempt suffix', () => {
    expect(merchantReference).toBe('04000')
    expect(bookingCardMerchantReference('04067', attempt)).toBe('04067')
    expect(() => bookingCardMerchantReference('JB-40E265872F08', attempt)).toThrow()
    expect(() => bookingCardMerchantReference('', attempt)).toThrow()
  })
  test('verifies an in-flight legacy card save without accepting another booking reference', () => {
    const legacy = 'JB-AKL-04000-123e4567e89b'
    const xml = validResponse().replace(merchantReference, legacy)
    expect(bookingCardResultReference('AKL-04000', attempt, xml)).toBe(legacy)
    expect(windcavePxPayOutcome(xml, { txnId, merchantReference: bookingCardResultReference('AKL-04000', attempt, xml) }).status).toBe('active')
    const other = validResponse().replace(merchantReference, 'JB-AKL-04001-123e4567e89b')
    expect(windcavePxPayOutcome(other, { txnId, merchantReference: bookingCardResultReference('AKL-04000', attempt, other) }).status).toBe('failed')
  })
  test('creates a zero-dollar Validate request for an unscheduled saved card', () => {
    const xml = windcavePxPayGenerateRequest({ userId: 'PxPayUser', key: 'secret-key', merchantReference, txnId, returnUrl: 'https://www.jamesblond.co.nz/admin/card-save-return?attempt=123', callbackUrl: 'https://example.supabase.co/functions/v1/booking-save-card?attempt=123', email: 'driver@example.com', phone: '+6421123456' })
    expect(txnId).toBe('123E4567E89B42D3')
    expect(pxPayTag(xml, 'TxnType')).toBe('Validate')
    expect(pxPayTag(xml, 'AmountInput')).toBe('0.00')
    expect(pxPayTag(xml, 'CurrencyInput')).toBe('NZD')
    expect(pxPayTag(xml, 'EnableAddBillCard')).toBe('1')
    expect(pxPayTag(xml, 'RecurringMode')).toBe('unscheduledcredentialonfileinitial')
    expect(pxPayTag(xml, 'EmailAddress')).toBe('driver@example.com')
    expect(pxPayTag(xml, 'PhoneNumber')).toBe('+6421123456')
    expect(pxPayTag(xml, 'UrlCallback')).toBe('https://example.supabase.co/functions/v1/booking-save-card?attempt=123')
    expect(xml).not.toContain('<TxnType>Purchase</TxnType>')
  })

  test('XML-escapes booking and return details without exposing credentials in URLs', () => {
    const xml = windcavePxPayGenerateRequest({ userId: 'A&B', key: '<key>', merchantReference: 'A&B <hire>', txnId, returnUrl: 'https://www.jamesblond.co.nz/?a=1&b=2' })
    expect(pxPayTag(xml, 'PxPayUserId')).toBe('A&B')
    expect(pxPayTag(xml, 'PxPayKey')).toBe('<key>')
    expect(pxPayTag(xml, 'MerchantReference')).toBe('A&B <hire>')
    expect(pxPayTag(xml, 'UrlSuccess')).toBe('https://www.jamesblond.co.nz/?a=1&b=2')
  })

  test('accepts only Windcave’s own hosted-page URI', () => {
    expect(windcavePxPayHostedUrl('<Request valid="1"><URI>https://sec.windcave.com/pxmi3/EF4054F622D6C4C1B4F9AEA59DC91CAD</URI></Request>')).toEqual({ url: 'https://sec.windcave.com/pxmi3/EF4054F622D6C4C1B4F9AEA59DC91CAD' })
    expect(windcavePxPayHostedUrl('<Request valid="1"><URI>https://example.com/pxmi3/EF4054</URI></Request>')).toHaveProperty('error')
    expect(windcavePxPayHostedUrl('<Request valid="0"><ResponseText>Invalid credentials</ResponseText></Request>')).toEqual({ error: 'Invalid credentials' })
  })

  test('uses the encrypted return result for server-side verification', () => {
    const xml = windcavePxPayProcessResponse({ userId: 'PxPayUser', key: 'secret-key', result: 'encrypted&result' })
    expect(pxPayTag(xml, 'Response')).toBe('encrypted&result')
  })
})

describe('staff saved-card verification', () => {
  test('an approved zero-dollar PxPay validation saves only its token and masked card details', () => {
    expect(windcavePxPayOutcome(validResponse(), { txnId, merchantReference })).toEqual({
      status: 'active', token: '0000060004444444', transactionId: '00000006049d1234', brand: 'Visa', last4: '11', expiryMonth: 5, expiryYear: 2029,
    })
  })

  test.each([
    ['a purchase', ['TxnType', 'Purchase']],
    ['a nonzero validation', ['AmountSettlement', '1.00']],
    ['a different booking', ['MerchantReference', 'JB-OTHER']],
    ['a different request', ['TxnId', 'FFFFFFFFFFFFFFFF']],
    ['a different currency', ['CurrencySettlement', 'AUD']],
    ['a missing amount', ['AmountSettlement', '']],
  ])('rejects %s even when the provider result is approved', (_name, [tag, value]) => {
    const xml = validResponse().replace(`<${tag}>${tag === 'TxnType' ? 'Validate' : tag === 'AmountSettlement' ? '0.00' : tag === 'MerchantReference' ? merchantReference : tag === 'TxnId' ? txnId : 'NZD'}</${tag}>`, `<${tag}>${value}</${tag}>`)
    expect(windcavePxPayOutcome(xml, { txnId, merchantReference }).status).toBe('failed')
  })

  test('a decline cannot create a saved card', () => {
    const xml = validResponse().replace('<Success>1</Success>', '<Success>0</Success>').replace('<ResponseText>APPROVED</ResponseText>', '<ResponseText>DECLINED</ResponseText>')
    expect(windcavePxPayOutcome(xml, { txnId, merchantReference })).toEqual({ status: 'failed', reason: 'DECLINED' })
  })

  test.each([
    ['missing token', '<DpsBillingId>0000060004444444</DpsBillingId>', '<DpsBillingId></DpsBillingId>'],
    ['unmasked card number', '<CardNumber>411111........11</CardNumber>', '<CardNumber>4111111111111111</CardNumber>'],
  ])('rejects %s', (_name, before, after) => {
    expect(windcavePxPayOutcome(validResponse().replace(before, after), { txnId, merchantReference }).status).toBe('failed')
  })

  test('duplicate or ambiguous XML fields cannot verify a card', () => {
    const xml = validResponse().replace('</Response>', '<DpsBillingId>1111111111111111</DpsBillingId></Response>')
    expect(windcavePxPayOutcome(xml, { txnId, merchantReference }).status).toBe('failed')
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
