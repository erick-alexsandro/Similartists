/**
 * Pick the best Spotify artist match from a search result list.
 *
 * Strategy (parity with Vue behavior, minus the removed `popularity` field):
 * 1. Prefer an exact case-insensitive name match.
 * 2. Among exact matches, prefer the higher `popularity` when present;
 *    otherwise keep the first exact match.
 * 3. If no exact match, prefer the first item with `popularity` when present,
 *    otherwise the first item.
 * 4. Returns null when the list is empty (BUG-02: never crash on empty).
 *
 * Spotify removed `popularity` from Artist objects in Feb 2026 (BUG-03),
 * so missing `popularity` is handled gracefully.
 *
 * @param {Array<{name: string, popularity?: number}>} items
 * @param {string} artistName
 * @returns {{name: string, popularity?: number} | null}
 */
export function pickBestArtist(items, artistName) {
  if (!Array.isArray(items) || items.length === 0) return null;

  const normalized = artistName.toLowerCase();

  // Exact case-insensitive matches, in original order.
  const exact = items.filter((item) => item.name.toLowerCase() === normalized);

  if (exact.length > 0) {
    if (exact.length === 1) return exact[0];
    // Among exact matches, pick higher popularity when both have it.
    const hasPop = exact.every((item) => typeof item.popularity === "number");
    if (hasPop) {
      return exact.reduce((best, current) =>
        current.popularity > best.popularity ? current : best
      );
    }
    return exact[0];
  }

  // No exact match: prefer first item that has a popularity value.
  const withPop = items.find((item) => typeof item.popularity === "number");
  if (withPop) return withPop;

  return items[0];
}
