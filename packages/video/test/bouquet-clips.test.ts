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

  it("starts on the bar nearest 3.5 s before, after the previous line; ends two bars after the bar that follows the line", () => {
    const cut = planCut(song, { first: 1, last: 2 }, bars, beats, 60_000);
    expect(cut.fromMs).toBe(16_000); // 16.5 s wanted: bars 16 and 18 are both fine, 16 is nearest
    expect(cut.fadeFromMs).toBe(26_000); // the line is sung until 26.0 s
    expect(cut.toMs).toBe(30_000);
  });

  it("no bar free of singing: right after the previous line; never longer than 30 s", () => {
    const tight = [{ text: "a b", startMs: 9_000, sungEndMs: 19_700 }, ...song.slice(1)];
    expect(planCut(tight, { first: 1, last: 2 }, bars, beats, 60_000).fromMs).toBe(19_700);
    const long = planCut(song, { first: 0, last: 3 }, [0, 40_000], [], 90_000);
    expect(long.toMs - long.fromMs).toBeLessThanOrEqual(30_000);
  });
});
