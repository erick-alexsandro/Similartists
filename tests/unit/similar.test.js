import { describe, it, expect, vi, beforeEach } from "vitest";
import { findSimilarArtists, __resetCache } from "../../lib/server/similar.js";

beforeEach(() => {
  process.env.SPOTIFY_CLIENT_ID = "test-client-id";
  process.env.SPOTIFY_CLIENT_SECRET = "test-client-secret";
  __resetCache();
});

const mbCandidates = [
  { id: "mbid-1", name: "Deftones" },
  { id: "mbid-2", name: "Deftones Tribute" },
];

const lbData = [
  { mbid: "s1", name: "Artist One" },
  { mbid: "s2", name: "Artist Two" },
];

const spotifyResult = {
  image: "https://i.scdn.co/img.jpg",
  spotifyUrl: "https://spotify.com/artist/deftones",
};

function buildFetch(overrides = {}) {
  const calls = [];
  const fetch = vi.fn(async (url) => {
    calls.push(url);
    if (url.includes("accounts.spotify.com/api/token")) {
      return {
        ok: true,
        status: 200,
        headers: new Map(),
        json: async () => ({ access_token: "token", expires_in: 3600 }),
      };
    }
    if (url.includes("musicbrainz.org/ws/2/artist")) {
      return overrides.mbResponse || {
        ok: true,
        status: 200,
        headers: new Map([["content-type", "application/json"]]),
        json: async () => ({ artists: mbCandidates }),
      };
    }
    if (url.includes("labs.api.listenbrainz.org")) {
      return overrides.lbResponse || {
        ok: true,
        status: 200,
        headers: new Map([["content-type", "application/json"]]),
        json: async () => lbData,
      };
    }
    if (url.includes("api.spotify.com/v1/search")) {
      return {
        ok: true,
        status: 200,
        headers: new Map(),
        json: async () => ({
          artists: {
            items: [
              {
                name: "Deftones",
                external_urls: { spotify: "https://spotify.com/artist/deftones" },
                images: [{ url: "https://i.scdn.co/img.jpg", width: 640, height: 640 }],
              },
            ],
          },
        }),
      };
    }
    if (url.includes("wikipedia.org/w/api.php")) {
      return {
        ok: true,
        status: 200,
        headers: new Map([["content-type", "application/json"]]),
        json: async () => ({
          query: { pages: { "1": { extract: "A short description." } } },
        }),
      };
    }
    return { ok: true, status: 200, headers: new Map(), json: async () => ({}) };
  });
  return { fetch, calls };
}

describe("similar.js orchestration", () => {
  it("returns full contract for a normal artist", async () => {
    const { fetch } = buildFetch();
    const result = await findSimilarArtists("Deftones", { fetchImpl: fetch });

    expect(result.query).toBe("Deftones");
    expect(result.matched).toEqual({ mbid: "mbid-1", name: "Deftones" });
    expect(result.artist.name).toBe("Deftones");
    expect(result.artist.image).toBe("https://i.scdn.co/img.jpg");
    expect(result.artist.spotifyUrl).toBe("https://spotify.com/artist/deftones");
    expect(result.similar).toHaveLength(2);
    expect(result.partial).toBe(false);
    expect(result.warnings).toEqual([]);
  });

  it("falls back to second MB candidate when first has no LB data (BUG-09: panel uses matched name)", async () => {
    const { fetch } = buildFetch({
      lbResponse: {
        ok: true,
        status: 200,
        headers: new Map([["content-type", "application/json"]]),
        json: async () => [], // first candidate empty
      },
      // Second call to LB (candidate 2) returns data
    });

    // Override: first LB empty, second has data
    const callTracker = { lbCount: 0 };
    const fetch2 = vi.fn(async (url) => {
      if (url.includes("accounts.spotify.com/api/token")) {
        return { ok: true, status: 200, headers: new Map(), json: async () => ({ access_token: "token", expires_in: 3600 }) };
      }
      if (url.includes("musicbrainz.org")) {
        return { ok: true, status: 200, headers: new Map([["content-type", "application/json"]]), json: async () => ({ artists: mbCandidates }) };
      }
      if (url.includes("labs.api.listenbrainz.org")) {
        callTracker.lbCount++;
        if (callTracker.lbCount === 1) {
          return { ok: true, status: 200, headers: new Map([["content-type", "application/json"]]), json: async () => [] };
        }
        return { ok: true, status: 200, headers: new Map([["content-type", "application/json"]]), json: async () => lbData };
      }
      if (url.includes("api.spotify.com/v1/search")) {
        return {
          ok: true,
          status: 200,
          headers: new Map(),
          json: async () => ({
            artists: {
              items: [
                {
                  name: "Deftones",
                  external_urls: { spotify: "u" },
                  images: [{ url: "i", width: 300, height: 300 }],
                },
              ],
            },
          }),
        };
      }
      if (url.includes("wikipedia.org")) {
        return { ok: true, status: 200, headers: new Map([["content-type", "application/json"]]), json: async () => ({ query: { pages: { "1": { extract: "desc" } } } }) };
      }
      return { ok: true, status: 200, headers: new Map(), json: async () => ({}) };
    });

    const result = await findSimilarArtists("Deftones", { fetchImpl: fetch2 });
    expect(result.matched.name).toBe("Deftones Tribute");
    expect(result.artist.name).toBe("Deftones Tribute");
  });

  it("throws ARTIST_NOT_FOUND when MB returns no candidates", async () => {
    const { fetch } = buildFetch({
      mbResponse: { ok: true, status: 200, headers: new Map([["content-type", "application/json"]]), json: async () => ({ artists: [] }) },
    });

    await expect(findSimilarArtists("asdfghjkl", { fetchImpl: fetch })).rejects.toMatchObject({ code: "ARTIST_NOT_FOUND" });
  });

  it("throws UPSTREAM_ERROR (not ARTIST_NOT_FOUND) when MusicBrainz errors entirely", async () => {
    const fetch = vi.fn(async (url) => {
      if (url.includes("accounts.spotify.com/api/token")) {
        return { ok: true, status: 200, headers: new Map(), json: async () => ({ access_token: "token", expires_in: 3600 }) };
      }
      if (url.includes("musicbrainz.org")) {
        // MusicBrainz returns 503 — an upstream failure, not "no artist found"
        return { ok: false, status: 503, headers: new Map(), json: async () => ({}) };
      }
      return { ok: true, status: 200, headers: new Map(), json: async () => ({}) };
    });

    await expect(findSimilarArtists("kendrick lamar", { fetchImpl: fetch })).rejects.toMatchObject({ code: "UPSTREAM_ERROR" });
  });

  it("throws NO_SIMILAR_DATA when all LB candidates return empty", async () => {
    const fetch = vi.fn(async (url) => {
      if (url.includes("accounts.spotify.com/api/token")) {
        return { ok: true, status: 200, headers: new Map(), json: async () => ({ access_token: "token", expires_in: 3600 }) };
      }
      if (url.includes("musicbrainz.org")) {
        return { ok: true, status: 200, headers: new Map([["content-type", "application/json"]]), json: async () => ({ artists: mbCandidates }) };
      }
      if (url.includes("labs.api.listenbrainz.org")) {
        return { ok: true, status: 200, headers: new Map([["content-type", "application/json"]]), json: async () => [] };
      }
      return { ok: true, status: 200, headers: new Map(), json: async () => ({}) };
    });

    await expect(findSimilarArtists("Deftones", { fetchImpl: fetch })).rejects.toMatchObject({ code: "NO_SIMILAR_DATA" });
  });

  it("limits Spotify calls: 1 per artist (main + 10 similars), not 2 per artist (BUG-17)", async () => {
    const fetch = vi.fn(async (url) => {
      if (url.includes("accounts.spotify.com/api/token")) {
        return { ok: true, status: 200, headers: new Map(), json: async () => ({ access_token: "token", expires_in: 3600 }) };
      }
      if (url.includes("musicbrainz.org")) {
        return { ok: true, status: 200, headers: new Map([["content-type", "application/json"]]), json: async () => ({ artists: mbCandidates }) };
      }
      if (url.includes("labs.api.listenbrainz.org")) {
        return { ok: true, status: 200, headers: new Map([["content-type", "application/json"]]), json: async () => lbData };
      }
      if (url.includes("api.spotify.com/v1/search")) {
        return {
          ok: true,
          status: 200,
          headers: new Map(),
          json: async () => ({
            artists: {
              items: [
                {
                  name: "X",
                  external_urls: { spotify: "u" },
                  images: [{ url: "i", width: 300, height: 300 }],
                },
              ],
            },
          }),
        };
      }
      if (url.includes("wikipedia.org")) {
        return { ok: true, status: 200, headers: new Map([["content-type", "application/json"]]), json: async () => ({ query: { pages: { "1": { extract: "desc" } } } }) };
      }
      return { ok: true, status: 200, headers: new Map(), json: async () => ({}) };
    });

    const result = await findSimilarArtists("Deftones", { fetchImpl: fetch });

    const spotifySearchCalls = fetch.mock.calls.filter(([url]) => url.includes("api.spotify.com/v1/search"));
    // 1 (main) + 2 (similars) = 3 calls for 3 artists, not 6
    expect(spotifySearchCalls).toHaveLength(3);
    expect(result.similar).toHaveLength(2);
  });

  it("does not crash when one similar artist's Spotify fails (per-item isolation, BUG-01, BUG-02)", async () => {
    let callCount = 0;
    const fetch = vi.fn(async (url) => {
      if (url.includes("accounts.spotify.com/api/token")) {
        return { ok: true, status: 200, headers: new Map(), json: async () => ({ access_token: "token", expires_in: 3600 }) };
      }
      if (url.includes("musicbrainz.org")) {
        return { ok: true, status: 200, headers: new Map([["content-type", "application/json"]]), json: async () => ({ artists: mbCandidates }) };
      }
      if (url.includes("labs.api.listenbrainz.org")) {
        return { ok: true, status: 200, headers: new Map([["content-type", "application/json"]]), json: async () => [
          { mbid: "s1", name: "Artist One" },
          { mbid: "s2", name: "Artist Two" },
          { mbid: "s3", name: "Artist Three" },
        ] };
      }
      if (url.includes("api.spotify.com/v1/search")) {
        callCount++;
        if (callCount === 2) {
          // Second artist's Spotify fails
          return { ok: false, status: 401, headers: new Map(), json: async () => ({ error: { message: "unauthorized" } }) };
        }
        return {
          ok: true,
          status: 200,
          headers: new Map(),
          json: async () => ({
            artists: {
              items: [
                {
                  name: "X",
                  external_urls: { spotify: "u" },
                  images: [{ url: "i", width: 300, height: 300 }],
                },
              ],
            },
          }),
        };
      }
      if (url.includes("wikipedia.org")) {
        return { ok: true, status: 200, headers: new Map([["content-type", "application/json"]]), json: async () => ({ query: { pages: { "1": { extract: "desc" } } } }) };
      }
      return { ok: true, status: 200, headers: new Map(), json: async () => ({}) };
    });

    const result = await findSimilarArtists("Deftones", { fetchImpl: fetch });
    // Should still return results with partial=true and a warning
    expect(result.similar).toHaveLength(3);
    expect(result.partial).toBe(true);
    expect(result.warnings.length).toBeGreaterThan(0);
    // The failed artist should have null image/url but still be in the list
    const failed = result.similar.find((a) => a.name === "Artist One");
    expect(failed).toBeDefined();
    expect(failed.image).toBeNull();
  });

  it("rejects empty/whitespace input (BUG-11)", async () => {
    const { fetch } = buildFetch();
    await expect(findSimilarArtists("", { fetchImpl: fetch })).rejects.toMatchObject({ code: "EMPTY_NAME" });
    await expect(findSimilarArtists("   ", { fetchImpl: fetch })).rejects.toMatchObject({ code: "EMPTY_NAME" });
  });

  it("limits to 10 similar artists", async () => {
    const many = Array.from({ length: 15 }, (_, i) => ({ mbid: `s${i}`, name: `Artist ${i}` }));
    const fetch = vi.fn(async (url) => {
      if (url.includes("accounts.spotify.com/api/token")) {
        return { ok: true, status: 200, headers: new Map(), json: async () => ({ access_token: "token", expires_in: 3600 }) };
      }
      if (url.includes("musicbrainz.org")) {
        return { ok: true, status: 200, headers: new Map([["content-type", "application/json"]]), json: async () => ({ artists: mbCandidates }) };
      }
      if (url.includes("labs.api.listenbrainz.org")) {
        return { ok: true, status: 200, headers: new Map([["content-type", "application/json"]]), json: async () => many };
      }
      if (url.includes("api.spotify.com/v1/search")) {
        return {
          ok: true,
          status: 200,
          headers: new Map(),
          json: async () => ({
            artists: {
              items: [
                {
                  name: "X",
                  external_urls: { spotify: "u" },
                  images: [{ url: "i", width: 300, height: 300 }],
                },
              ],
            },
          }),
        };
      }
      if (url.includes("wikipedia.org")) {
        return { ok: true, status: 200, headers: new Map([["content-type", "application/json"]]), json: async () => ({ query: { pages: { "1": { extract: "desc" } } } }) };
      }
      return { ok: true, status: 200, headers: new Map(), json: async () => ({}) };
    });

    const result = await findSimilarArtists("Deftones", { fetchImpl: fetch });
    expect(result.similar).toHaveLength(10);
  });

  it("uses exactly 11 Spotify searches per full search (1 main + 10 similars; was 21)", async () => {
    const many = Array.from({ length: 15 }, (_, i) => ({ mbid: `s${i}`, name: `Artist ${i}` }));
    let spotifySearchCount = 0;
    const fetch = vi.fn(async (url) => {
      if (url.includes("accounts.spotify.com/api/token")) {
        return { ok: true, status: 200, headers: new Map(), json: async () => ({ access_token: "token", expires_in: 3600 }) };
      }
      if (url.includes("musicbrainz.org")) {
        return { ok: true, status: 200, headers: new Map([["content-type", "application/json"]]), json: async () => ({ artists: mbCandidates }) };
      }
      if (url.includes("labs.api.listenbrainz.org")) {
        return { ok: true, status: 200, headers: new Map([["content-type", "application/json"]]), json: async () => many };
      }
      if (url.includes("api.spotify.com/v1/search")) {
        spotifySearchCount++;
        return {
          ok: true,
          status: 200,
          headers: new Map(),
          json: async () => ({
            artists: {
              items: [
                {
                  name: "X",
                  external_urls: { spotify: "u" },
                  images: [{ url: "i", width: 300, height: 300 }],
                },
              ],
            },
          }),
        };
      }
      if (url.includes("wikipedia.org")) {
        return { ok: true, status: 200, headers: new Map([["content-type", "application/json"]]), json: async () => ({ query: { pages: { "1": { extract: "desc" } } } }) };
      }
      return { ok: true, status: 200, headers: new Map(), json: async () => ({}) };
    });

    await findSimilarArtists("Deftones", { fetchImpl: fetch });
    // 1 (main artist) + 10 (first 10 similars) = 11, not 1 (main) + 10×2 = 21
    expect(spotifySearchCount).toBe(11);
  });

  it("right-sizes images: main artist gets 640px target, similars get 300px target (§7 Phase 4)", async () => {
    const fetch = vi.fn(async (url) => {
      if (url.includes("accounts.spotify.com/api/token")) {
        return { ok: true, status: 200, headers: new Map(), json: async () => ({ access_token: "token", expires_in: 3600 }) };
      }
      if (url.includes("musicbrainz.org")) {
        return { ok: true, status: 200, headers: new Map([["content-type", "application/json"]]), json: async () => ({ artists: mbCandidates }) };
      }
      if (url.includes("labs.api.listenbrainz.org")) {
        return { ok: true, status: 200, headers: new Map([["content-type", "application/json"]]), json: async () => lbData };
      }
      if (url.includes("api.spotify.com/v1/search")) {
        return {
          ok: true,
          status: 200,
          headers: new Map(),
          json: async () => ({
            artists: {
              items: [
                {
                  name: "X",
                  external_urls: { spotify: "u" },
                  images: [
                    { url: "small.jpg", width: 300, height: 300 },
                    { url: "large.jpg", width: 640, height: 640 },
                  ],
                },
              ],
            },
          }),
        };
      }
      if (url.includes("wikipedia.org")) {
        return { ok: true, status: 200, headers: new Map([["content-type", "application/json"]]), json: async () => ({ query: { pages: { "1": { extract: "desc" } } } }) };
      }
      return { ok: true, status: 200, headers: new Map(), json: async () => ({}) };
    });

    const result = await findSimilarArtists("Deftones", { fetchImpl: fetch });

    // Main artist (target 640) picks large.jpg
    expect(result.artist.imageWidth).toBe(640);
    expect(result.artist.imageHeight).toBe(640);
    expect(result.artist.image).toBe("large.jpg");

    // Similar artists (target 300) pick small.jpg
    result.similar.forEach((a) => {
      expect(a.imageWidth).toBe(300);
      expect(a.imageHeight).toBe(300);
      expect(a.image).toBe("small.jpg");
    });
  });

  it("does not leak speculative-enrichment warnings when first LB candidate is empty (§7 Phase 4 item 3)", async () => {
    let lbCount = 0;
    const fetch2 = vi.fn(async (url) => {
      if (url.includes("accounts.spotify.com/api/token")) {
        return { ok: true, status: 200, headers: new Map(), json: async () => ({ access_token: "token", expires_in: 3600 }) };
      }
      if (url.includes("musicbrainz.org")) {
        return { ok: true, status: 200, headers: new Map([["content-type", "application/json"]]), json: async () => ({ artists: mbCandidates }) };
      }
      if (url.includes("labs.api.listenbrainz.org")) {
        lbCount++;
        if (lbCount === 1) {
          return { ok: true, status: 200, headers: new Map([["content-type", "application/json"]]), json: async () => [] };
        }
        return { ok: true, status: 200, headers: new Map([["content-type", "application/json"]]), json: async () => lbData };
      }
      if (url.includes("api.spotify.com/v1/search")) {
        return {
          ok: true,
          status: 200,
          headers: new Map(),
          json: async () => ({
            artists: {
              items: [
                {
                  name: "Deftones",
                  external_urls: { spotify: "u" },
                  images: [{ url: "i", width: 300, height: 300 }],
                },
              ],
            },
          }),
        };
      }
      if (url.includes("wikipedia.org")) {
        return { ok: true, status: 200, headers: new Map([["content-type", "application/json"]]), json: async () => ({ query: { pages: { "1": { extract: "desc" } } } }) };
      }
      return { ok: true, status: 200, headers: new Map(), json: async () => ({}) };
    });

    const result = await findSimilarArtists("Deftones", { fetchImpl: fetch2 });

    // Matched candidate is #2 (Deftones Tribute)
    expect(result.matched.name).toBe("Deftones Tribute");
    expect(result.artist.name).toBe("Deftones Tribute");
    // No spurious warning from candidate 1's speculative Spotify enrichment
    const spotifyWarnings = result.warnings.filter((w) => w.source === "spotify");
    expect(spotifyWarnings).toEqual([]);
  });

  it("serves repeated searches from the in-memory cache (no upstream calls)", async () => {
    const { fetch, calls } = buildFetch();

    const result1 = await findSimilarArtists("Deftones", { fetchImpl: fetch });
    const callsAfterFirst = calls.length;

    const result2 = await findSimilarArtists("Deftones", { fetchImpl: fetch });

    expect(result2).toEqual(result1);
    expect(calls.length).toBe(callsAfterFirst); // no new upstream calls
  });

  it("cache key is case-insensitive", async () => {
    const { fetch, calls } = buildFetch();

    await findSimilarArtists("Deftones", { fetchImpl: fetch });
    const callsAfterFirst = calls.length;

    await findSimilarArtists("deftones", { fetchImpl: fetch });

    expect(calls.length).toBe(callsAfterFirst); // no new upstream calls
  });

  it("different artists are cached separately", async () => {
    const { fetch, calls } = buildFetch();

    await findSimilarArtists("Deftones", { fetchImpl: fetch });
    const callsAfterFirst = calls.length;

    await findSimilarArtists("Tool", { fetchImpl: fetch });

    expect(calls.length).toBeGreaterThan(callsAfterFirst); // new upstream calls
  });

  it("__resetCache clears the cache", async () => {
    const { fetch, calls } = buildFetch();

    await findSimilarArtists("Deftones", { fetchImpl: fetch });
    const callsAfterFirst = calls.length;

    __resetCache();

    await findSimilarArtists("Deftones", { fetchImpl: fetch });

    expect(calls.length).toBeGreaterThan(callsAfterFirst); // upstream called again
  });
});
