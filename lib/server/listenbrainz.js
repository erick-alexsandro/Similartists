import "server-only";
import { fetchJson } from "./http.js";

/**
 * ListenBrainz Labs similar-artists lookup.
 *
 * Fixes BUG-06: guarded JSON + timeout. The `algorithm` string is kept
 * verbatim (it is dataset-specific).
 */
const LB_URL = "https://labs.api.listenbrainz.org/similar-artists/json";

const ALGORITHM =
  "session_based_days_7500_session_300_contribution_5_threshold_10_limit_100_filter_True_skip_30";

/**
 * @param {string} mbid
 * @param {(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>} [fetchImpl]
 * @returns {Promise<Array<{mbid?: string, name: string}>>}
 */
export async function similarArtists(mbid, fetchImpl = globalThis.fetch, signal) {
  const url = `${LB_URL}?artist_mbids=${encodeURIComponent(
    mbid
  )}&algorithm=${encodeURIComponent(ALGORITHM)}`;

  const data = await fetchJson(url, {
    headers: { "User-Agent": "Similartists/1.0" },
    source: "listenbrainz", signal, timeoutMs: 1800,
  }, fetchImpl);

  if (!Array.isArray(data)) return [];

  return data.filter(Boolean).map((a) => ({
    mbid: a.mbid || a.id,
    name: a.name,
  }));
}
