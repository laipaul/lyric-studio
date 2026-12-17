import { describe, expect, it } from "vitest";

import { cleanPins, inSeason, overlaps, pinsJson, pinsOn, START_PINS } from "../src/site-pins";

describe("pinned on the website", () => {
  it("a season runs over New Year", () => {
    expect(inSeason("12-26", "01-06", "12-31")).toBe(true);
    expect(inSeason("12-26", "01-06", "01-06")).toBe(true);
    expect(inSeason("12-26", "01-06", "01-07")).toBe(false);
    expect(inSeason("02-01", "02-14", "02-14")).toBe(true);
    expect(inSeason("02-01", "02-14", "03-01")).toBe(false);
  });

  it("the season's pins come first, then the all-year ones, each once, at most 3", () => {
    const p = { always: ["release:perfect-day", "song:a"], seasons: [{ key: "v", name: "Valentine's Day", from: "02-01", to: "02-14", pins: ["song:b", "release:perfect-day"] }] };
    expect(pinsOn(p, "02-10")).toEqual({ refs: ["song:b", "release:perfect-day", "song:a"], seasons: ["Valentine's Day"] });
    expect(pinsOn(p, "06-10")).toEqual({ refs: ["release:perfect-day", "song:a"], seasons: [] });
    expect(pinsOn(START_PINS, "12-17").seasons).toEqual(["Christmas"]);
    expect(pinsOn(START_PINS, "12-27").seasons).toEqual(["New Year"]);
  });

  it("keeps only real pins and real days", () => {
    const p = cleanPins({ always: ["release:x", "release:x", "bad", "song:a", "song:b", "song:c"], seasons: [{ name: " Valentine's Day ", from: "02-01", to: "02-14", pins: [] }, { name: "Valentine’s day", from: "02-01", to: "02-02" }] });
    expect(p.always).toEqual(["release:x", "song:a", "song:b"]);
    expect(p.seasons.map((s) => s.key)).toEqual(["valentines-day", "valentines-day-2"]);
    expect(() => cleanPins({ seasons: [{ name: "X", from: "02-30", to: "03-01" }] })).toThrow(/X/);
    expect(() => cleanPins({ seasons: [{ name: "", from: "02-01", to: "03-01" }] })).toThrow(/name/);
    expect(pinsJson(p).endsWith("\n")).toBe(true);
  });

  it("names overlapping seasons", () => {
    expect(overlaps(START_PINS)).toEqual([]);
    expect(overlaps({ always: [], seasons: [{ key: "a", name: "A", from: "12-20", to: "01-02", pins: [] }, { key: "b", name: "B", from: "01-01", to: "01-05", pins: [] }] })).toEqual([["A", "B"]]);
  });
});
