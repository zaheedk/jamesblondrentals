import { supabase } from '@/integrations/supabase/client';
import type { CompetitorWatch, MarketQuote } from './competitor-pricing';

export type CompetitorMarket = { day?: string; failed: number; quotes: MarketQuote[] };

/** Latest completed collection for one watched market and vehicle group; competitors' own sites are checked once per market for every group. */
export async function readCompetitorMarket(watch: CompetitorWatch, today: string): Promise<CompetitorMarket> {
  const searches = () => supabase.from('competitor_rate_searches').select('collected_on', { count: 'exact' }).eq('market_code', watch.market_code).in('car_group', [watch.car_group, '']);
  const last = await searches().eq('status', 'done').order('collected_on', { ascending: false }).limit(1);
  if (last.error) throw last.error;
  const failed = await searches().eq('collected_on', today).eq('status', 'failed').limit(1);
  if (failed.error) throw failed.error;
  const day = last.data[0]?.collected_on as string | undefined;
  const quotes: MarketQuote[] = [];
  for (let from = 0; day; from += 1000) {
    const q = await supabase.from('competitor_rate_quotes').select('pickup_date,days,daily_rate,supplier,vehicle,vehicle_class,source').eq('market_code', watch.market_code).eq('collected_on', day).in('vehicle_class', watch.class_match)
      .order('pickup_date').order('days').order('daily_rate').order('id').range(from, from + 999);
    if (q.error) throw q.error;
    quotes.push(...q.data.map(x => ({ ...x, daily_rate: Number(x.daily_rate) })));
    if (q.data.length < 1000) break;
  }
  return { day, failed: failed.count || 0, quotes };
}
