// Stories (12 Dec 2026): the pure rules for the inspiration, the story and its status.
import { describe, expect, it } from "vitest";

import { applyToSite, emptyStory, fromSite, jenStoryPrompt, storyFromAnswer, matchesRelease, matchesSong, mergeImport, quoteProblem, storyHash, storyState, STORY_RULES } from "../src/stories";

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
  it("Ask Jen: the rules, Paul's sentence as the only facts, the lyrics without hook marks", () => {
    const p = jenStoryPrompt({ mode: "suggest", kind: "song", title: "Just Your Hand", ep: "Perfect Day", inspiration: "Expressing the love before the I do.", story: "", lyrics: "* I don't need castles\nI don't need gold" });
    expect(p.user).toContain("NEVER invent experiences");
    expect(p.user).toContain("PAUL'S INSPIRATION (his own words, the only facts about him you may use)\nExpressing the love before the I do.");
    expect(p.user).toContain("LYRICS\nI don't need castles\nI don't need gold");
    expect(p.user).toContain("Answer with the story only");
    const c = jenStoryPrompt({ mode: "critique", kind: "ep", title: "Perfect Day", inspiration: "", story: "My story", songs: [{ title: "Wedding Day", inspiration: "The morning", lyrics: "la" }] });
    expect(c.user).toContain("(none given: write only from the lyrics, and say nothing about Paul)");
    expect(c.user).toContain("SONG: Wedding Day\nPaul's inspiration: The morning");
    expect(c.user).toContain("THE STORY AS WRITTEN\nMy story");
    expect(storyFromAnswer("```\n# Title\n\nStory.\n\n> Line\n```")).toBe("Story.\n\n> Line");
  });
  it("the closing quote must be a complete lyric, word for word (12 Dec: Jen stopped at a dash)", () => {
    const lyrics = ["I don\u2019t have to heal before daylight\u2014\nIt can be me and my broken heart tonight.", "* The morning may be far away\nBut I'll be there with you"];
    expect(quoteProblem("Story.\n\n> The morning may be far away, but I\u2019ll be there with you.", lyrics)).toBeNull();
    expect(quoteProblem("Story.\n\n> I don't have to heal before daylight\u2014 it can be me and my broken heart tonight.", lyrics)).toBeNull();
    expect(quoteProblem("Story.\n\n> I don\u2019t have to heal before daylight\u2014", lyrics)).toMatch(/mid-sentence/);
    expect(quoteProblem("Story.\n\n> The night is long and I am here", lyrics)).toMatch(/word for word/);
    expect(quoteProblem("Story without a quote.", lyrics)).toMatch(/does not end/);
    expect(STORY_RULES.join(" ")).toMatch(/Never stop a quote mid-sentence/);
  });
});
