// The booking system can return a category name with its description appended
// as markup ("2 Ton Box (9m³ - 12m³)<p>Box: 3100(L) x ..."), and may omit branch
// names. These helpers give every booking screen the same plain name and branch.

const ENTITIES: Record<string, string> = { "&amp;": "&", "&nbsp;": " ", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };

/** The vehicle's name only: text before any markup, without the "(S) " style prefix. */
export function cleanVehicleName(raw?: string | null): string {
  if (!raw) return "";
  const beforeMarkup = String(raw).split(/<[a-z!/][^>]*>/i)[0];
  const text = (beforeMarkup.trim() ? beforeMarkup : String(raw).replace(/<[^>]*>/g, " "))
    .replace(/&(amp|nbsp|lt|gt|quot|#39);/g, (entity) => ENTITIES[entity] ?? entity);
  return text.replace(/^\([A-Z]\)\s*/, "").replace(/\s+/g, " ").trim();
}

/** The description the booking system appends after the name, one line per paragraph ("" when there is none). */
export function vehicleNameDetail(raw?: string | null): string {
  if (!raw) return "";
  const text = String(raw);
  const start = text.search(/<[a-z!/][^>]*>/i);
  if (start < 0 || !text.slice(0, start).trim()) return "";
  return text.slice(start)
    .split(/<[^>]*>/)
    .map((line) => line.replace(/&(amp|nbsp|lt|gt|quot|#39);/g, (entity) => ENTITIES[entity] ?? entity).replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

const hasName = (value?: string | null): value is string =>
  !!value && !!value.trim() && !["undefined", "null", "Location not available", "Not specified"].includes(value.trim());

type Branch = { id: string | number; location?: string; name?: string };

/** A known branch name, otherwise the name of the branch with this id, otherwise "". */
export function resolveLocationName(name: string | null | undefined, id: string | number | null | undefined, branches: Branch[] | null | undefined): string {
  if (hasName(name)) return name.trim();
  if (id === null || id === undefined || String(id).trim() === "") return "";
  const branch = (branches || []).find((item) => String(item.id) === String(id));
  return (branch?.location || branch?.name || "").trim();
}
