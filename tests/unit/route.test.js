import { describe, it, expect, vi, beforeEach } from "vitest";

// Create mock before vi.mock so it can be referenced in tests.
const mockFindSimilarArtists = vi.hoisted(() => vi.fn());

// Mock the orchestrator so route tests stay isolated from provider fakes.
vi.mock("../../lib/server/similar.js", () => ({
  findSimilarArtists: mockFindSimilarArtists,
}));

import { GET } from "../../app/api/similar/route.js";
import { findSimilarArtists } from "../../lib/server/similar.js";

function mockRequest(url) {
  return new Request(url);
}

describe("GET /api/similar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 200 with contract data and cache headers", async () => {
    const mockData = {
      query: "Deftones",
      matched: { mbid: "mbid-1", name: "Deftones" },
      artist: {
        name: "Deftones",
        image: "https://i.scdn.co/img.jpg",
        description: "American alternative metal band",
        spotifyUrl: "https://spotify.com/artist/deftones",
      },
      similar: [],
      partial: false,
      warnings: [],
    };
    mockFindSimilarArtists.mockResolvedValue(mockData);

    const res = await GET(mockRequest("http://localhost/api/similar?name=Deftones"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe(
      "public, s-maxage=86400, stale-while-revalidate=604800"
    );
    const body = await res.json();
    expect(body).toEqual(mockData);
    expect(mockFindSimilarArtists).toHaveBeenCalledWith("Deftones");
  });

  it("trims the name before searching", async () => {
    mockFindSimilarArtists.mockResolvedValue({
      query: "Deftones",
      matched: { mbid: "1", name: "Deftones" },
      artist: { name: "Deftones", image: null, description: "", spotifyUrl: null },
      similar: [],
      partial: false,
      warnings: [],
    });

    await GET(mockRequest("http://localhost/api/similar?name=  Deftones  "));
    expect(mockFindSimilarArtists).toHaveBeenCalledWith("Deftones");
  });

  it("returns 400 for empty name", async () => {
    const res = await GET(mockRequest("http://localhost/api/similar?name="));
    expect(res.status).toBe(400);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = await res.json();
    expect(body.error.code).toBe("INVALID_NAME");
  });

  it("returns 400 for whitespace-only name", async () => {
    const res = await GET(mockRequest("http://localhost/api/similar?name=   "));
    expect(res.status).toBe(400);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = await res.json();
    expect(body.error.code).toBe("INVALID_NAME");
  });

  it("returns 400 for name longer than 100 chars", async () => {
    const res = await GET(
      mockRequest("http://localhost/api/similar?name=" + "a".repeat(101))
    );
    expect(res.status).toBe(400);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("returns 404 for ARTIST_NOT_FOUND", async () => {
    const err = new Error("ARTIST_NOT_FOUND");
    err.code = "ARTIST_NOT_FOUND";
    err.warnings = [];
    mockFindSimilarArtists.mockRejectedValue(err);

    const res = await GET(mockRequest("http://localhost/api/similar?name=UnknownArtist"));
    expect(res.status).toBe(404);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = await res.json();
    expect(body.error.code).toBe("ARTIST_NOT_FOUND");
  });

  it("returns 404 for NO_SIMILAR_DATA", async () => {
    const err = new Error("NO_SIMILAR_DATA");
    err.code = "NO_SIMILAR_DATA";
    err.warnings = [];
    mockFindSimilarArtists.mockRejectedValue(err);

    const res = await GET(mockRequest("http://localhost/api/similar?name=Deftones"));
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error.code).toBe("NO_SIMILAR_DATA");
  });

  it("returns 502 for unexpected errors", async () => {
    findSimilarArtists.mockRejectedValue(new Error("boom"));

    const res = await GET(mockRequest("http://localhost/api/similar?name=Deftones"));
    expect(res.status).toBe(502);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = await res.json();
    expect(body.error.code).toBe("UPSTREAM_ERROR");
  });
});
