import { describe, it, expect } from "vitest";
import { escapeLucene } from "../../lib/shared/escapeLucene.js";

describe("escapeLucene (BUG-07)", () => {
  it("leaves normal artist names untouched", () => {
    expect(escapeLucene("Deftones")).toBe("Deftones");
    expect(escapeLucene("Kendrick Lamar")).toBe("Kendrick Lamar");
  });

  it("escapes Lucene reserved characters", () => {
    expect(escapeLucene("AC/DC")).toBe("AC\\/DC");
    expect(escapeLucene("P!nk")).toBe("P\\!nk");
    expect(escapeLucene('Sunn O)))')).toBe("Sunn O\\)\\)\\)");
    expect(escapeLucene("Florence + the Machine")).toBe(
      "Florence \\+ the Machine"
    );
    expect(escapeLucene("Tool (band)")).toBe("Tool \\(band\\)");
    expect(escapeLucene(`The "Who"`)).toBe(`The \\"Who\\"`);
  });

  it("returns empty string for empty input", () => {
    expect(escapeLucene("")).toBe("");
  });
});
