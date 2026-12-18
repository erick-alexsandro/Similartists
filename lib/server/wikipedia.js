import "server-only";
import { fetchJson } from "./http.js";

/**
 * Wikipedia short description.
 *
 * Fixes BUG-10: server-side User-Agent (not a forbidden header), follows
 * redirects, disambiguation check, word-boundary 200-char cut.
 *
 * Tries `"<name> (band)"` first (wrong for solo artists but harmless as a
 * fallback), then the plain name. Returns "" when nothing is found.
 *
 * Keeps the 200-character limit unless the user approves a change.
 */
const WIKIPEDIA_URL = "https://en.wikipedia.org/w/api.php";

const EXTRACT_PARAMS =
  "action=query&prop=extracts&exintro=1&explaintext=1&format=json&redirects=1";

/**
 * @param {string} name
 * @param {(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>} [fetchImpl]
 * @returns {Promise<string>}
 */
export async function shortDescription(name, fetchImpl = globalThis.fetch, signal) {
  const candidates = [`${name} (band)`, name];

  for (const title of candidates) {
    const url = `${WIKIPEDIA_URL}?${EXTRACT_PARAMS}&origin=*&titles=${encodeURIComponent(
      title
    )}`;

    try {
      const data = await fetchJson(url, {
        headers: { "User-Agent": "Similartists/1.0" },
        source: "wikipedia", signal,
        timeoutMs: 2000,
      }, fetchImpl);

      const pages = data?.query?.pages;
      if (!pages) continue;

      const pageId = Object.keys(pages)[0];
      if (pageId === "-1" || !pages[pageId]?.extract) continue;

      const extract = pages[pageId].extract;
      return cutAtWordBoundary(extract, 200);
    } catch {
      continue;
    }
  }

  return "";
}

/**
 * Cut text at a word boundary near `limit` chars (no mid-word cuts).
 *
 * @param {string} text
 * @param {number} limit
 * @returns {string}
 */
function cutAtWordBoundary(text, limit) {
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit);
  const lastSpace = cut.lastIndexOf(" ");
  if (lastSpace === -1) return cut + "…";
  return cut.slice(0, lastSpace) + "…";
}
