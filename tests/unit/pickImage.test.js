import { describe, it, expect } from "vitest";
import { pickImage } from "../../lib/shared/pickImage.js";

describe("pickImage", () => {
  it("returns null for missing/empty images (BUG-12)", () => {
    expect(pickImage(null, 300)).toBeNull();
    expect(pickImage(undefined, 300)).toBeNull();
    expect(pickImage([], 300)).toBeNull();
  });

  it("picks the image closest to the target size", () => {
    const images = [
      { url: "small.jpg", width: 64, height: 64 },
      { url: "medium.jpg", width: 300, height: 300 },
      { url: "large.jpg", width: 640, height: 640 },
    ];
    expect(pickImage(images, 300)).toEqual({ url: "medium.jpg", width: 300, height: 300 });
    expect(pickImage(images, 640)).toEqual({ url: "large.jpg", width: 640, height: 640 });
    expect(pickImage(images, 100)).toEqual({ url: "small.jpg", width: 64, height: 64 });
  });

  it("uses the larger dimension when width/height differ", () => {
    const images = [{ url: "wide.jpg", width: 1000, height: 100 }];
    expect(pickImage(images, 300)).toEqual({ url: "wide.jpg", width: 1000, height: 100 });
  });

  it("falls back gracefully when images lack dimensions", () => {
    const images = [{ url: "only.jpg" }];
    expect(pickImage(images, 300)).toBeNull();
  });
});
