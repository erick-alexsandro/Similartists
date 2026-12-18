import "server-only";
import { fetchJson } from "./http.js";
import { escapeLucene } from "../shared/escapeLucene.js";

/**
 * MusicBrainz artist search.
 *
 * Fixes BUG-06: guarded JSON, timeout, real contact User-Agent from
 * MUSICBRAINZ_CONTACT env var, no raw query forwarding (only `query` and
 * `fmt=json` are sent).
 * Fixes BUG-07: user text is Lucene-escaped before being sent.
 *
 * MusicBrainz requires ~1 req/s average and a meaningful User-Agent.
 * Results are cached by the orchestrator.
 */
const MB_URL = "https://musicbrainz.org/ws/2/artist";

/**
 * @param {string} name
 * @param {(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>} [fetchImpl]
 * @returns {Promise<Array<{id: string, name: string}>>} up to 5 candidates
 */
export async function searchArtists(name, fetchImpl = globalThis.fetch, signal) {
  const contact = process.env.MUSICBRAINZ_CONTACT || "Similartists/1.0";

  const query = escapeLucene(name);
  const url = `${MB_URL}?query=${encodeURIComponent(query)}&fmt=json`;

  const data = await fetchJson(url, {
    headers: { "User-Agent": contact },
    source: "musicbrainz", signal, timeoutMs: 1800,
  }, fetchImpl);

  const artists = Array.isArray(data?.artists) ? data.artists : [];

  return artists.filter((a) => a?.id && typeof a.name === "string" && a.name.trim()).slice(0, 5).map((a) => ({
    id: a.id,
    name: a.name,
  }));
}
