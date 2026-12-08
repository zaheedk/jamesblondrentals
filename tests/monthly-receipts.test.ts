import { describe, expect, it } from 'bun:test';
import { monthlyReceipts } from '../src/lib/monthly-receipts';

describe('monthlyReceipts', () => {
  const data = { receipts_monthly: [
    { month: '2026-11', type: 'Visa', receipts: 2, received: 300, refunds: 1, refunded: -200 },
    { month: '2026-11', type: 'Cash', receipts: 1, received: 50.1, refunds: 0, refunded: 0 },
    { month: '2026-10', type: 'Visa', receipts: 1, received: 99, refunds: 0, refunded: 0 },
  ] };
  it('nets refunds against receipts for the chosen month only', () => {
    const { totals } = monthlyReceipts(data).forMonth('2026-11');
    expect(totals).toEqual({ receipts: 3, refunds: 1, received: 350.1, refunded: -200, net: 150.1 });
  });
  it('reports no months for an export without receipts', () => {
    expect(monthlyReceipts({ rows: [] }).months).toEqual([]);
  });
});
