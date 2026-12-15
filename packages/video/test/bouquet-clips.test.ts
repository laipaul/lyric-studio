// Bouquet clips (15 Dec 2026): the option's lines found in the timed lyrics, a start on a bar where nobody sings yet,
// an end a phrase later with two bars to fade, never over 30 s; the clip's name comes from its lines.
import { describe, expect, it } from "vitest";

import { clipHash, findLines, planCut, sungLines } from "../src/node/bouquet-clips";

const song = [
  { text: "Through the silence, through the dawn.", startMs: 10_000, sungEndMs: 13_000 },
  { text: "*You don’t have to fight alone,", startMs: 20_000, sungEndMs: 22_500 },
  { text: "This heart of mine is still your home.", startMs: 23_000, sungEndMs: 26_000 },
  { text: "Every tear, every scar you bear,", startMs: 26_400, sungEndMs: 29_000 },
];
const bars = Array.from({ length: 30 }, (_, i) => i * 2000); // a bar every 2 s
const beats = Array.from({ length: 120 }, (_, i) => i * 500);

describe("bouquet clips", () => {
  it("sung words: {name} and its comma removed", () => {
    expect(sungLines("{name}, you don’t have to fight alone,\nThis heart of mine is still your home, {name}")).toEqual(["you don’t have to fight alone,", "This heart of mine is still your home"]);
    expect(clipHash("a")).toBe(clipHash("a"));
    expect(clipHash("a")).not.toBe(clipHash("b"));
  });

  it("finds the lines in order (case, punctuation and the hook star ignored)", () => {
    expect(findLines(song, ["you don't have to fight alone", "This heart of mine is still your home"])).toEqual({ first: 1, last: 2 });
    expect(findLines(song, ["This heart of mine is still your home", "you don't have to fight alone"])).toBeNull();
  });

  it("a lead-in of 2.5 to 6 s: the latest quiet bar start or line start; ends two bars after the line", () => {
    const cut = planCut(song, { first: 1, last: 2 }, bars, beats, 60_000);
    expect(cut.fromMs).toBe(16_000); // bars 14 and 16 are quiet (the line before ends at 13.0 s); 16 is the latest before 17.5
    expect(cut.t0).toBe(20_000);
    expect(cut.fadeFromMs).toBe(26_000);
    expect(cut.toMs).toBe(30_000);
  });

  it("singing right up to the line: a line start inside the window, else the start of the line before", () => {
    const busy = [{ text: "x", startMs: 15_000, sungEndMs: 19_900 }, ...song.slice(1)];
    expect(planCut(busy, { first: 1, last: 2 }, bars, beats, 60_000).fromMs).toBe(15_000); // the line start (a bar is not free)
    const long = [{ text: "x", startMs: 11_000, sungEndMs: 19_900 }, ...song.slice(1)];
    expect(planCut(long, { first: 1, last: 2 }, bars.map((b) => b + 300), beats, 60_000).fromMs).toBe(11_000);
    // a line held across an instrumental break in the alignment: its long word gap is music
    const held = [{ text: "x", startMs: 9_000, sungEndMs: 19_900, words: [{ text: "a", startMs: 9_000 }, { text: "b", startMs: 10_000 }, { text: "c", startMs: 19_500 }] }, ...song.slice(1)];
    expect(planCut(held, { first: 1, last: 2 }, bars, beats, 60_000).fromMs).toBe(16_000);
    const all = planCut(song, { first: 0, last: 3 }, [0, 40_000], [], 90_000);
    expect(all.toMs - all.fromMs).toBeLessThanOrEqual(30_000);
  });

  it("lines from two places: cut as one span when it is 25 s of singing or less", () => {
    expect(findLines(song, ["Through the silence, through the dawn.", "This heart of mine is still your home."])).toEqual({ first: 0, last: 2, gaps: true });
    const far = [...song, { text: "late", startMs: 50_000, sungEndMs: 52_000 }];
    expect(findLines(far, ["Through the silence, through the dawn.", "late"])).toBeNull();
  });
});
