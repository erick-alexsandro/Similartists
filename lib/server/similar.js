import "server-only";
import { searchArtists } from "./musicbrainz.js";
import { similarArtists } from "./listenbrainz.js";
import { searchArtist } from "./spotify.js";
import { shortDescription } from "./wikipedia.js";
import { CircuitBreaker } from "./circuit-breaker.js";
import { abortable, FetchError } from "./http.js";
import { artistKey, cachedSimilar, resetSimilarCache } from "./similar-cache.js";
import { deezerRecommendations } from "./deezer.js";

const LOOKUP_TIMEOUT_MS = 15000;

function providerBreaker(name) {
  return new CircuitBreaker({
    name,
    failureThreshold: 3,
    resetTimeoutMs: 30000,
    halfOpenMaxCalls: 1,
    halfOpenSuccessesRequired: 1,
  });
}

const mbBreaker = providerBreaker("musicbrainz");
const lbBreaker = providerBreaker("listenbrainz");
const spotifyBreaker = providerBreaker("spotify");
const wikiBreaker = providerBreaker("wikipedia");

export const __resetCache = resetSimilarCache;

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

function usableRecommendations(entries, matched) {
  const seen = new Set([artistKey(matched.name)]);
  return entries.filter((entry) => {
    if (typeof entry?.name !== "string") return false;
    const key = artistKey(entry.name);
    if (!key || seen.has(key) || (matched.id && (entry.mbid === matched.id || entry.id === matched.id))) {
      return false;
    }
    seen.add(key);
    return true;
  }).slice(0, 10);
}

export async function findSimilarArtists(rawName, { fetchImpl = globalThis.fetch } = {}) {
  const name = rawName.trim();
  if (!name || name.length > 100) {
    const code = name ? "NAME_TOO_LONG" : "EMPTY_NAME";
    throw new FetchError(code, { code });
  }

  const deadline = Date.now() + LOOKUP_TIMEOUT_MS;
  const signal = AbortSignal.timeout(LOOKUP_TIMEOUT_MS);
  try {
    const result = await abortable(
      () => cachedSimilar(artistKey(name), () => lookup(name, fetchImpl, deadline, signal), fetchImpl, signal),
      signal,
    );
    return { ...result, query: name };
  } catch (err) {
    if (signal.aborted || err.name === "TimeoutError" || err.name === "AbortError") {
      throw new FetchError("Similar artist lookup timed out", { code: "UPSTREAM_ERROR" });
    }
    throw err;
  }
}

async function lookup(name, fetchImpl, deadline, signal) {
  const phaseSignal = (ms) => AbortSignal.any([signal, AbortSignal.timeout(ms)]);
  const warnings = [];
  function warn(source, code, artist) {
    warnings.push({ source, code, artist });
  }
  function warnError(source, error, artist) {
    const code = error.status === 429 ? "RATE_LIMITED" :
      error.name === "TimeoutError" ? "TIMEOUT" :
      ["CIRCUIT_OPEN", "TIMEOUT"].includes(error.code) ? error.code : "ERROR";
    warn(source, code, artist);
  }

  let candidates = [];
  let primaryError;
  try {
    candidates = await mbBreaker.execute(() => searchArtists(name, fetchImpl, phaseSignal(4000)));
  } catch (err) {
    primaryError = err;
    warnError("musicbrainz", err, name);
  }

  const lbSignal = phaseSignal(4000);
  const outcomes = await Promise.allSettled(candidates.map((candidate) =>
    lbBreaker.execute(async () => ({
      candidate,
      similar: usableRecommendations(await similarArtists(candidate.id, fetchImpl, lbSignal), candidate),
    }))
  ));
  for (const [index, outcome] of outcomes.entries()) {
    if (outcome.status === "rejected") warnError("listenbrainz", outcome.reason, candidates[index].name);
  }

  const selected = outcomes.find((outcome) =>
    outcome.status === "fulfilled" && outcome.value.similar.length > 0
  );
  let matched = selected?.value.candidate;
  let similar = selected?.value.similar;
  let fromDeezer = false;

  if (!matched) {
    const firstFailure = outcomes.find((outcome) => outcome.status === "rejected")?.reason;
    if (outcomes.every((outcome) => outcome.status === "rejected")) primaryError ??= firstFailure;
    let fallback;
    let fallbackError;
    try {
      fallback = await deezerRecommendations(name, fetchImpl, phaseSignal(4000));
    } catch (err) {
      fallbackError = err;
      warnError("deezer", err, name);
    }
    const related = fallback ? usableRecommendations(fallback.similar, fallback.matched) : [];
    if (!related.length) {
      const limited = primaryError?.status === 429 ? primaryError : fallbackError?.status === 429 ? fallbackError : null;
      const code = limited ? "RATE_LIMITED" : primaryError ? "UPSTREAM_ERROR" :
        candidates.length || fallback ? "NO_SIMILAR_DATA" : "ARTIST_NOT_FOUND";
      throw new FetchError(code, { code, retryAfter: limited?.retryAfter });
    }
    if (!primaryError) {
      warn(candidates.length ? "listenbrainz" : "musicbrainz", "NOT_FOUND", name);
    }
    matched = fallback.matched;
    similar = related;
    fromDeezer = true;
  }

  // Leave time for publishing the result after optional enrichment.
  const enrichmentSignal = phaseSignal(Math.max(0, deadline - Date.now() - 850));

  async function enrich(entry, isMain) {
    const [spotify, wiki] = await Promise.allSettled([
      spotifyBreaker.execute(() => abortable(
        () => searchArtist(entry.name, fetchImpl, isMain ? 640 : 300, enrichmentSignal),
        enrichmentSignal,
      )),
      wikiBreaker.execute(() => shortDescription(entry.name, fetchImpl, enrichmentSignal)),
    ]);
    if (spotify.status === "rejected") warnError("spotify", spotify.reason, entry.name);
    if (wiki.status === "rejected") warnError("wikipedia", wiki.reason, entry.name);

    const imageSize = isMain ? "picture_big" : "picture_medium";
    const deezerImage = fromDeezer && [entry[imageSize], entry.picture].find((image) =>
      typeof image === "string" && image.startsWith("https://")
    );
    return {
      ...(isMain ? { mbid: fromDeezer ? null : entry.id } : {}),
      name: entry.name,
      image: spotify.value?.image || deezerImage || null,
      imageWidth: spotify.value?.imageWidth ?? null,
      imageHeight: spotify.value?.imageHeight ?? null,
      description: wiki.value ?? "",
      spotifyUrl: spotify.value?.spotifyUrl ?? null,
    };
  }

  const [artist, ...recommendations] = await Promise.all([
    enrich(matched, true),
    ...similar.map((entry) => enrich(entry, false)),
  ]);
  return {
    matched: { mbid: fromDeezer ? null : matched.id, name: matched.name },
    artist,
    similar: recommendations,
    partial: warnings.length > 0,
    warnings,
  };
}
