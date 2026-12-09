import { describe, expect, test } from 'bun:test'
import { pxPayTag, validPaymentAmount, windcavePxPayPurchaseOutcome, windcavePxPayPurchaseRequest, windcavePxPostCharge, windcavePxPostOutcome, windcavePxPostRefund } from '../supabase/functions/_shared/booking-card-policy'

const approved = (fields: Record<string, string> = {}) => {
  const f = { TxnType: 'Purchase', Amount: '120.50', InputCurrencyName: 'NZD', DpsTxnRef: '000000030884cdc6', Authorized: '1', StatusRequired: '0', Success: '1', TxnRef: 'ABCDEF0123456789', ...fields }
  return `<Txn><Transaction><Authorized>${f.Authorized}</Authorized><StatusRequired>${f.StatusRequired}</StatusRequired><Amount>${f.Amount}</Amount><InputCurrencyName>${f.InputCurrencyName}</InputCurrencyName><TxnType>${f.TxnType}</TxnType><MerchantResponseText>APPROVED</MerchantResponseText></Transaction><Success>${f.Success}</Success><DpsTxnRef>${f.DpsTxnRef}</DpsTxnRef><TxnRef>${f.TxnRef}</TxnRef></Txn>`
}
const expected = { txnId: 'ABCDEF0123456789', amount: 120.5, type: 'Purchase' as const }

describe('staff Windcave charges', () => {
  test('charges the saved card token for the staff-chosen amount without card details', () => {
    const xml = windcavePxPostCharge({ username: 'u', password: 'p', token: '0000060004444444', amount: 120.5, txnId: expected.txnId, merchantReference: '04067' })
    expect(pxPayTag(xml, 'MerchantReference')).toBe('04067')
    expect(pxPayTag(xml, 'TxnType')).toBe('Purchase')
    expect(pxPayTag(xml, 'Amount')).toBe('120.50')
    expect(pxPayTag(xml, 'DpsBillingId')).toBe('0000060004444444')
    expect(pxPayTag(xml, 'RecurringMode')).toBe('unscheduledcredentialonfile')
    expect(xml).not.toContain('CardNumber')
  })
  test('an approved matching charge succeeds', () => {
    expect(windcavePxPostOutcome(approved(), expected)).toEqual({ status: 'succeeded', reference: '000000030884cdc6', amount: 120.5 })
  })
  test('a decline does not record a payment', () => {
    expect(windcavePxPostOutcome(approved({ Authorized: '0', Success: '0' }), expected).status).toBe('failed')
  })
  test.each([['different amount', { Amount: '12.05' }], ['different transaction', { TxnRef: 'FFFF' }], ['unknown result', { StatusRequired: '1' }], ['different currency', { InputCurrencyName: 'AUD' }]])('%s needs a status check instead of being trusted', (_n, fields) => {
    expect(windcavePxPostOutcome(approved(fields), expected).status).toBe('review')
  })
  test('no response must be checked, never retried as a new charge', () => {
    expect(windcavePxPostOutcome('', expected).status).toBe('review')
  })
})

describe('refunds', () => {
  test('refunds against the original Windcave payment reference', () => {
    const xml = windcavePxPostRefund({ username: 'u', password: 'p', originalReference: '000000030884cdc6', amount: 20, txnId: 'R1', merchantReference: '04067' })
    expect(pxPayTag(xml, 'MerchantReference')).toBe('04067')
    expect(pxPayTag(xml, 'TxnType')).toBe('Refund')
    expect(pxPayTag(xml, 'DpsTxnRef')).toBe('000000030884cdc6')
    expect(pxPayTag(xml, 'Amount')).toBe('20.00')
  })
  test('an approved refund must match the refund amount', () => {
    expect(windcavePxPostOutcome(approved({ TxnType: 'Refund', Amount: '20.00' }), { ...expected, amount: 20, type: 'Refund' }).status).toBe('succeeded')
    expect(windcavePxPostOutcome(approved({ TxnType: 'Purchase', Amount: '20.00' }), { ...expected, amount: 20, type: 'Refund' }).status).toBe('review')
  })
})

describe('amounts staff may enter', () => {
  test.each([[744, true], [0.01, true], [0, false], [-5, false], [10.005, false], [20000.01, false], [Number.NaN, false]])('%p allowed: %p', (value, ok) => {
    expect(validPaymentAmount(value)).toBe(ok)
  })
})

describe('website card checkout', () => {
  const merchantReference = '04067', txnId = 'ABCDEF0123456789'
  const result = (amount = '50.00', type = 'Purchase', success = '1') => `<Response valid="1"><Success>${success}</Success><TxnType>${type}</TxnType><AmountSettlement>${amount}</AmountSettlement><CurrencySettlement>NZD</CurrencySettlement><MerchantReference>${merchantReference}</MerchantReference><TxnId>${txnId}</TxnId><DpsTxnRef>000000030884cdc6</DpsTxnRef></Response>`
  test('requests a hosted Windcave purchase for the server amount', () => {
    const xml = windcavePxPayPurchaseRequest({ userId: 'u', key: 'k', merchantReference, txnId, amount: 50, returnUrl: 'https://www.jamesblond.co.nz/temporary-booking', callbackUrl: 'https://x.supabase.co/functions/v1/booking-payments' })
    expect(pxPayTag(xml, 'TxnType')).toBe('Purchase')
    expect(pxPayTag(xml, 'AmountInput')).toBe('50.00')
    expect(pxPayTag(xml, 'MerchantReference')).toBe('04067')
  })
  test('only the matching approved purchase pays the booking', () => {
    expect(windcavePxPayPurchaseOutcome(result(), { txnId, merchantReference, amount: 50 }).status).toBe('succeeded')
    expect(windcavePxPayPurchaseOutcome(result('5.00'), { txnId, merchantReference, amount: 50 }).status).toBe('review')
    expect(windcavePxPayPurchaseOutcome(result('50.00', 'Validate'), { txnId, merchantReference, amount: 50 }).status).toBe('review')
    expect(windcavePxPayPurchaseOutcome(result('50.00', 'Purchase', '0'), { txnId, merchantReference, amount: 50 }).status).toBe('failed')
  })
})
