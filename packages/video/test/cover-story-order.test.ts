// A clip a singing take also uses as a cut-away cover (song.json hide) still plays at its own place in the story order
// (Paul, 28 Nov 2026: "the Shape doesn't start with shot 1"): the cover neither reserves the clip nor counts as its turn.
import { describe, expect, it } from "vitest";

import { assignClips, getCutPoints } from "../src";
import { grid } from "./helpers";

const beats = grid(120, 240, 500);
const plan = getCutPoints(beats, { start_ms: 500, end_ms: 40_500 }, { cutRate: "1x" });
const names = ["BeginningClip.mp4", "Mirror.mp4", "Dress.mp4", "Road.mp4", "Rings.mp4", "Cake.mp4"];
const clips = names.map((name, i) => ({ id: name, name, duration_ms: 10_000, rank: i }));

describe("a cut-away cover keeps its clip's place in the story order", () => {
  const coverShot = plan.cuts.length - 2;
  const pins = new Map([[coverShot, "BeginningClip.mp4"]]);
  const common = { order: "story" as const, pins, anchored: new Set([coverShot]) };

  it("the cover is pinned at its shot and the story still starts with card 1", () => {
    const shots = assignClips(plan, clips, 1, { ...common, covers: new Set([coverShot]) });
    expect(shots[0].clip_id).toBe("BeginningClip.mp4");
    expect(shots[1].clip_id).toBe("Mirror.mp4");
    expect(shots[coverShot].clip_id).toBe("BeginningClip.mp4");
  });

  it("a story anchor (not a cover) still reserves its clip, as before", () => {
    const shots = assignClips(plan, clips, 1, common);
    expect(shots[0].clip_id).not.toBe("BeginningClip.mp4");
  });
});
