import { describe, expect, it } from 'vitest';
import { agentCollectedAmount } from '@/lib/reservation-pricing';

const fee = (id: string, name: string, bond = false) => ({ id, name, data: { bond } }) as never;
const price = {
  rental: { total: 500 } as never, discountTotal: 50, insuranceTotal: 100, mileageTotal: 0,
  feeOptions: [fee('a', 'After Hours Pickup'), fee('s', 'Child Seat'), fee('b', 'Security Bond', true)],
  fees: [{ id: 'a', name: 'After Hours Pickup', total: 40 }, { id: 's', name: 'Child Seat', total: 30 }, { id: 'b', name: 'Security Bond', total: 1000 }] as never,
};

describe('agent-collected amount', () => {
  it('covers rental after discount and insurance only by default', () => expect(agentCollectedAmount(price, ['rental', 'insurance'])).toBe(550));
  it('adds after-hours and extra items when the agent collects them', () => expect(agentCollectedAmount(price, ['rental', 'insurance', 'after_hours', 'extras'])).toBe(620));
  it('never includes the security bond', () => expect(agentCollectedAmount(price, ['extras'])).toBe(30));
  it('is zero when the agent collects nothing', () => expect(agentCollectedAmount(price, [])).toBe(0));
});

import { calculateDraftPrice } from '@/lib/reservation-pricing';
describe('extra fee unit price', () => {
  const seat = { id: '11111111-1111-4111-8111-111111111111', kind: 'extra_fee', active: true, name: 'Child Seat', data: { fee_type: 'Fixed', rate: 25 } } as never;
  const ctx = { pickup: '', end: '', pickupLocationId: '', returnLocationId: '', rateLocationId: '', categoryId: '', categoryTypeId: null, driverAge: null, pickupCode: '', returnCode: '', categoryName: '' };
  const sel = (extra: object) => ({ discount_id: null, insurance_id: null, mileage_id: null, agent_collects: [], extra_fees: [{ id: '11111111-1111-4111-8111-111111111111', quantity: 3, ...extra }] });
  it('totals quantity × default unit price', () => expect(calculateDraftPrice([seat], ctx, sel({})).fees[0].total).toBe(75));
  it('totals quantity × staff-changed unit price', () => expect(calculateDraftPrice([seat], ctx, sel({ unit_price: 20 })).fees[0].total).toBe(60));
});
