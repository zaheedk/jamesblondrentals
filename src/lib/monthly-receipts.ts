import { z } from 'zod';

const line = z.object({ month: z.string().regex(/^\d{4}-\d{2}$/), type: z.string(), receipts: z.number().int(), received: z.number().finite(), refunds: z.number().int(), refunded: z.number().finite() });
const shape = z.object({ receipts_monthly: z.array(line) });
const cents = (value: number) => Math.round(value * 100) / 100;

export function monthlyReceipts(data: unknown) {
  const parsed = shape.safeParse(data);
  const lines = parsed.success ? parsed.data.receipts_monthly : [];
  const months = [...new Set(lines.map(item => item.month))].sort();
  const forMonth = (month: string) => {
    const rows = lines.filter(item => item.month === month).map(item => ({ ...item, net: cents(item.received + item.refunded) })).sort((a, b) => b.net - a.net);
    const totals = rows.reduce((sum, row) => ({ receipts: sum.receipts + row.receipts, refunds: sum.refunds + row.refunds, received: cents(sum.received + row.received), refunded: cents(sum.refunded + row.refunded), net: cents(sum.net + row.net) }), { receipts: 0, refunds: 0, received: 0, refunded: 0, net: 0 });
    return { rows, totals };
  };
  return { months, forMonth };
}
