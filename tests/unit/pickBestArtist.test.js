import { describe, it, expect } from "vitest";
import { pickBestArtist } from "../../lib/shared/pickBestArtist.js";

describe("pickBestArtist (BUG-02, BUG-03)", () => {
  it("returns null for an empty list instead of crashing", () => {
    expect(pickBestArtist([], "Deftones")).toBeNull();
    expect(pickBestArtist(undefined, "Deftones")).toBeNull();
    expect(pickBestArtist(null, "Deftones")).toBeNull();
  });

  it("picks an exact case-insensitive match when present", () => {
    const items = [
      { name: "deftones tribute", popularity: 10 },
      { name: "Deftones", popularity: 5 },
      { name: "Some Other Band", popularity: 90 },
    ];
    expect(pickBestArtist(items, "Deftones")).toEqual({ name: "Deftones", popularity: 5 });
  });

  it("is case-insensitive for exact matches", () => {
    const items = [{ name: "DEFTONES", popularity: 1 }, { name: "X", popularity: 90 }];
    expect(pickBestArtist(items, "deftones")).toEqual({ name: "DEFTONES", popularity: 1 });
  });

  it("handles missing `popularity` gracefully (Spotify removed it Feb 2026)", () => {
    const items = [
      { name: "Deftones" },
      { name: "Deftones Tribute", popularity: 90 },
    ];
    expect(pickBestArtist(items, "Deftones")).toEqual({ name: "Deftones" });
  });

  it("among exact matches, prefers higher popularity when both have it", () => {
    const items = [
      { name: "Deftones", popularity: 10 },
      { name: "Deftones", popularity: 90 },
    ];
    expect(pickBestArtist(items, "Deftones")).toEqual({
      name: "Deftones",
      popularity: 90,
    });
  });

  it("with no exact match, prefers the first item that has a popularity", () => {
    const items = [
      { name: "Deftones Tribute" },
      { name: "Something Else", popularity: 50 },
      { name: "Another", popularity: 80 },
    ];
    expect(pickBestArtist(items, "Deftones")).toEqual({
      name: "Something Else",
      popularity: 50,
    });
  });

  it("falls back to the first item when nothing has popularity", () => {
    const items = [
      { name: "First" },
      { name: "Second" },
    ];
    expect(pickBestArtist(items, "Deftones")).toEqual({ name: "First" });
  });
});
