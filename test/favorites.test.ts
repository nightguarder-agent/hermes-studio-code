import { describe, expect, it } from "vitest";

import { sameFavorites, sanitizeFavorites, toggleFavorite } from "../src/shared/favorites";

describe("sanitizeFavorites", () => {
  it("keeps strings, trims them, and drops blanks and duplicates", () => {
    expect(sanitizeFavorites([" a:b ", "", "a:b", 3, null, "c:d"])).toEqual(["a:b", "c:d"]);
  });

  it("returns an empty list for anything that is not an array", () => {
    expect(sanitizeFavorites(undefined)).toEqual([]);
    expect(sanitizeFavorites(null)).toEqual([]);
    expect(sanitizeFavorites("a:b")).toEqual([]);
    expect(sanitizeFavorites({ 0: "a:b", length: 1 })).toEqual([]);
  });

  it("bounds the stored list", () => {
    expect(sanitizeFavorites(new Array(500).fill("x:y"))).toHaveLength(1);
    expect(sanitizeFavorites(Array.from({ length: 500 }, (_, i) => `p:m${i}`))).toHaveLength(200);
    expect(sanitizeFavorites(["x".repeat(257)])).toEqual([]);
  });
});

describe("toggleFavorite", () => {
  it("adds an id that is not pinned yet", () => {
    expect(toggleFavorite([], "a:b")).toEqual(["a:b"]);
    expect(toggleFavorite(["a:b"], "c:d")).toEqual(["a:b", "c:d"]);
  });

  it("removes an id that is pinned", () => {
    expect(toggleFavorite(["a:b", "c:d"], "a:b")).toEqual(["c:d"]);
  });

  it("does not mutate the list it was given", () => {
    const ids = ["a:b"];
    toggleFavorite(ids, "c:d");
    expect(ids).toEqual(["a:b"]);
  });

  it("ignores a blank id", () => {
    expect(toggleFavorite(["a:b"], "   ")).toEqual(["a:b"]);
  });
});

describe("sameFavorites", () => {
  it("compares ids in order", () => {
    expect(sameFavorites(["a:b", "c:d"], ["a:b", "c:d"])).toBe(true);
    expect(sameFavorites(["a:b"], ["a:b", "c:d"])).toBe(false);
    expect(sameFavorites(["a:b", "c:d"], ["c:d", "a:b"])).toBe(false);
    expect(sameFavorites([], [])).toBe(true);
  });
});
