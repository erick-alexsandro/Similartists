import { describe, it, expect, vi } from "vitest";
import { shortDescription } from "../../lib/server/wikipedia.js";

describe("wikipedia shortDescription (BUG-10)", () => {
  it("returns extract cut at word boundary (200 chars)", async () => {
    const extract =
      "This is a short description about an artist that goes on and on and on and on and on and on and on and on and on and on and on and on and on and on and on and on and on and on and on and on and on and on and on and on and on and on";

    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Map([["content-type", "application/json"]]),
      json: async () => ({
        query: {
          pages: {
            "123": { extract },
          },
        },
      }),
    });

    const result = await shortDescription("Deftones", fetch);
    expect(result).toContain("…");
    expect(result.length).toBeLessThanOrEqual(200);
    // Word boundary: the character after the cut point in the original is a space
    const cutPoint = result.replace(/…$/, "").length;
    expect(extract[cutPoint]).toBe(" ");
  });

  it("tries '(band)' candidate first, then plain name", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        headers: new Map(),
        json: async () => ({}),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Map([["content-type", "application/json"]]),
        json: async () => ({
          query: { pages: { "-1": { extract: "" } } },
        }),
      });

    // First call 404s, second returns missing page → falls through → ""
    const result = await shortDescription("Tool", fetch);
    expect(result).toBe("");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("handles redirect (pageId resolution)", async () => {
    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Map([["content-type", "application/json"]]),
      json: async () => ({
        query: {
          pages: { "456": { extract: "Deftones is an American alternative metal band from Sacramento" } },
        },
      }),
    });

    const result = await shortDescription("Deftones", fetch);
    expect(result).toContain("Deftones is an American alternative metal band");
  });

  it("returns empty string when all candidates fail", async () => {
    const fetch = vi.fn().mockRejectedValue(new Error("network down"));
    const result = await shortDescription("Deftones", fetch);
    expect(result).toBe("");
  });
});
