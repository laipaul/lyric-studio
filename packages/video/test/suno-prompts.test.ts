// The Suno prompt adviser (20 Dec 2026): library cleaning, joining blocks, section tags, the advice and its fixes,
// the files (workspace\suno-prompts.json, song.json "suno").
import { mkdtempSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { addToList, adviseSuno, cleanLibrary, cleanSongPrompt, cleanTag, composePrompt, DEFAULT_PROMPT, insertTag, listHas, removeFromList, SEED_PROMPTS, suggestTags, tagsIn, type SunoSongPrompt } from "../src/suno-prompts";
import { checkRecipe, recipeJson } from "../src/node/recipe";
import { changeSuno, readSunoPage } from "../src/node/suno-prompts";

const p = (over: Partial<SunoSongPrompt>): SunoSongPrompt => ({ ...DEFAULT_PROMPT, sliders: { ...DEFAULT_PROMPT.sliders }, ...over });
const ids = (list: { id: string }[]) => list.map((a) => a.id);

describe("library", () => {
  it("starts from today's prompts, each id once", () => {
    const lib = cleanLibrary(null);
    expect(lib.prompts.length).toBe(SEED_PROMPTS.length);
    expect(new Set(ids(lib.prompts)).size).toBe(lib.prompts.length);
    expect(lib.prompts.find((x) => x.id === "soulful-female-vocal")?.text).toContain("whispered intimate outro");
    expect(lib.prompts.find((x) => x.id === "acoustic-grand-only")?.text).toContain("Rhodes");
    expect(lib.prompts.some((x) => x.text === "[Final Chorus – Key Change, belted]")).toBe(true);
  });
  it("keeps an emptied library empty and drops bad entries", () => {
    expect(cleanLibrary({ prompts: [] }).prompts).toEqual([]);
    const lib = cleanLibrary({ prompts: [{ id: "a", kind: "tag", name: "x", text: "Outro – whispered" }, { id: "a", kind: "style", text: "dup" }, { id: "b", kind: "nope", text: "x" }] });
    expect(lib.prompts).toEqual([{ id: "a", kind: "tag", name: "x", text: "[Outro – whispered]" }]);
  });
  it("a tag is one bracketed line", () => expect(cleanTag("  [[Intro: solo grand piano]] ")).toBe("[Intro: solo grand piano]"));
});

describe("joining blocks", () => {
  it("adds each descriptor once and takes a block out again, keeping what was typed", () => {
    const box = addToList("my own words, Close-miked", "solo concert grand piano, close-miked");
    expect(box).toBe("my own words, Close-miked, solo concert grand piano");
    expect(listHas(box, "solo concert grand piano, close-miked")).toBe(true);
    expect(removeFromList(box, "solo concert grand piano")).toBe("my own words, Close-miked");
  });
  it("composes style and exclude; a wanted word never sits in Exclude", () => {
    const lib = [
      { id: "s", kind: "style" as const, name: "s", text: "lo-fi piano, warm" },
      { id: "e", kind: "exclude" as const, name: "e", text: "lo-fi piano, Rhodes" },
    ];
    expect(composePrompt(lib, ["s", "e"])).toEqual({ style: "lo-fi piano, warm", exclude: "Rhodes", clashes: ["lo-fi piano"] });
  });
});

describe("section tags", () => {
  it("puts a tag on its own line above the cursor's line, with a blank line after text", () => {
    const lyrics = "Line one\nLine two\nLine three";
    const at = lyrics.indexOf("Line three") + 3;
    const r = insertTag(lyrics, at, "Chorus: lift");
    expect(r.text).toBe("Line one\nLine two\n\n[Chorus: lift]\nLine three");
    expect(r.text.slice(r.cursor)).toBe("Line three");
    expect(insertTag("", 0, "[Intro]").text).toBe("[Intro]\n");
  });
  it("tags verses, the repeated chorus, the bridge and the end", () => {
    const v = (n: number) => `verse ${n} a\nverse ${n} b`;
    const ch = "* this is the chorus\nwe sing it again";
    const text = [v(1), ch, v(2), ch, "a bridge line\nanother", ch, "goodbye"].join("\n\n");
    expect(tagsIn(suggestTags(text))).toEqual(["[Intro]", "[Verse 1]", "[Chorus]", "[Verse 2]", "[Chorus]", "[Bridge]", "[Final Chorus]", "[Outro]", "[End]"]);
  });
});

describe("the adviser", () => {
  const has = (prompt: SunoSongPrompt) => ids(adviseSuno(prompt));
  it("moves a 'no ...' from Styles to Exclude", () => {
    const a = adviseSuno(p({ style: "piano ballad, no drums", exclude: "Rhodes" })).find((x) => x.id === "style-negation")!;
    expect(a.fix!.prompt.style).toBe("piano ballad");
    expect(a.fix!.prompt.exclude).toBe("Rhodes, drums");
  });
  it("warns about a clash and a long Styles box", () => {
    expect(has(p({ style: "x".repeat(1001) }))).toContain("style-long");
    const clash = adviseSuno(p({ style: "warm vocal, falsetto", exclude: "Falsetto, shouting" })).find((x) => x.id === "clash")!;
    expect(clash.fix!.prompt.exclude).toBe("shouting");
  });
  it("at 90% Audio Influence: instrument words do little, the voice must be described", () => {
    expect(has(p({ style: "solo concert grand piano, soulful female vocal" }))).toContain("audio-instruments");
    expect(has(p({ style: "solo concert grand piano" }))).toContain("audio-no-voice");
    expect(has(p({ style: "soulful female vocal", workflow: "create" }))).toContain("audio-no-upload");
  });
  it("offers tags for untagged lyrics, then [End]", () => {
    const untagged = adviseSuno(p({ style: "female vocal", lyrics: "a\nb\n\nc\nd" })).find((x) => x.id === "lyrics-untagged")!;
    expect(tagsIn(untagged.fix!.prompt.lyrics)).toContain("[End]");
    expect(has(p({ style: "female vocal", lyrics: "[Verse 1]\na" }))).toContain("lyrics-no-end");
    expect(has(p({ style: "female vocal", lyrics: "[Verse 1]\na\n[End]" }))).not.toContain("lyrics-no-end");
  });
  it("model, Variety, Vocal Gender and Max Mode", () => {
    expect(has(p({ style: "female vocal", model: "v4.5" }))).toContain("old-model");
    expect(has(p({ style: "female vocal", model: "v6.1" }))).not.toContain("old-model");
    expect(has(p({ style: "female vocal", sliders: { variety: 40 } }))).toContain("variety");
    expect(has(p({ style: "soulful male vocal", vocalGender: "female" }))).toContain("gender-clash");
    expect(has(p({ style: "female vocal", workflow: "cover" }))).toContain("max-mode");
  });
  it("Paul's own prompt with tagged lyrics needs only tips", () => {
    const style = SEED_PROMPTS.find((x) => x.id === "soulful-female-vocal")!.text;
    const advice = adviseSuno(p({ style, exclude: "shouting, oversinging", lyrics: "[Intro: solo grand piano]\n\n[Verse 1]\nhello\n\n[Outro – whispered]\nbye\n\n[End]" }));
    expect(advice.filter((a) => a.level === "warn")).toEqual([]);
  });
});

describe("files", () => {
  it("song.json keeps the song's Suno prompt", () => {
    const suno = cleanSongPrompt({ style: "a", exclude: "b", lyrics: "[Intro]\nx\n", sliders: { audioInfluence: 90, weirdness: 120 }, model: "v6.1", workflow: "upload", vocalGender: "female", maxMode: true })!;
    expect(suno.sliders).toEqual({ audioInfluence: 90, weirdness: 100 });
    const back = checkRecipe(JSON.parse(recipeJson({ suno }))).recipe;
    expect(back.suno).toEqual(suno);
    expect(cleanSongPrompt({ style: "", lyrics: "" })).toBeNull();
  });
  it("the library file: seeded on first read, remove and restore, the draft", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "suno-"));
    const ws = { dir } as Parameters<typeof readSunoPage>[0];
    expect(readSunoPage(ws).prompts.length).toBe(SEED_PROMPTS.length);
    expect(JSON.parse(readFileSync(path.join(dir, "suno-prompts.json"), "utf8")).prompts.length).toBe(SEED_PROMPTS.length);
    let page = changeSuno(ws, { action: "remove", id: "no-oversinging" });
    expect(ids(page.removed)).toEqual(["no-oversinging"]);
    page = changeSuno(ws, { action: "add-missing-seed" });
    expect(ids(page.prompts)).not.toContain("no-oversinging"); // removed on purpose: not offered again
    page = changeSuno(ws, { action: "restore", id: "no-oversinging" });
    expect(ids(page.prompts)).toContain("no-oversinging");
    page = changeSuno(ws, { action: "save", prompt: { kind: "tag", name: "Soft bridge", text: "Bridge: soft" } });
    expect(page.prompts.at(-1)).toMatchObject({ id: "soft-bridge", text: "[Bridge: soft]" });
    page = changeSuno(ws, { action: "draft", draft: { style: "warm", lyrics: "", exclude: "", sliders: {} } });
    expect(page.draft.style).toBe("warm");
  });
});

describe("Life Lyrics principle: no synth pads", () => {
  it("warns about pads in Styles and moves them to Exclude", () => {
    const a = adviseSuno(p({ style: "soulful female vocal, warm synth pads", exclude: "" })).find((x) => x.id === "synth-pads")!;
    expect(a.level).toBe("warn");
    expect(a.fix!.prompt.style).toBe("soulful female vocal");
    expect(a.fix!.prompt.exclude).toContain("synth pads");
  });
  it("new prompts exclude pads from the start", () => {
    expect(DEFAULT_PROMPT.exclude).toContain("synth pads");
    expect(ids(adviseSuno(p({ style: "soulful female vocal" })))).not.toContain("no-pads-excluded");
    expect(ids(adviseSuno(p({ style: "soulful female vocal", exclude: "" })))).toContain("no-pads-excluded");
  });
});
