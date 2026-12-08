// Favorite models: pinned to the top of the model menu. The host keeps them in
// globalState, so the side bar and the editor tab always show the same list.
// Pure: no DOM, no VS Code, and usable from both sides of the protocol.

/** Enough for every model a backend can realistically expose, and bounded so a
 *  malformed message cannot grow globalState without limit. */
const MAX_FAVORITES = 200;
const MAX_ID_CHARS = 256;

/** The stored/messages list, cleaned: strings only, trimmed, unique, bounded. */
export function sanitizeFavorites(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const id = item.trim();
    if (!id || id.length > MAX_ID_CHARS || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= MAX_FAVORITES) break;
  }
  return out;
}

/** Add `id` when it is not a favorite yet, remove it when it is. */
export function toggleFavorite(ids: readonly string[], id: string): string[] {
  const trimmed = id.trim();
  if (!trimmed) return [...ids];
  const without = ids.filter((existing) => existing !== trimmed);
  return without.length === ids.length ? [...ids, trimmed] : without;
}

/** True when both lists hold the same ids in the same order. */
export function sameFavorites(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}
