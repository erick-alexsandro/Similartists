import { describe, it, expect, vi } from "vitest";
import { searchArtists } from "../../lib/server/musicbrainz.js";

describe("musicbrainz searchArtists (BUG-06, BUG-07)", () => {
  it("escapes Lucene reserved characters", async () => {
    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Map(),
      json: async () => ({ artists: [] }),
    });

    await searchArtists('AC/DC', fetch);

    const calledUrl = fetch.mock.calls[0][0];
    expect(calledUrl).toContain("query=AC%5C%2FDC");
    // Real contact UA from env (not placeholder)
    const headers = fetch.mock.calls[0][1]?.headers;
    expect(headers).toBeDefined();
  });

  it("uses MUSICBRAINZ_CONTACT env var for User-Agent", async () => {
    const orig = process.env.MUSICBRAINZ_CONTACT;
    process.env.MUSICBRAINZ_CONTACT = "Similartirs/1.0 (ericalexcontact@gmail.com)";

    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Map(),
      json: async () => ({ artists: [] }),
    });

    await searchArtists("Deftones", fetch);
    const headers = fetch.mock.calls[0][1]?.headers;
    expect(headers["User-Agent"]).toBe("Similartirs/1.0 (ericalexcontact@gmail.com)");

    process.env.MUSICBRAINZ_CONTACT = orig;
  });

  it("returns up to 5 candidates with id and name", async () => {
    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Map(),
      json: async () => ({
        artists: [
          { id: "a1", name: "Artist One" },
          { id: "a2", name: "Artist Two" },
          { id: "a3", name: "Artist Three" },
          { id: "a4", name: "Artist Four" },
          { id: "a5", name: "Artist Five" },
          { id: "a6", name: "Artist Six" },
        ],
      }),
    });

    const result = await searchArtists("Deftones", fetch);
    expect(result).toHaveLength(5);
    expect(result[0]).toEqual({ id: "a1", name: "Artist One" });
    expect(result[4]).toEqual({ id: "a5", name: "Artist Five" });
  });

  it("throws typed error on non-JSON upstream (BUG-06)", async () => {
    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Map([["content-type", "text/html"]]),
      text: async () => "<html>503 Service Unavailable</html>",
    });

    // fetchJson checks content-type before json(); mock json to never be called
    const fetchWithJson = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Map([["content-type", "text/html"]]),
      json: async () => {
        throw new Error("not json");
      },
    });

    await expect(searchArtists("Deftones", fetchWithJson)).rejects.toMatchObject({
      code: "NON_JSON",
    });
  });
});
