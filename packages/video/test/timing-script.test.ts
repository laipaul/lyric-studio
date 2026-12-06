// The timing script (6 Dec 2026): the song's own timing told to the video model, in seconds from the request's first
// frame, never longer than TIMING_MAX.
import { expect, test } from "vitest";

import { withMoveTiming } from "../src/node/animate";
import { withSingTiming } from "../src/node/singer";
import { holdLineEnds, moveTimingText, singTimingText, TIMING_MAX, timingCuesFor } from "../src/timing-script";

const lines = [
  { startMs: 10_000, endMs: 12_500, text: "I held your hand" },
  { startMs: 13_000, endMs: 15_000, text: "and the world went still" },
  { startMs: 30_000, endMs: 32_000, text: "far away" },
  { startMs: null, endMs: null, text: "untimed" },
];
const downbeats = [8_000, 10_000, 12_000, 14_000, 16_000, 30_000];
const events = [{ type: "drop", at_ms: 14_200 }, { type: "unknown", at_ms: 11_000 }, { type: "build", at_ms: 9_000, to_ms: 9_900 }];

test("the cues keep only what falls in the take's song range", () => {
  const c = timingCuesFor({ fromMs: 9_500, toMs: 15_500 }, lines, downbeats, events);
  expect(c.lines.map((l) => l.text)).toEqual(["I held your hand", "and the world went still"]);
  expect(c.downbeats).toEqual([10_000, 12_000, 14_000]);
  expect(c.events).toEqual([{ type: "drop", at_ms: 14_200 }]); // unknown kinds and moments outside are left out
});

test("a singing request: waits, sung lines, the breath, bar lines and the lift, from its own first frame", () => {
  const c = timingCuesFor({ fromMs: 9_000, toMs: 15_500 }, lines, downbeats, events);
  const t = singTimingText(c, 9_000, 15_500);
  expect(t).toBe('Timing, in seconds from the first frame: 0.0–1.0 waits, mouth closed; 1.0–3.5 sings "I held your hand"; 3.5–4.0 a breath, mouth closed; 4.0–6.0 sings "and the world went still"; bar lines at 1.0, 3.0, 5.0; the music builds from 0.0 to 0.9; the music lifts at 5.2');
  // A part of a take sent on its own: times from that part's first frame.
  expect(singTimingText(c, 13_000, 15_500)).toMatch(/^Timing, in seconds from the first frame: 0\.0–2\.0 sings "and the world went still"; bar lines at 1\.0; the music lifts at 1\.2$/);
  expect(singTimingText(timingCuesFor({ fromMs: 20_000, toMs: 25_000 }, lines, downbeats, []), 20_000, 25_000)).toBe("");
});

test("never longer than the limit: beats, moments and words give way first", () => {
  const many = Array.from({ length: 12 }, (_, i) => ({ startMs: i * 1_000, endMs: i * 1_000 + 800, text: "a very long sung line that goes on and on and on forever" }));
  const c = timingCuesFor({ fromMs: 0, toMs: 12_000 }, many, Array.from({ length: 12 }, (_, i) => i * 1_000), []);
  const t = singTimingText(c, 0, 12_000);
  expect(t.length).toBeLessThanOrEqual(TIMING_MAX);
  expect(t).toMatch(/^Timing, in seconds from the first frame: 0\.0–0\.8 sings/);
});

test("an Animate request: strong beats and moments only, never words", () => {
  const c = timingCuesFor({ fromMs: 12_000, toMs: 17_000 }, lines, downbeats, events);
  expect(moveTimingText(c, 12_000, 17_000)).toBe("Timing, in seconds from the first frame: strong beats at 0.0, 2.0, 4.0: let the main movements land on them; the music lifts at 2.2");
  expect(moveTimingText(timingCuesFor({ fromMs: 20_000, toMs: 25_000 }, lines, downbeats, events), 20_000, 25_000)).toBe("");
});

test("the prompts: the script is added after the cue; nothing changes without one", () => {
  const c = timingCuesFor({ fromMs: 9_000, toMs: 15_500 }, lines, downbeats, events);
  expect(withSingTiming("She sings softly", undefined, 9_000, 15_500)).toBe("She sings softly");
  expect(withSingTiming("She sings softly", c, 9_000, 15_500)).toMatch(/^She sings softly\. Timing, in seconds from the first frame: .*lifts at 5\.2\.$/);
  expect(withSingTiming(undefined, c, 9_000, 15_500)).toMatch(/^Timing, in seconds/);
  expect(withMoveTiming("Slow push in", undefined, 5)).toBe("Slow push in");
  expect(withMoveTiming("Slow push in", { ...c, atMs: 10_000 }, 5)).toMatch(/^Slow push in\. Timing, in seconds from the first frame: strong beats at 0\.0, 2\.0, 4\.0/);
});

test("a held last note: the line runs to the rest, capped at the next line; the text says the hold and no breath", () => {
  const cues = { lines: [{ fromMs: 1_000, toMs: 3_000, text: "and I love you too." }, { fromMs: 9_000, toMs: 10_000, text: "next" }, { fromMs: 12_000, toMs: 13_000, text: "last one" }], downbeats: [], events: [] };
  const h = holdLineEnds(cues, [{ fromMs: 5_200, toMs: 6_500 }, { fromMs: 11_000, toMs: 11_500 }], 20_000);
  expect(h.lines[0]).toMatchObject({ fromMs: 1_000, toMs: 5_200, holdFromMs: 3_000 });
  expect(h.lines[1]).toMatchObject({ toMs: 11_000, holdFromMs: 10_000 }); // rest at 11 s, next line starts 12 s
  expect(h.lines[2]).toMatchObject({ toMs: 20_000, holdFromMs: 13_000 }); // no rest after it: the voice runs to the end of the range
  const capped = holdLineEnds(cues, [{ fromMs: 8_000, toMs: 8_500 }], 20_000);
  expect(capped.lines[0].toMs).toBe(8_000);
  const t = singTimingText(h, 0, 8_000);
  expect(t).toContain('1.0–5.2 sings "and I love you too."');
  expect(t).toContain('holding the last word "too" from 3.0, mouth open on its vowel, until 5.2, then closes');
  expect(t).not.toContain("breath");
});

test("a line not held is unchanged; the limit still holds with holds", () => {
  const cues = { lines: [{ fromMs: 1_000, toMs: 3_000, text: "short" }, { fromMs: 3_100, toMs: 4_000, text: "x" }], downbeats: [], events: [] };
  const h = holdLineEnds(cues, [{ fromMs: 3_100, toMs: 3_500 }], 4_000);
  expect(h.lines[0]).toEqual(cues.lines[0]);
  expect(h.lines[1]).toEqual(cues.lines[1]);
  const many = Array.from({ length: 12 }, (_, i) => ({ fromMs: i * 2_000, toMs: i * 2_000 + 800, text: "a very long sung line that goes on and on too" }));
  const held = holdLineEnds({ lines: many, downbeats: [], events: [] }, [], 24_000);
  expect(singTimingText(held, 0, 24_000).length).toBeLessThanOrEqual(TIMING_MAX);
});
