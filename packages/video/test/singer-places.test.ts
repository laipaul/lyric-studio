import { describe, expect, it } from "vitest";

import { singerPlaces, type PlacePlan } from "../src/singer-places";

// Wedding Day's Reel, cut short: story clips a…e in story order, singers S1 (line 15) and S2 (line 32) in the plan,
// S3 (line 52) after everything the plan covers.
const story = ["a.mp4", "b.mp4", "c.mp4", "d.mp4", "e.mp4"];
const shot = (clip: string, startMs: number, carries: string | null = null) => ({ clip, startMs, carries });
const reel: PlacePlan = {
  generatedAt: "2026-11-28T10:00:00Z",
  lastLine: 36,
  shots: [shot("b.mp4", 0), shot("c.mp4", 4000), shot("s1.mp4", 8000, "line-15"), shot("e.mp4", 14000, "line-28"), shot("d.mp4", 18000), shot("s2.mp4", 22000, "line-32"), shot("a.mp4", 30000)],
};
const singers = [
  { label: "S1", clip: "s1.mp4", line: 15 },
  { label: "S2", clip: "S2.MP4", line: 32 },
  { label: "S3", clip: "s3.mp4", line: 52 },
];

describe("singerPlaces", () => {
  it("puts a singer after the furthest story card played before it, and an ending past the plans at the end", () => {
    const p = singerPlaces(singers, story, [reel]);
    expect(p.get("S1")).toBe("c.mp4");
    // e (anchored to line 28) played before S2 and sits furthest along the story order
    expect(p.get("S2")).toBe("e.mp4");
    expect(p.get("S3")).toBe("e.mp4");
  });

  it("without a plan: after the story clip pinned to the latest line before it, else at the start", () => {
    const p = singerPlaces(singers, story, [], [{ line: 19, clip: "c.mp4" }]);
    expect(p.get("S1")).toBeNull();
    expect(p.get("S2")).toBe("c.mp4");
    expect(p.get("S3")).toBe("c.mp4");
  });

  it("uses the newest plan and never puts a singer before an earlier one", () => {
    const old: PlacePlan = { generatedAt: "2026-11-01T00:00:00Z", lastLine: 60, shots: [shot("s1.mp4", 0, "line-15"), shot("s2.mp4", 1000, "line-32"), shot("e.mp4", 2000)] };
    const p = singerPlaces(singers, story, [old, reel]);
    expect(p.get("S1")).toBe("c.mp4");
    const q = singerPlaces(singers, story, [old]);
    expect(q.get("S1")).toBeNull();
    expect(q.get("S2")).toBeNull();
    // not in the old plan, but its line is covered: no anchor, so it stays with the singer before
    expect(q.get("S3")).toBeNull();
  });
});
