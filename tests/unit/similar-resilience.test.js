import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchJson } from "../../lib/server/http.js";
import { artistKey, cachedSimilar, resetSimilarCache } from "../../lib/server/similar-cache.js";
import { findSimilarArtists, __resetBreakers } from "../../lib/server/similar.js";

afterEach(() => {
  vi.unstubAllEnvs();
  resetSimilarCache();
  __resetBreakers();
});

describe("lookup resilience", () => {
  it("retries eligible failures up to three total GET attempts", async () => {
    const fetch = vi.fn()
      .mockRejectedValueOnce(new TypeError("connection reset"))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ ok: true }));
    await expect(fetchJson("https://example.com", {}, fetch)).resolves.toEqual({ ok: true });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("preserves long Retry-After hints and skips permanent errors", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 429, headers: { "Retry-After": "30" } }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }));
    await expect(fetchJson("https://example.com", {}, fetch)).rejects.toMatchObject({ status: 429, retryAfter: "30" });
    await expect(fetchJson("https://example.com", {}, fetch)).rejects.toMatchObject({ status: 404 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("bounds stalled JSON parsing by the shared signal", async () => {
    const fetch = vi.fn(async () => ({ ok: true, json: () => new Promise(() => {}) }));
    await expect(fetchJson("https://example.com", {
      signal: AbortSignal.timeout(40),
    }, fetch)).rejects.toMatchObject({ code: "TIMEOUT" });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
  });

  it("normalizes Deezer when primary recommendations contain only unusable data", async () => {
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("SPOTIFY_CLIENT_ID", "");
    const fetch = vi.fn(async (url) => {
      if (url.includes("musicbrainz.org")) return Response.json({ artists: [{ id: "mbid", name: "Bj\u00f6rk" }] });
      if (url.includes("listenbrainz.org")) return Response.json([null, { name: " " }, { name: "BJ\u00d6RK" }]);
      if (url.includes("/search/artist")) return Response.json({ data: [{ id: 7, name: "Bj\u00f6rk" }] });
      if (url.includes("/artist/7/related")) {
        return Response.json({ data: [
          { id: 7, name: "Bj\u00f6rk" },
          { id: 9, name: "Fever Ray", picture_medium: "https://example.com/artist.jpg" },
          { id: 9, name: "FEVER RAY" },
        ] });
      }
      return Response.json({});
    });
    const result = await findSimilarArtists("bj\u00f6rk", { fetchImpl: fetch });
    expect(result.matched).toEqual({ mbid: null, name: "Bj\u00f6rk" });
    expect(result.similar).toEqual([{
      name: "Fever Ray", image: "https://example.com/artist.jpg",
      imageWidth: null, imageHeight: null, spotifyUrl: null, description: "",
    }]);
    expect(result.warnings).toContainEqual({ source: "listenbrainz", code: "NOT_FOUND", artist: "bj\u00f6rk" });
    const calls = fetch.mock.calls.length;
    await expect(findSimilarArtists("\uFF22\uFF2A\u00D6\uFF32\uFF2B", { fetchImpl: fetch })).resolves.toMatchObject({ query: "\uFF22\uFF2A\u00D6\uFF32\uFF2B" });
    expect(fetch).toHaveBeenCalledTimes(calls);
  });

  it("coalesces local misses and waits for a shared lease holder", async () => {
    vi.stubEnv("SUPABASE_URL", "https://example.com");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test");
    let owner;
    let fill;
    let payload;
    const fetch = vi.fn(async (_, options) => {
      const input = JSON.parse(options.body);
      if (input.action === "store") {
        expect(input.owner).toBe(owner);
        payload = input.result;
        return Response.json(null);
      }
      if (payload) return Response.json({ state: "hit", payload });
      if (owner) {
        fill({ matched: "result" });
        return Response.json({ state: "wait" });
      }
      owner = input.owner;
      return Response.json({ state: "owner" });
    });
    const load = vi.fn(() => new Promise((resolve) => { fill = resolve; }));
    const key = artistKey("  A   \uFF22  ");
    expect(key).toBe("a b");
    const signal = AbortSignal.timeout(2000);
    const first = cachedSimilar(key, load, fetch, signal);
    expect(cachedSimilar(key, load, fetch, signal)).toBe(first);
    await vi.waitFor(() => expect(load).toHaveBeenCalledOnce());
    resetSimilarCache();
    const second = cachedSimilar(key, load, fetch, signal);
    await expect(Promise.all([first, second])).resolves.toEqual([
      { matched: "result" }, { matched: "result" },
    ]);
    expect(load).toHaveBeenCalledOnce();
    expect(fetch.mock.calls.map(([, options]) => JSON.parse(options.body).action))
      .toEqual(["claim", "claim", "store", "claim"]);
  });
});
