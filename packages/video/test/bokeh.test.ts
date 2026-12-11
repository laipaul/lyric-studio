// Floating bokeh lights over the YouTube cover layout: seeded, never behind the lyrics, calm.
import { describe, expect, it } from "vitest";

import { mulberry32 } from "../src/prng";
import { BOKEH_COUNT, bokehAt, bokehLights } from "../src/youtube";
import { COVER_LYRICS_LEFT } from "../src/youtube-layout";

const format = { width: 1920, height: 1080 };
const edge = Math.round(format.width * COVER_LYRICS_LEFT);

describe("bokeh lights", () => {
  it("same seed gives the same lights; another seed differs", () => {
    expect(bokehLights(mulberry32(42), format, edge)).toEqual(bokehLights(mulberry32(42), format, edge));
    expect(bokehLights(mulberry32(43), format, edge)).not.toEqual(bokehLights(mulberry32(42), format, edge));
    expect(bokehLights(mulberry32(42), format, edge)).toHaveLength(BOKEH_COUNT);
  });

  it("never reach the lyric column, at any moment", () => {
    for (let seed = 1; seed <= 20; seed++) {
      for (const l of bokehLights(mulberry32(seed), format, edge)) {
        for (let s = 0; s <= 240; s += 0.5) {
          const p = bokehAt(l, s, format.height, 1);
          expect(p.x + l.r).toBeLessThan(edge);
          expect(p.x - l.r).toBeGreaterThan(0);
        }
      }
    }
  });

  it("stay faint, rise slowly and fade in over the first seconds", () => {
    const [l] = bokehLights(mulberry32(7), format, edge);
    expect(bokehAt(l, 0, format.height).opacity).toBe(0);
    for (let s = 0; s <= 60; s += 0.25) expect(bokehAt(l, s, format.height, 1).opacity).toBeLessThanOrEqual(0.55);
    // Rises: 1 s later it is higher up (or has wrapped to the bottom).
    const a = bokehAt(l, 10, format.height).y;
    const b = bokehAt(l, 11, format.height).y;
    expect(b < a || b > format.height * 0.8).toBe(true);
    // Moves smoothly: never more than a few px between two frames at 30 fps (except the unseen wrap).
    for (let f = 0; f < 900; f++) {
      const p = bokehAt(l, f / 30, format.height);
      const q = bokehAt(l, (f + 1) / 30, format.height);
      if (Math.abs(q.y - p.y) < format.height / 2) expect(Math.hypot(q.x - p.x, q.y - p.y)).toBeLessThan(4);
    }
  });
});
