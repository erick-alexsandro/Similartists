import "server-only";
import { fetchJson, FetchError } from "./http.js";

/**
 * Spotify client-credentials token cache.
 *
 * Expiry-aware (refreshes 60s before expiry) with in-flight de-duplication
 * so concurrent requests don't each trigger a new token request. Fixes
 * BUG-04 (race / no expiry / token exposed to browser) and BUG-05
 * (no Cache-Control on failures).
 *
 * Secrets (SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET) stay server-side.
 */
const TOKEN_URL = "https://accounts.spotify.com/api/token";

let accessToken = null;
let expiresAt = 0; // epoch ms
let refreshPromise = null; // in-flight de-dupe

/**
 * Reset module-level token state. For testing only.
 */
export function __resetTokenState() {
  accessToken = null;
  expiresAt = 0;
  refreshPromise = null;
}

/**
 * Obtain a valid Spotify access token, refreshing as needed.
 *
 * @param {(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>} [fetchImpl]
 * @returns {Promise<string>}
 */
export async function getSpotifyToken(fetchImpl = globalThis.fetch) {
  const now = Date.now();

  // Token still valid (with 60s safety margin).
  if (accessToken && now < expiresAt - 60000) {
    return accessToken;
  }

  // In-flight refresh: share the same promise across concurrent callers.
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const clientId = process.env.SPOTIFY_CLIENT_ID;
      const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;

      if (!clientId || !clientSecret) {
        throw new FetchError("Missing SPOTIFY_CLIENT_ID or SPOTIFY_CLIENT_SECRET", {
          code: "CONFIG_ERROR",
          source: "spotify",
        });
      }

      const auth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");

      const res = await fetchImpl(TOKEN_URL, {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: "grant_type=client_credentials",
      });

      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new FetchError(`Spotify token error ${res.status}: ${text.slice(0, 200)}`, {
          code: "HTTP_ERROR",
          status: res.status,
          source: "spotify",
        });
      }

      const data = await res.json();

      if (!data.access_token) {
        throw new FetchError("Spotify token response missing access_token", {
          code: "NON_JSON",
          source: "spotify",
        });
      }

      accessToken = data.access_token;
      // expires_in is in seconds; refresh 60s early.
      expiresAt = Date.now() + (data.expires_in || 3600) * 1000 - 60000;

      return accessToken;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

/**
 * Search Spotify for an artist and return both image URL and Spotify URL in
 * a single request (fixes BUG-17: 21 Spotify searches → 11 per user search).
 *
 * Uses pickBestArtist (single matcher, handles missing popularity) so image
 * and URL always refer to the same artist (fixes BUG-03).
 *
 * @param {string} name
 * @param {(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>} [fetchImpl]
 * @param {number} [targetSize=640]  // target image size; ~640 for main (400px at 2x), ~300 for similars (100px at 2x)
 * @returns {Promise<{ image: string | null, imageWidth: number|null, imageHeight: number|null, spotifyUrl: string | null }>}
 */
export async function searchArtist(name, fetchImpl = globalThis.fetch, targetSize = 640) {
  const token = await getSpotifyToken(fetchImpl);

  const url = `https://api.spotify.com/v1/search?q=${encodeURIComponent(
    name
  )}&type=artist&limit=10`;

  const data = await fetchJson(url, {
    headers: { Authorization: `Bearer ${token}` },
    source: "spotify",
  }, fetchImpl);

  const items = data?.artists?.items || [];

  const { pickBestArtist } = await import("../shared/pickBestArtist.js");
  const { pickImage } = await import("../shared/pickImage.js");

  const best = pickBestArtist(items, name);

  if (!best) {
    return { image: null, imageWidth: null, imageHeight: null, spotifyUrl: null };
  }

  const chosen = pickImage(best.images, targetSize);

  return {
    image: chosen ? chosen.url : null,
    imageWidth: chosen ? chosen.width : null,
    imageHeight: chosen ? chosen.height : null,
    spotifyUrl: best.external_urls?.spotify || null,
  };
}
