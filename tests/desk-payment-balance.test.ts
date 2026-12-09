import { describe, expect, test } from 'bun:test'
import { deskBalance, refundableAmount, type DeskPayment } from '../src/lib/reservation-pricing'
const p = (o: Partial<DeskPayment>): DeskPayment => ({ id: 'c1', kind: 'charge', parent_id: null, amount: 100, status: 'succeeded', provider_reference: 'r', reason: '', failure_reason: null, created_at: '', ...o })
describe('balance owing shown when charging', () => {
  test('subtracts verified charges and adds back verified refunds', () => {
    expect(deskBalance(744, [p({ amount: 200 }), p({ id: 'r1', kind: 'refund', parent_id: 'c1', amount: 50 })])).toBe(594)
  })
  test('declined, pending and review attempts do not reduce the balance', () => {
    expect(deskBalance(744, [p({ status: 'failed' }), p({ status: 'processing' }), p({ status: 'review' })])).toBe(744)
  })
  test('unknown total has no balance', () => { expect(deskBalance(null, [])).toBeNull() })
})
describe('refund limit', () => {
  test('cannot refund more than the remaining original payment', () => {
    const charge = p({ amount: 100 })
    expect(refundableAmount(charge, [charge, p({ id: 'r1', kind: 'refund', parent_id: 'c1', amount: 30 }), p({ id: 'r2', kind: 'refund', parent_id: 'c1', amount: 20, status: 'failed' })])).toBe(70)
    expect(refundableAmount(p({ status: 'failed' }), [])).toBe(0)
  })
})
