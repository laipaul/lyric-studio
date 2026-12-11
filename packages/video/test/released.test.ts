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
