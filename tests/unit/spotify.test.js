import { describe, it, expect, vi, beforeEach } from "vitest";
import { getSpotifyToken, searchArtist, __resetTokenState } from "../../lib/server/spotify.js";

// Reset module-level token cache between tests.
beforeEach(() => {
  vi.restoreAllMocks();
  __resetTokenState();
  process.env.SPOTIFY_CLIENT_ID = "test-client-id";
  process.env.SPOTIFY_CLIENT_SECRET = "test-client-secret";
});

describe("spotify token cache (BUG-04, BUG-05)", () => {
  it("returns a valid token from Spotify", async () => {
    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ access_token: "token-123", expires_in: 3600 }),
    });

    const token = await getSpotifyToken(fetch);
    expect(token).toBe("token-123");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("reuses token within expiry (with 60s margin)", async () => {
    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ access_token: "token-123", expires_in: 3600 }),
    });

    await getSpotifyToken(fetch);
    await getSpotifyToken(fetch);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("throws a typed error when credentials are missing", async () => {
    const origId = process.env.SPOTIFY_CLIENT_ID;
    const origSecret = process.env.SPOTIFY_CLIENT_SECRET;
    delete process.env.SPOTIFY_CLIENT_ID;
    delete process.env.SPOTIFY_CLIENT_SECRET;

    await expect(getSpotifyToken()).rejects.toMatchObject({ code: "CONFIG_ERROR" });

    process.env.SPOTIFY_CLIENT_ID = origId;
    process.env.SPOTIFY_CLIENT_SECRET = origSecret;
  });

  it("de-dupes concurrent refreshes (single in-flight)", async () => {
    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ access_token: "token-123", expires_in: 3600 }),
    });

    await Promise.all([getSpotifyToken(fetch), getSpotifyToken(fetch)]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("searchArtist (BUG-03, BUG-17)", () => {
  it("returns image + url in one Spotify search call (plus token call)", async () => {
    const fetch = vi.fn(async (url) => {
      if (url.includes("accounts.spotify.com/api/token")) {
        return {
          ok: true,
          status: 200,
          headers: new Map(),
          json: async () => ({ access_token: "token-123", expires_in: 3600 }),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: new Map(),
        json: async () => ({
          artists: {
            items: [
              {
                name: "Deftones",
                external_urls: {
                  spotify: "https://spotify.com/artist/deftones",
                },
                images: [
                  { url: "https://i.scdn.co/img.jpg", width: 640, height: 640 },
                ],
                popularity: 80,
              },
            ],
          },
        }),
      };
    });

    const result = await searchArtist("Deftones", fetch);
    // 1 token call + 1 search call = 2 total (not 2 search calls per artist as before)
    const searchCalls = fetch.mock.calls.filter(([u]) =>
      u.includes("api.spotify.com/v1/search")
    );
    expect(searchCalls).toHaveLength(1);
    expect(result.image).toBe("https://i.scdn.co/img.jpg");
    expect(result.imageWidth).toBe(640);
    expect(result.imageHeight).toBe(640);
    expect(result.spotifyUrl).toBe("https://spotify.com/artist/deftones");
  });

  it("returns nulls when no match (BUG-02: no crash on empty)", async () => {
    const fetch = vi.fn(async (url) => {
      if (url.includes("accounts.spotify.com/api/token")) {
        return {
          ok: true,
          status: 200,
          headers: new Map(),
          json: async () => ({ access_token: "token-123", expires_in: 3600 }),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: new Map(),
        json: async () => ({ artists: { items: [] } }),
      };
    });

    const result = await searchArtist("Nonexistent", fetch);
    expect(result.image).toBeNull();
    expect(result.imageWidth).toBeNull();
    expect(result.imageHeight).toBeNull();
    expect(result.spotifyUrl).toBeNull();
  });

  it("handles missing popularity gracefully (BUG-03)", async () => {
    const fetch = vi.fn(async (url) => {
      if (url.includes("accounts.spotify.com/api/token")) {
        return {
          ok: true,
          status: 200,
          headers: new Map(),
          json: async () => ({ access_token: "token-123", expires_in: 3600 }),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: new Map(),
        json: async () => ({
          artists: {
            items: [
              {
                name: "Deftones",
                external_urls: { spotify: "u1" },
                images: [{ url: "i1", width: 300, height: 300 }],
              },
              {
                name: "deftones",
                external_urls: { spotify: "u2" },
                images: [{ url: "i2", width: 640, height: 640 }],
              },
            ],
          },
        }),
      };
    });

    const result = await searchArtist("DEFTONES", fetch);
    // Exact case-insensitive match on first item
    expect(result.image).toBe("i1");
    expect(result.imageWidth).toBe(300);
    expect(result.imageHeight).toBe(300);
    expect(result.spotifyUrl).toBe("u1");
  });
});
