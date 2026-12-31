// Library cards (Step H): one colour system per platform chip, one summary and one action per song,
// the filters and the sorting.
import { describe, expect, it } from "vitest";

import { chipCount, chipState, songStatus, songSummary, sortSongs, type ChipInput } from "../src/library-status";

const chip = (status: ChipInput["status"], videos = 0, approved = 0, approvedLatest = approved): ChipInput => ({ status, videos, approved, approvedLatest });

describe("chip state", () => {
  it("grey not made, amber to review, green approved, red failed / stopped", () => {
    expect(chipState(chip("none"))).toBe("none");
    expect(chipState(chip("PASS", 3))).toBe("review");
    expect(chipState(chip("WARN", 1))).toBe("review"); // a QA warning is still "to review", not an error
    expect(chipState(chip("PASS", 3, 1))).toBe("ready");
    expect(chipState(chip("FAILED", 0))).toBe("error");
    expect(chipState(chip("interrupted", 1))).toBe("stopped");
    expect(chipState(chip("Rendering", 1, 1))).toBe("rendering");
  });

  it("never a green 0: every video discarded is grey, an approved video elsewhere stays green", () => {
    expect(chipState(chip("PASS", 0))).toBe("none");
    expect(chipCount(chip("PASS", 0))).toBe("—");
    expect(chipState(chip("PASS", 0, 2))).toBe("ready"); // approved in an older run
    expect(chipCount(chip("PASS", 0, 2))).toBe("2");
    expect(chipState(chip("FAILED", 0, 1))).toBe("ready"); // something approved to post wins over a failed newer run
  });

  it("a new render starts unreviewed: approval counts in the latest run, older ones only when it kept nothing", () => {
    expect(chipState(chip("PASS", 1, 1, 0))).toBe("review"); // new unapproved run after an older approved one
    expect(chipState(chip("PASS", 2, 2, 1))).toBe("ready"); // approved in the latest run
    expect(chipState(chip("PASS", 0, 1, 0))).toBe("ready"); // latest run all discarded: older approval stands
    expect(chipState(chip("FAILED", 1, 1, 0))).toBe("error");
    expect(chipState(chip("Rendering", 1, 1, 0))).toBe("rendering");
    expect(chipCount(chip("PASS", 1, 1, 0))).toBe("1"); // review shows the kept videos
  });

  it("the number: approved when ready, made when to review, ! for an error", () => {
    expect(chipCount(chip("PASS", 3, 1))).toBe("1");
    expect(chipCount(chip("PASS", 3))).toBe("3");
    expect(chipCount(chip("FAILED"))).toBe("!");
    expect(chipCount(chip("Rendering", 1))).toBe("…");
  });
});

describe("song summary", () => {
  it("counts per state and picks one action", () => {
    const s = songSummary(["ready", "ready", "review", "error", "none"]);
    expect(s.text).toBe("2/5 ready · 1 to review · 1 error");
    expect(s.action).toBe("fix");
    expect(s.filters).toEqual(["review", "errors"]);
  });

  it("no videos -> Generate; stopped -> Resume; to review -> Review; all ready -> no button, Ready", () => {
    expect(songSummary(["none", "none", "none"])).toMatchObject({ text: "No videos yet", action: "generate", filters: ["none"] });
    expect(songSummary(["review", "stopped", "none"]).action).toBe("resume");
    expect(songSummary(["review", "none"])).toMatchObject({ action: "review", filters: ["review"] });
    expect(songSummary(["ready", "ready", "none"])).toMatchObject({ text: "2/3 ready", action: null, filters: ["ready"] });
    expect(songSummary(["ready", "rendering"])).toMatchObject({ text: "1/2 ready · 1 rendering", action: null, filters: [] });
  });
});

describe("sorting", () => {
  const songs = [
    { title: "these empty roads", createdAt: "2026-10-01T00:00:00Z", lastRun: "2026-10-29T10:00:00Z" },
    { title: "A Heart For Two", createdAt: "2026-10-20T00:00:00Z", lastRun: null },
    { title: "Love Is A Good Thing", createdAt: "2026-09-01T00:00:00Z", lastRun: "2026-10-28T10:00:00Z" },
  ];
  it("last made (else added), title (ignoring case), date added", () => {
    expect(sortSongs(songs, "last").map((s) => s.title)).toEqual(["these empty roads", "Love Is A Good Thing", "A Heart For Two"]);
    expect(sortSongs(songs, "title").map((s) => s.title)).toEqual(["A Heart For Two", "Love Is A Good Thing", "these empty roads"]);
    expect(sortSongs(songs, "added").map((s) => s.title)).toEqual(["A Heart For Two", "these empty roads", "Love Is A Good Thing"]);
  });
  it("release date: newest first, songs without a date first (same day added: by title)", () => {
    const dated = [
      { title: "Zed", createdAt: "2026-10-01T00:00:00Z", lastRun: null, released: null },
      { title: "Old", createdAt: "2026-10-01T00:00:00Z", lastRun: null, released: "2024-12-30" },
      { title: "Alpha", createdAt: "2026-10-01T00:00:00Z", lastRun: null, released: null },
      { title: "New", createdAt: "2026-10-01T00:00:00Z", lastRun: null, released: "2026-06-19" },
    ];
    expect(sortSongs(dated, "released").map((s) => s.title)).toEqual(["Alpha", "Zed", "New", "Old"]);
    const ep = [
      { title: "Bee", createdAt: "x", lastRun: null, released: "2026-06-19", track: 2 },
      { title: "Ant", createdAt: "x", lastRun: null, released: "2026-06-19", track: null },
      { title: "Cat", createdAt: "x", lastRun: null, released: "2026-06-19", track: 1 },
    ];
    expect(sortSongs(ep, "released").map((s) => s.title)).toEqual(["Cat", "Bee", "Ant"]);
  });
  it("release date: songs of one EP stay together in track order, placed by the newest song", () => {
    const mk = (title: string, released: string | null, track: number | null, ep: string | null) => ({ title, createdAt: "x", lastRun: null, released, track, ep });
    const songs = [
      mk("Only A Moment", "2026-01-23", 6, "Almost Memories"),
      mk("Almost Memories", "2026-01-02", 1, "Almost Memories"),
      mk("Single Mid", "2026-01-20", null, null),
      mk("I'm the Girl Next Door", "2026-01-16", 3, " Almost Memories "),
      mk("It was Never My Day", "2026-01-09", 2, "Almost Memories"),
      mk("Back Then", "2026-01-23", 4, "Almost Memories"),
      mk("I'm not the One", "2026-01-23", 5, "Almost Memories"),
      mk("Single New", "2026-02-01", null, null),
      mk("Single Old", "2025-12-01", null, null),
    ];
    expect(sortSongs(songs, "released").map((s) => s.title)).toEqual([
      "Single New", "Almost Memories", "It was Never My Day", "I'm the Girl Next Door", "Back Then", "I'm not the One", "Only A Moment", "Single Mid", "Single Old",
    ]);
    // no EP: own date, newest first; no date first
    const plain = [mk("B", "2026-01-02", 2, null), mk("A", "2026-01-09", 1, null), mk("Z", null, null, null)];
    expect(sortSongs(plain, "released").map((s) => s.title)).toEqual(["Z", "A", "B"]);
    // EP without any date: still grouped in track order, before dated songs
    const undated = [mk("T2", null, 2, "X"), mk("Solo", null, null, null), mk("T1", null, 1, "X"), mk("Dated", "2026-01-01", null, null)];
    expect(sortSongs(undated, "released").map((s) => s.title)).toEqual(["Solo", "T1", "T2", "Dated"]);
  });
  const added = (title: string, createdAt: string, released: string | null, track: number | null = null, ep: string | null = null) => ({ title, createdAt, lastRun: null, released, track, ep });
  it("release date: a newly added song without a date comes before dated ones and older undated ones", () => {
    const songs = [
      added("Released", "2026-12-20T00:00:00Z", "2026-12-01"),
      added("Older Draft", "2026-11-01T00:00:00Z", null),
      added("Letter To Myself", "2026-12-25T00:00:00Z", "  "),
      added("EP Two", "2026-10-01T00:00:00Z", null, 2, "X"),
      added("EP One", "2026-12-10T00:00:00Z", null, 1, "X"),
    ];
    expect(sortSongs(songs, "released").map((s) => s.title)).toEqual(["Letter To Myself", "EP One", "EP Two", "Older Draft", "Released"]);
  });
  it("release date: a song without a date stays in its dated EP's block", () => {
    const songs = [
      added("Draft Track", "2026-12-25T00:00:00Z", null, 2, "X"),
      added("Single New", "2026-01-01T00:00:00Z", "2026-03-01"),
      added("Out Track", "2026-01-01T00:00:00Z", "2026-02-01", 1, "X"),
      added("Single Old", "2026-01-01T00:00:00Z", "2026-01-01"),
    ];
    expect(sortSongs(songs, "released").map((s) => s.title)).toEqual(["Single New", "Out Track", "Draft Track", "Single Old"]);
  });
});

describe("songStatus", () => {
  const of = (...s: Parameters<typeof songSummary>[0]) => songStatus(songSummary(s));
  it("names what needs the user first", () => {
    expect(of("none", "none")).toBe("none");
    expect(of("ready", "none")).toBe("ready");
    expect(of("ready", "review")).toBe("review");
    expect(of("review", "stopped")).toBe("errors");
    expect(of("error", "rendering")).toBe("rendering");
  });
});
