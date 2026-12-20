// Recommended rates from competitor prices. The owner chooses the position, the minimum and the maximum;
// nothing changes on the website until staff apply a recommendation.
export type Strategy = 'below_median' | 'match_median' | 'below_lowest';
export type PricingSettings = { strategy: Strategy; offset_percent: number; floor_rate: number; ceiling_rate: number | null };
export type CompetitorWatch = { id: string; location_id: string; category_id: string; market_code: string; car_group: string; class_match: string[]; strategy: Strategy; offset_percent: number; floor_rate: number; ceiling_rate: number | null };
export const watchPricingSettings = (watch: CompetitorWatch): PricingSettings => ({
  strategy: watch.strategy,
  offset_percent: Number(watch.offset_percent),
  floor_rate: Number(watch.floor_rate),
  ceiling_rate: watch.ceiling_rate == null ? null : Number(watch.ceiling_rate),
});
export type MarketQuote = { pickup_date: string; days: number; daily_rate: number; supplier: string; vehicle: string; vehicle_class: string; source?: string };
export type BandRange = { id: string; name: string; from: number; to: number };
export type SeasonRange = { id: string; start: string; end: string };
export type BandAdvice = { band: string; count: number; lowest: number | null; median: number | null; recommended: number | null; note: string };

export const MIN_QUOTES = 3;
// Long hires keep the 15-21 day rate through the summer ramp-up and peak (owner pricing rule).
const PEAK_FROM = '2026-11-01', PEAK_TO = '2027-01-05';
export const strategyLabels: Record<Strategy, string> = { below_median: 'Under the typical price', match_median: 'Match the typical price', below_lowest: 'Under the cheapest price' };

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
const inBand = (days: number, b: BandRange) => days >= b.from && days <= (b.to || Infinity);

/** One recommendation per rate band for a season, from the prices found for hires starting in that season. */
export function recommendRates(season: SeasonRange, bands: BandRange[], quotes: MarketQuote[], settings: PricingSettings): BandAdvice[] {
  const ordered = [...bands].sort((a, b) => a.from - b.from);
  const inSeason = quotes.filter(q => q.pickup_date >= season.start && q.pickup_date < season.end);
  const advice: BandAdvice[] = ordered.map(b => {
    const rates = inSeason.filter(q => inBand(q.days, b)).map(q => q.daily_rate);
    const lowest = rates.length ? Math.min(...rates) : null, mid = median(rates);
    if (rates.length < MIN_QUOTES) return { band: b.id, count: rates.length, lowest, median: mid, recommended: null, note: rates.length ? 'Too few prices found' : 'No prices found' };
    const base = settings.strategy === 'below_lowest' ? lowest! : mid!;
    const target = settings.strategy === 'match_median' ? base : base * (1 - settings.offset_percent / 100);
    let rate = Math.round(target), note = '';
    if (rate < settings.floor_rate) { rate = Math.ceil(settings.floor_rate); note = 'Held at your minimum'; }
    if (settings.ceiling_rate != null && rate > settings.ceiling_rate) { rate = Math.floor(settings.ceiling_rate); note = 'Held at your maximum'; }
    return { band: b.id, count: rates.length, lowest, median: mid, recommended: rate, note };
  });
  // A longer hire never costs more per day than a shorter one.
  let previous: number | null = null;
  for (const a of advice) {
    if (a.recommended == null) continue;
    if (previous != null && a.recommended > previous) { a.recommended = previous; a.note = 'Kept at the shorter hire’s rate'; }
    previous = a.recommended;
  }
  if (season.start <= PEAK_TO && season.end > PEAK_FROM) {
    const anchor = advice[ordered.findIndex(b => inBand(15, b))]?.recommended;
    if (anchor != null) ordered.forEach((b, i) => { const a = advice[i]; if (b.from > 15 && a.recommended != null && a.recommended < anchor) { a.recommended = anchor; a.note = 'Peak season: long hires keep the 15–21 day rate'; } });
  }
  return advice;
}

export type RateChangeRow = { category_id: string; band_id: string; daily_rate: number; revision: number };
/** The rate cells an apply would change, in the shape the staff rate save accepts. */
export function adviceChanges(category: string, advice: BandAdvice[], current: Record<string, { value: number | null; revision: number } | undefined>, chosen: (band: string) => boolean): RateChangeRow[] {
  return advice.filter(a => a.recommended != null && chosen(a.band) && current[a.band]?.value !== a.recommended)
    .map(a => ({ category_id: category, band_id: a.band, daily_rate: a.recommended!, revision: current[a.band]?.revision ?? 0 }));
}

export type CategoryAdvice = { categoryId: string; advice: BandAdvice[]; current: Record<string, { value: number | null; revision: number } | undefined> };
/** One atomic save list for selected categories, preserving each category and rate revision. */
export function bulkAdviceChanges(categories: CategoryAdvice[], selected: (category: string) => boolean): RateChangeRow[] {
  return categories.filter(c => selected(c.categoryId)).flatMap(c => adviceChanges(c.categoryId, c.advice, c.current, () => true));
}
