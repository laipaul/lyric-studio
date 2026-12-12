// Stories (12 Dec 2026): the pure rules for the inspiration, the story and its status.
import { describe, expect, it } from "vitest";

import { applyToSite, emptyStory, fromSite, matchesRelease, matchesSong, mergeImport, storyHash, storyState } from "../src/stories";

describe("stories (pure)", () => {
  it("import fills only what is empty here, and the status comes with the story", () => {
    const site = fromSite({ inspiration: "From the site", story: "Site story", storyStatus: "final" });
    expect(mergeImport(emptyStory(), site)).toEqual({ next: { inspiration: "From the site", story: "Site story", storyStatus: "final" }, took: ["inspiration", "story"] });
    const mine = { inspiration: "Mine", story: "My story", storyStatus: "suggested" as const };
    expect(mergeImport(mine, site)).toEqual({ next: mine, took: [] });
  });
  it("send: writes the three fields, empty texts clear nothing, unchanged gives null", () => {
    const site = { title: "A", story: "Old", storyStatus: "draft" };
    expect(applyToSite(site, { inspiration: "", story: "", storyStatus: "final" })).toBeNull();
    expect(applyToSite(site, { inspiration: "Why", story: "New", storyStatus: "suggested" })).toEqual({ title: "A", story: "New", storyStatus: "suggested", inspiration: "Why" });
    expect(applyToSite({ ...site, inspiration: "Why", story: "New", storyStatus: "suggested" }, { inspiration: "Why", story: "New", storyStatus: "suggested" })).toBeNull();
  });
  it("states for the badges", () => {
    const s = { inspiration: "Why", story: "Story", storyStatus: "suggested" as const };
    expect(storyState(emptyStory(), { onSite: true })).toBe("empty");
    expect(storyState({ ...s, story: "" }, { onSite: true })).toBe("needs-story");
    expect(storyState(s, { onSite: false })).toBe("no-page");
    expect(storyState(s, { onSite: true })).toBe("not-sent");
    expect(storyState(s, { onSite: true, sentHash: storyHash(s) })).toBe("to-review");
    expect(storyState({ ...s, storyStatus: "final" }, { onSite: null, sentHash: storyHash({ ...s, storyStatus: "final" }) })).toBe("on-site");
  });
  it("finds the site's song by Lyric Studio source, else by slug; the EP by its release name or title", () => {
    expect(matchesSong("Life Lyrics", "All I Know is Mahal Kital", "all-i-know-is-mahal-kital", { source: { lyricStudio: "Life Lyrics/All I Know is Mahal Kital" } }, "all-i-know-is-mahal-kita")).toBe(true);
    expect(matchesSong("Life Lyrics", "Promise Me", "promise-me", { source: { lyricStudio: "Life Lyrics/Other" } }, "promise-me")).toBe(false);
    expect(matchesSong("Life Lyrics", "Promise Me", "promise-me", {}, "promise-me")).toBe(true);
    expect(matchesRelease("Perfect Day (The Wedding EP)", { title: "Perfect Day", match: "Perfect Day (The Wedding EP)" })).toBe(true);
    expect(matchesRelease("In The Mood For Life", { title: "In The Mood For Life", match: "" })).toBe(true);
    expect(matchesRelease("", { title: "" })).toBe(false);
  });
});
