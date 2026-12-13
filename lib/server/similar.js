import "server-only";
import { searchArtists } from "./musicbrainz.js";
import { similarArtists } from "./listenbrainz.js";
import { searchArtist } from "./spotify.js";
import { shortDescription } from "./wikipedia.js";
import { pickImage } from "../shared/pickImage.js";
import { TTLCache } from "./cache.js";

/**
 * API contract (JSDoc typedef):
 *
 * GET /api/similar?name=<string>
 *
 * 200:
 * {
 *   "query": "deftones",
 *   "matched": { "mbid": "...", "name": "Deftones" },
 *   "artist":  { "name": "...", "image": "https://…|null", "description": "…|"", "spotifyUrl": "…|null" },
 *   "similar": [ { "mbid": "...", "name": "...", "image": "…|null", "description": "…|"", "spotifyUrl": "…|null" } ],
 *   "partial": false,
 *   "warnings": [ { "source": "spotify|wikipedia", "code": "RATE_LIMITED|TIMEOUT|NOT_FOUND|ERROR", "artist": "…" } ]
 * }
 *
 * Errors:
 *   400 INVALID_NAME
 *   404 ARTIST_NOT_FOUND
 *   404 NO_SIMILAR_DATA
 *   429 RATE_LIMITED (+Retry-After)
 *   502 UPSTREAM_ERROR
 */

/**
 * Orchestrator: given a user-supplied artist name, return the matched artist
 * panel plus up to 10 enriched similar artists.
 *
 * Flow:
 *  1. Validate & trim name (1-100 chars) — BUG-11
 *  2. MusicBrainz: up to 5 candidates (Lucene-escaped) — BUG-07
 *  3. ListenBrainz: try candidates sequentially until non-empty — stops at first success
 *  4. Panel uses the matched MB artist's canonical name — BUG-09
 *  5. Enrich main artist + first 10 similars in parallel (image + URL in one Spotify call each — BUG-17, BUG-03)
 *  6. Per-item failure isolation via Promise.allSettled — BUG-01, BUG-02
 *
 * @param {string} rawName
 * @param {Object} deps
 * @param {Function} [deps.fetchImpl]
 * @returns {Promise<{query, matched, artist, similar, partial, warnings}>}
 */

/**
 * Result cache: normalized artist name → orchestrator result.
 * TTL 24 h (matches s-maxage=86400 on /api/similar), bounded to 100 entries.
 * Best-effort only: serverless instances don't share memory; never relied on
 * for correctness (§6.4).
 */
let resultCache = new TTLCache(24 * 60 * 60 * 1000, 100);

/**
 * Clear the result cache. For testing only.
 */
export function __resetCache() {
  resultCache = new TTLCache(24 * 60 * 60 * 1000, 100);
}

export async function findSimilarArtists(rawName, { fetchImpl = globalThis.fetch } = {}) {
  const name = rawName.trim();

  // BUG-11: reject empty/whitespace at the boundary (400 handled by route handler)
  if (!name || name.length > 100) {
    const err = new Error(!name ? "EMPTY_NAME" : "NAME_TOO_LONG");
    err.code = !name ? "EMPTY_NAME" : "NAME_TOO_LONG";
    throw err;
  }

  // §6.4 in-memory cache: return stored result without upstream calls.
  const cacheKey = name.toLowerCase();
  const cached = resultCache.get(cacheKey);
  if (cached) {
    console.log(`[similartists] cache hit for "${name}"`);
    return { ...cached };
  }

  const warnings = [];
  let partial = false;

  const addWarning = (source, code, artist) => {
    warnings.push({ source, code, artist });
    partial = true;
  };

  // Step 1: MusicBrainz candidates (up to 5).
  let candidates;
  try {
    candidates = await searchArtists(name, fetchImpl);
  } catch (err) {
    addWarning("musicbrainz", err.code === "TIMEOUT" ? "TIMEOUT" : "ERROR", name);
    candidates = [];
  }

  if (candidates.length === 0) {
    const err = new Error("ARTIST_NOT_FOUND");
    err.code = "ARTIST_NOT_FOUND";
    err.warnings = warnings;
    throw err;
  }

  // Step 2: Try each MB candidate with ListenBrainz until one has data.
  let similarData = [];
  let matched = null;

  for (const candidate of candidates) {
    let data;
    try {
      data = await similarArtists(candidate.id, fetchImpl);
    } catch (err) {
      addWarning("listenbrainz", err.code === "TIMEOUT" ? "TIMEOUT" : "ERROR", candidate.name);
      continue;
    }

    if (Array.isArray(data) && data.length > 0) {
      matched = candidate;
      similarData = data;
      break;
    }
  }

  if (!matched || similarData.length === 0) {
    const err = new Error("NO_SIMILAR_DATA");
    err.code = "NO_SIMILAR_DATA";
    err.warnings = warnings;
    throw err;
  }

  // Step 3: Enrich main artist + first 10 similars.
  // Main-artist enrichment runs in parallel with the MB→LB chain structurally
  // here (data already fetched). Each artist gets ONE Spotify call for image+URL.
  // Right-sized images per §7 Phase 4: ~640px for the 400px main image at 2x,
  // ~300px for the 100px similar-artist circles at 2x.
  const processArtist = async (artistName, isMain = false) => {
    let image = null;
    let imageWidth = null;
    let imageHeight = null;
    let spotifyUrl = null;
    let description = "";

    const targetSize = isMain ? 640 : 300;

    const [spotifyResult, wikiResult] = await Promise.allSettled([
      searchArtist(artistName, fetchImpl, targetSize).catch((err) => {
        addWarning("spotify", err.code === "TIMEOUT" ? "TIMEOUT" : "ERROR", artistName);
        return { image: null, imageWidth: null, imageHeight: null, spotifyUrl: null };
      }),
      shortDescription(artistName, fetchImpl).catch((err) => {
        addWarning("wikipedia", err.code === "TIMEOUT" ? "TIMEOUT" : "ERROR", artistName);
        return "";
      }),
    ]);

    if (spotifyResult.status === "fulfilled") {
      image = spotifyResult.value.image;
      imageWidth = spotifyResult.value.imageWidth;
      imageHeight = spotifyResult.value.imageHeight;
      spotifyUrl = spotifyResult.value.spotifyUrl;
    }

    if (wikiResult.status === "fulfilled") {
      description = wikiResult.value;
    }

    return {
      mbid: isMain ? matched.id : undefined,
      name: artistName, // MusicBrainz canonical name — no capitalizeArtist mangling (BUG-08)
      image,
      imageWidth,
      imageHeight,
      description,
      spotifyUrl,
    };
  };

  // Main artist uses the matched MB name (BUG-09: panel matches the list).
  const mainArtist = await processArtist(matched.name, true);

  // First 10 similar artists, per-item failure isolation.
  const top10 = similarData.slice(0, 10);
  const similarResults = await Promise.all(
    top10.map((a) => processArtist(a.name, false))
  );

  const result = {
    query: name,
    matched: { mbid: matched.id, name: matched.name },
    artist: mainArtist,
    similar: similarResults,
    partial,
    warnings,
  };

  resultCache.set(cacheKey, result);
  console.log(`[similartists] cache miss for "${name}", stored`);
  return result;
}
