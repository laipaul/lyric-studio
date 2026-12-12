// The release date (9 Dec 2026): song.json "released", part of the song's identity; checked as a real date.
import { describe, expect, it } from "vitest";
import { checkRecipe } from "../src/node/recipe";

describe("song.json released", () => {
  it("keeps a date like 2025-07-25", () => {
    const { recipe, problems } = checkRecipe({ released: "2025-07-25" });
    expect(problems).toEqual([]);
    expect(recipe.released).toBe("2025-07-25");
  });
  it("names anything that is not a date", () => {
    expect(checkRecipe({ released: "25/07/2025" }).problems).toEqual(["released must be a date like 2025-07-25"]);
    expect(checkRecipe({ released: "2025-13-45" }).problems).toEqual(["released must be a date like 2025-07-25"]);
  });
  it("an empty date is no date", () => {
    const { recipe, problems } = checkRecipe({ released: "" });
    expect(problems).toEqual([]);
    expect(recipe.released).toBeUndefined();
  });
});

describe("song.json track", () => {
  it("keeps a track number and names anything else", () => {
    expect(checkRecipe({ track: 3 }).recipe.track).toBe(3);
    expect(checkRecipe({ track: "2" }).recipe.track).toBe(2);
    expect(checkRecipe({ track: 0 }).problems).toEqual([]);
    expect(checkRecipe({ track: 1.5 }).problems).toEqual(["track must be a track number from 1 to 99"]);
    expect(checkRecipe({ track: "A" }).problems).toEqual(["track must be a track number from 1 to 99"]);
  });
});
