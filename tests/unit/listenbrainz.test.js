import { describe, it, expect, vi } from "vitest";
import { similarArtists } from "../../lib/server/listenbrainz.js";

describe("listenbrainz similarArtists (BUG-06)", () => {
  it("returns similar artists with mbid and name", async () => {
    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Map(),
      json: async () => [
        { mbid: "m1", name: "Similar One" },
        { mbid: "m2", name: "Similar Two" },
      ],
    });

    const result = await similarArtists("some-mbid", fetch);
    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({ mbid: "m1", name: "Similar One" });
  });

  it("returns empty array for empty upstream", async () => {
    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Map(),
      json: async () => [],
    });

    const result = await similarArtists("some-mbid", fetch);
    expect(result).toEqual([]);
  });

  it("uses the verbatim algorithm string", async () => {
    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Map(),
      json: async () => [],
    });

    await similarArtists("some-mbid", fetch);
    const url = fetch.mock.calls[0][0];
    expect(url).toContain(
      "algorithm=session_based_days_7500_session_300_contribution_5_threshold_10_limit_100_filter_True_skip_30"
    );
  });

  it("throws typed error on non-JSON (BUG-06)", async () => {
    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Map([["content-type", "text/html"]]),
      json: async () => {
        throw new Error("not json");
      },
    });

    await expect(similarArtists("some-mbid", fetch)).rejects.toMatchObject({
      code: "NON_JSON",
    });
  });
});
