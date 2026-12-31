import { describe, expect, it } from "vitest";

import { chooseOpeningTab, chooseReviewPlatform } from "../../../apps/studio/src/lib/opening-tab";
import { readSongsView, writeSongsView } from "../../../apps/studio/src/lib/songs-view";
import { stageLeft } from "../../../apps/studio/src/lib/stages";

const TABS = ["assets", "lyrics", "details", "clips", "production", "shape", "generate", "videos", "post"];

describe("chooseOpeningTab", () => {
  it("?tab= wins over everything", () => {
    expect(chooseOpeningTab({ asked: "lyrics", remembered: "post", tabs: TABS, blockingTab: "assets" })).toBe("lyrics");
  });
  it("an unknown ?tab= falls back to the remembered tab", () => {
    expect(chooseOpeningTab({ asked: "nope", remembered: "shape", tabs: TABS })).toBe("shape");
  });
  it("opens on the tab last used for this song", () => {
    expect(chooseOpeningTab({ remembered: "details", tabs: TABS, blockingTab: "assets" })).toBe("details");
  });
  it("ignores a remembered tab that does not exist", () => {
    expect(chooseOpeningTab({ remembered: "gone", tabs: TABS, blockingTab: "lyrics" })).toBe("lyrics");
  });
  it("first visit: Clips", () => {
    expect(chooseOpeningTab({ tabs: TABS })).toBe("production");
  });
  it("first visit, the lyrics are missing: where to add them", () => {
    expect(chooseOpeningTab({ tabs: TABS, blockingTab: "assets" })).toBe("assets");
  });
});

describe("chooseReviewPlatform", () => {
  const ps = [
    { name: "reels", count: 0 },
    { name: "tiktok", count: 2 },
    { name: "shorts", count: 1 },
  ];
  it("keeps the remembered platform when it has videos", () => {
    expect(chooseReviewPlatform("shorts", ps)).toBe("shorts");
  });
  it("moves off a remembered platform with 0 videos", () => {
    expect(chooseReviewPlatform("reels", ps)).toBe("tiktok");
  });
  it("nothing remembered: the first platform with videos", () => {
    expect(chooseReviewPlatform(null, ps)).toBe("tiktok");
  });
  it("no platform has videos: the remembered one, else the first", () => {
    const none = [{ name: "reels", count: 0 }, { name: "canvas", count: 0 }];
    expect(chooseReviewPlatform("canvas", none)).toBe("canvas");
    expect(chooseReviewPlatform(null, none)).toBe("reels");
    expect(chooseReviewPlatform("youtube", none)).toBe("reels");
  });
  it("no platforms at all", () => {
    expect(chooseReviewPlatform("reels", [])).toBeNull();
  });
});

describe("the Songs list", () => {
  it("shows the stage a song was left in", () => {
    expect(["production", "generate", "lyrics", "post", "publish"].map(stageLeft)).toEqual(["Clips", "Edit", "Song", "Review", "Publish"]);
    expect([undefined, null, "", "nonsense"].map(stageLeft)).toEqual([null, null, null, null]);
  });
  it("comes back the way it was left; the list with its panel the first time", () => {
    expect(readSongsView(undefined)).toEqual({ mode: "list", panel: true });
    for (const mode of ["list", "cards"] as const) for (const panel of [true, false]) expect(readSongsView(writeSongsView({ mode, panel }))).toEqual({ mode, panel });
  });
});
