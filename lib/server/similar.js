import "server-only";
import { searchArtists } from "./musicbrainz.js";
import { similarArtists } from "./listenbrainz.js";
import { searchArtist } from "./spotify.js";
import { shortDescription } from "./wikipedia.js";
import { pickImage } from "../shared/pickImage.js";
import { TTLCache } from "./cache.js";
import { CircuitBreaker } from "./circuit-breaker.js";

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
 *   "warnings": [ { "source": "spotify|wikipedia|musicbrainz|listenbrainz", "code": "RATE_LIMITED|TIMEOUT|NOT_FOUND|ERROR|CIRCUIT_OPEN", "artist": "…" } ]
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
 *  3. ListenBrainz: check all candidates IN PARALLEL, use first with data — avoids sequential latency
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

/**
 * Per-provider circuit breakers. Module-level so state persists across
 * invocations on a warm serverless instance; resets on cold start.
 *
 * Thresholds sized to the measured latency distribution:
 *   MusicBrainz  — p50 ~1.2s, p95 ~5s, 7/12 errors → tight threshold, fast trip
 *   Wikipedia    — 86% error rate → fast trip, graceful degradation to ""
 *   ListenBrainz — healthy in measurement, but protected anyway
 *   Spotify      — not yet called (config), but protected once configured
 */
const mbBreaker = new CircuitBreaker({
  name: "musicbrainz",
  failureThreshold: 3,
  resetTimeoutMs: 30000,
  halfOpenMaxCalls: 1,
  halfOpenSuccessesRequired: 1,
});

const lbBreaker = new CircuitBreaker({
  name: "listenbrainz",
  failureThreshold: 3,
  resetTimeoutMs: 30000,
  halfOpenMaxCalls: 1,
  halfOpenSuccessesRequired: 1,
});

const spotifyBreaker = new CircuitBreaker({
  name: "spotify",
  failureThreshold: 3,
  resetTimeoutMs: 30000,
  halfOpenMaxCalls: 1,
  halfOpenSuccessesRequired: 1,
});

const wikiBreaker = new CircuitBreaker({
  name: "wikipedia",
  failureThreshold: 3,
  resetTimeoutMs: 30000,
  halfOpenMaxCalls: 1,
  halfOpenSuccessesRequired: 1,
});

/** Reset all breakers to CLOSED. For testing only. */
export function __resetBreakers() {
  for (const b of [mbBreaker, lbBreaker, spotifyBreaker, wikiBreaker]) {
    b.state = "closed";
    b.failures = 0;
    b.lastFailureTime = null;
    b.halfOpenCalls = 0;
    b.halfOpenSuccesses = 0;
  }
}

/**
 * Overall timeout for the entire orchestration.
 * Netlify: 30s limit for serverless functions. We set a safety margin below
 * the platform limit.
 */
const ORCHESTRATION_TIMEOUT_MS = 15000; // 15s - leaves 15s margin under 30s Netlify limit

/**
 * Run a promise with a timeout.
 * @template T
 * @param {Promise<T>} promise
 * @param {number} ms
 * @param {string} label
 * @returns {Promise<T>}
 */
function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms)
    ),
  ]);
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
  // Circuit breaker: fail fast when MB is repeatedly down instead of burning
  // the timeout budget on 5s timeouts. MB is a hard dependency — when it's
  // open we still 502 (UPSTREAM_ERROR), but fast rather than slow.
  let candidates;
  let mbErrored = false;
  try {
    candidates = await mbBreaker.execute(() =>
      withTimeout(searchArtists(name, fetchImpl), 2500, "MusicBrainz search")
    );
  } catch (err) {
    mbErrored = true;
    if (err.code === "CIRCUIT_OPEN") {
      addWarning("musicbrainz", "CIRCUIT_OPEN", name);
      console.error(`[similartists] MusicBrainz circuit open for "${name}"`);
    } else {
      const code = err.message.includes("timed out") ? "TIMEOUT" : (err.code === "TIMEOUT" ? "TIMEOUT" : "ERROR");
      addWarning("musicbrainz", code, name);
      console.error(`[similartists] MusicBrainz error for "${name}":`, err.message);
    }
    candidates = [];
  }

  // MusicBrainz itself failed (rate-limited, bad UA, network) — not "artist
  // doesn't exist." Return 502 so the user sees an upstream problem, not a
  // misleading "not found" (matches what happened on the Vercel deploy).
  if (mbErrored) {
    const err = new Error("UPSTREAM_ERROR");
    err.code = "UPSTREAM_ERROR";
    err.warnings = warnings;
    // Preserve original error details for debugging
    err.upstream = warnings[warnings.length - 1]?.source || "musicbrainz";
    err.upstreamCode = warnings[warnings.length - 1]?.code || "ERROR";
    throw err;
  }

  if (candidates.length === 0) {
    const err = new Error("ARTIST_NOT_FOUND");
    err.code = "ARTIST_NOT_FOUND";
    err.warnings = warnings;
    throw err;
  }

  // Step 2: Check ALL candidates with ListenBrainz IN PARALLEL (not sequentially).
  // This avoids the sequential 5 × 8s = 40s latency in the worst case.
  // We use Promise.allSettled so one failure doesn't block others.
  const lbPromises = candidates.map((candidate) =>
    lbBreaker.execute(() =>
      withTimeout(similarArtists(candidate.id, fetchImpl), 5000, `ListenBrainz ${candidate.name}`)
    )
      .then((data) => ({ candidate, data, error: null }))
      .catch((err) => {
        if (err.code === "CIRCUIT_OPEN") {
          addWarning("listenbrainz", "CIRCUIT_OPEN", candidate.name);
        } else {
          addWarning("listenbrainz", err.code === "TIMEOUT" ? "TIMEOUT" : "ERROR", candidate.name);
        }
        return { candidate, data: [], error: err };
      })
  );

  const lbResults = await Promise.allSettled(lbPromises);

  // Find the first candidate with non-empty similar-artist data.
  let matched = null;
  let similarData = [];

  for (const result of lbResults) {
    if (result.status === "fulfilled") {
      const { candidate, data, error } = result.value;
      if (error) {
        addWarning("listenbrainz", error.code === "TIMEOUT" ? "TIMEOUT" : "ERROR", candidate.name);
        continue;
      }
      if (Array.isArray(data) && data.length > 0) {
        matched = candidate;
        similarData = data;
        break;
      }
      // LB returned empty — not an error, just no data for this candidate
    } else {
      // Should not happen with allSettled, but handle defensively
      addWarning("listenbrainz", "ERROR", "unknown");
    }
  }

  if (!matched || similarData.length === 0) {
    const err = new Error("NO_SIMILAR_DATA");
    err.code = "NO_SIMILAR_DATA";
    err.warnings = warnings;
    throw err;
  }

  // Step 3: Enrich the matched main artist (with its MBID for the panel).
  let mainArtist = null;
  const processArtist = async (artistName, isMain = false, mbid = undefined) => {
    let image = null;
    let imageWidth = null;
    let imageHeight = null;
    let spotifyUrl = null;
    let description = "";
    const localWarnings = [];

    const addLocalWarning = (source, code, artist) => {
      localWarnings.push({ source, code, artist });
    };

    const targetSize = isMain ? 640 : 300;

    const [spotifyResult, wikiResult] = await Promise.allSettled([
      spotifyBreaker.execute(() => searchArtist(artistName, fetchImpl, targetSize)).catch((err) => {
        if (err.code === "CIRCUIT_OPEN") {
          addLocalWarning("spotify", "CIRCUIT_OPEN", artistName);
        } else {
          addLocalWarning("spotify", err.code === "TIMEOUT" ? "TIMEOUT" : "ERROR", artistName);
        }
        return { image: null, imageWidth: null, imageHeight: null, spotifyUrl: null };
      }),
      wikiBreaker.execute(() => shortDescription(artistName, fetchImpl)).catch((err) => {
        if (err.code === "CIRCUIT_OPEN") {
          addLocalWarning("wikipedia", "CIRCUIT_OPEN", artistName);
        } else {
          addLocalWarning("wikipedia", err.code === "TIMEOUT" ? "TIMEOUT" : "ERROR", artistName);
        }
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
      artist: {
        mbid: isMain ? mbid : undefined,
        name: artistName, // MusicBrainz canonical name — no capitalizeArtist mangling (BUG-08)
        image,
        imageWidth,
        imageHeight,
        description,
        spotifyUrl,
      },
      warnings: localWarnings,
    };
  };

  // Enrich the main artist
  const mainEnrichment = await processArtist(matched.name, true, matched.id);
  mainArtist = mainEnrichment.artist;
  mainEnrichment.warnings.forEach((w) => addWarning(w.source, w.code, w.artist));

  // Step 4: First 10 similar artists, per-item failure isolation.
  const top10 = similarData.slice(0, 10);
  const enrichments = await Promise.all(
    top10.map((a) => processArtist(a.name, false))
  );
  const similarResults = enrichments.map((e) => e.artist);
  enrichments.forEach((e) =>
    e.warnings.forEach((w) => addWarning(w.source, w.code, w.artist))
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