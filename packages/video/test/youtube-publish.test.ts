import { describe, expect, it } from "vitest";

import { nameSections } from "../src/sections";
import { chaptersText, matchSongVideos, withChapters, youtubeChapters, youtubeId } from "../src/youtube-publish";

const sections = nameSections(
  [
    { line: 1, kind: "verse" },
    { line: 5, kind: "chorus" },
    { line: 9, kind: "verse" },
    { line: 13, kind: "chorus" },
    { line: 17, kind: "bridge" },
  ],
  20,
);
const lines = Array.from({ length: 20 }, (_, i) => ({ number: i + 1, stamp_ms: 14_200 + i * 9_000 }));

describe("youtubeChapters", () => {
  it("starts at 0:00 with an Intro when the singing starts late, one chapter per section", () => {
    const text = chaptersText(youtubeChapters(sections, lines, 200_000));
    expect(text).toBe(["0:00 Intro", "0:14 Verse 1", "0:50 Chorus", "1:26 Verse 2", "2:02 Chorus", "2:38 Bridge"].join("\n"));
  });
  it("puts the first section at 0:00 when the singing starts early", () => {
    const early = lines.map((l) => ({ ...l, stamp_ms: l.stamp_ms - 12_000 }));
    expect(youtubeChapters(sections, early, 200_000)[0]).toEqual({ atMs: 0, name: "Verse 1" });
  });
  it("drops chapters shorter than 10 s, and gives none when fewer than 3 remain", () => {
    const short = nameSections([{ line: 1, kind: "verse" }, { line: 2, kind: "chorus" }, { line: 3, kind: "verse" }], 3);
    const quick = [{ number: 1, stamp_ms: 1000 }, { number: 2, stamp_ms: 5000 }, { number: 3, stamp_ms: 30_000 }];
    expect(youtubeChapters(short, quick, 60_000)).toEqual([]);
  });
  it("drops a last chapter shorter than 10 s", () => {
    const ch = youtubeChapters(sections, lines, 162_000);
    expect(ch.at(-1)?.name).toBe("Chorus");
  });
});

describe("withChapters", () => {
  it("fills {{chapters}}", () => {
    expect(withChapters("A\n{{chapters}}\nB", "0:00 Intro")).toBe("A\n0:00 Intro\nB");
  });
  it("removes an empty {{chapters}} line", () => {
    expect(withChapters("A\n\n{{chapters}}\n\nB", "")).toBe("A\n\nB");
  });
  it("goes before the hashtag line, else at the end", () => {
    expect(withChapters("Lyrics\n\n#lifelyrics #lyrics", "0:00 Intro")).toBe("Lyrics\n\nChapters\n0:00 Intro\n\n#lifelyrics #lyrics");
    expect(withChapters("Lyrics", "0:00 Intro")).toBe("Lyrics\n\nChapters\n0:00 Intro");
  });
});

describe("matchSongVideos", () => {
  const v = (id: string, title: string, publishedAt: string) => ({ id, title, publishedAt });
  it("finds the song's lyric video, lyric titles first, then newest", () => {
    const list = [v("a", "Wedding Days", "2026-12-10"), v("b", "Wedding Day (Official Reel)", "2026-12-12"), v("c", "Wedding Day (Lyrics) - Life Lyrics", "2026-12-11"), v("d", "Other Song", "2026-12-13")];
    expect(matchSongVideos("Wedding Day", list).map((x) => x.id)).toEqual(["c", "b"]);
  });
  it("ignores accents and case", () => {
    expect(matchSongVideos("Chloë's Song", [v("x", "chloe s song lyrics", "2026-01-01")]).map((x) => x.id)).toEqual(["x"]);
  });
});

describe("youtubeId", () => {
  it("reads the id from the usual links", () => {
    expect(youtubeId("https://www.youtube.com/watch?v=abc123")).toBe("abc123");
    expect(youtubeId("https://youtu.be/abc123?si=x")).toBe("abc123");
    expect(youtubeId("https://www.youtube.com/shorts/abc123")).toBe("abc123");
    expect(youtubeId("https://example.com/watch?v=abc")).toBeNull();
  });
});
