import { BOOKING_CATEGORY_ORDER, CATEGORY_TYPE_ORDER } from './booking-category-order';

type Category = { id: string; name: string };
type Settings = { category_id: string; type_id: string | null; sort_order: string };
type CategoryType = { id: string; name: string; sort_order: string };
const normalise = (name: string) => name.toLowerCase().replace(/³/g, '3').replace(/[^a-z0-9]/g, '');
const ranks = new Map(BOOKING_CATEGORY_ORDER.map((name, i) => [normalise(name), i]));
ranks.set(normalise('2 Ton 10m3 Tail Lift Manual'), 24);
const typeRanks = new Map<string, number>(CATEGORY_TYPE_ORDER.map((name, i) => [normalise(name), i]));
const compareOrder = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true });

/** Saved display orders override the supplied category-type/category sequence. */
export function orderBookingCategories<T extends Category>(categories: T[], settings: Settings[] = [], types: CategoryType[] = []): T[] {
  const byCategory = new Map(settings.map(s => [s.category_id, s]));
  const byType = new Map(types.map(t => [t.id, t]));
  const rank = (c: Category) => ranks.get(normalise(c.name)) ?? BOOKING_CATEGORY_ORDER.length;
  const typeRank = (c: Category) => {
    const s = byCategory.get(c.id);
    const t = s?.type_id ? byType.get(s.type_id) : undefined;
    if (t) return typeRanks.get(normalise(t.name)) ?? CATEGORY_TYPE_ORDER.length;
    const r = rank(c);
    return r < 11 ? 0 : r < 19 ? 1 : r < 22 ? 2 : r < 24 ? 3 : r < 35 ? 4 : r < 39 ? 5 : r < 44 ? 6 : 7;
  };
  return [...categories].sort((a, b) => {
    const sa = byCategory.get(a.id), sb = byCategory.get(b.id);
    const ta = sa?.type_id ? byType.get(sa.type_id) : undefined;
    const tb = sb?.type_id ? byType.get(sb.type_id) : undefined;
    const group = compareOrder(ta?.sort_order.trim() || String(typeRank(a) + 1).padStart(2, '0'), tb?.sort_order.trim() || String(typeRank(b) + 1).padStart(2, '0')) || typeRank(a) - typeRank(b);
    if (group) return group;
    const display = compareOrder(sa?.sort_order.trim() || String(rank(a) + 1).padStart(3, '0'), sb?.sort_order.trim() || String(rank(b) + 1).padStart(3, '0'));
    return display || rank(a) - rank(b) || a.name.localeCompare(b.name);
  });
}
