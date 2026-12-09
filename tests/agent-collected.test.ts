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
