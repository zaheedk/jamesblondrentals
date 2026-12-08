import { z } from 'zod';

const revenueRow = z.object({
  days: z.union([z.literal(30), z.literal(365)]), branch: z.string(),
  current: z.number().finite().nonnegative(), prior: z.number().finite().nonnegative().nullable(),
  current_count: z.number().int().nonnegative(), prior_count: z.number().int().nonnegative().nullable(),
  unpriced: z.number().int().nonnegative(), prior_unpriced: z.number().int().nonnegative().nullable(),
});
const revenueData = z.object({ rows: z.array(revenueRow) });
export function dashboardRevenue(data: unknown, days: 30 | 365, branch = '') {
  const parsed = revenueData.safeParse(data);
  if (!parsed.success) return null;
  return parsed.data.rows.find(row => row.days === days && row.branch === branch) || null;
}
export const rentalMoney = (value: number) => new Intl.NumberFormat('en-NZ', { style: 'currency', currency: 'NZD', maximumFractionDigits: 2 }).format(value);