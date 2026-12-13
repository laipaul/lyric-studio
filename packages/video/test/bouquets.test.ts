// Bouquets (11 Dec 2026): a card per bouquet with a locked pack (wrapped, half-open, open, close-up, held by the bride),
// the weekly collections built by Paul's rules, the website import and "Send to website" in one commit.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { openWorkspace, type Workspace } from "@lyric/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { newestEditorial, checkBouquet, clipCost, clipLength, clipNegative, clipPlanCost, clipPrompt, colourDistance, estimate, promptFor, seasonOf, siteBouquet, siteSongBouquets, suggestWeek, weekChanges, type BouquetFile } from "../src/bouquets";
import {
  bouquetDir, bouquetDetail, bouquetsPage, createBouquet, importFromWebsite, listBouquets, localSite, lockBouquet, newVersion, readBouquet, removeBouquet, restoreBouquet, runMake, saveWeek, sendToWebsite, sitePhotos, setSongBouquets, songBouquets, startMake, stubPainter, suggestFor, updateBouquet,
} from "../src/node/bouquets";
import { findOrCreateSongProject, readRecipe, songPathsById } from "../src/node";
import { checkRecipe, recipeJson } from "../src/node/recipe";
import { ffmpeg, makeSong } from "./media-helpers";

const root = mkdtempSync(path.join(os.tmpdir(), "lyric-bouquets-"));
const wsDir = path.join(root, "workspace");
const site = path.join(root, "site");
const STUB = { LYRIC_GENERATE_STUB: "1" } as NodeJS.ProcessEnv;
let ws: Workspace;
let songId = "";

const B = (slug: string, o: Partial<BouquetFile> = {}) => ({ ...checkBouquet({ slug, name: slug, petal: "#efe6d6" }, slug), ...o });

beforeAll(async () => {
  ws = openWorkspace(wsDir);
  const file = path.join(root, "Wedding Day.wav");
  makeSong(file, 3);
  songId = (await findOrCreateSongProject(ws, file)).project.id;
  // A small website: two bouquets with their pictures, one week, the song with its lead bouquets.
  mkdirSync(path.join(site, "content/bouquets"), { recursive: true });
  mkdirSync(path.join(site, "content/weekly"), { recursive: true });
  mkdirSync(path.join(site, "content/songs"), { recursive: true });
  mkdirSync(path.join(site, "public/media/card"), { recursive: true });
  for (const [slug, name, colour] of [["2026-w50-white-peony", "White peonies", "white"], ["red", "Red roses", "red"]]) {
    const prefix = slug === "red" ? "bouquet-red" : slug;
    for (const s of ["open", "half", "closed"]) ffmpeg("-f", "lavfi", "-i", `color=c=${colour}:s=81x91`, "-frames:v", "1", path.join(site, `public/media/card/${prefix}-${s}.webp`));
    ffmpeg("-f", "lavfi", "-i", `color=c=${colour}:s=24x27`, "-frames:v", "1", path.join(site, `public/media/card/thumb-${slug}.webp`));
    writeFileSync(path.join(site, `content/bouquets/${slug}.json`), JSON.stringify({ name, slug, meaning: "Tenderness", active: true, week: "2026-12-07", order: 2, petal: colour === "red" ? "#b3123a" : "#efe6d6", open: `/media/card/${prefix}-open.webp`, half: `/media/card/${prefix}-half.webp`, closed: `/media/card/${prefix}-closed.webp`, thumb: `/media/card/thumb-${slug}.webp` }));
  }
  writeFileSync(path.join(site, "content/weekly/2026-12-14.json"), JSON.stringify({ week: "2026-12-14", name: "Winter Light", story: "Whites", approved: true, bouquets: ["2026-w50-white-peony", "red", "gone"] }));
  writeFileSync(path.join(site, "content/songs/wedding-day.json"), JSON.stringify({ title: "Wedding Day", slug: "wedding-day", giftBouquet: "2026-w50-white-peony", leadBouquets: ["2026-w50-white-peony", "red"], source: { lyricStudio: "Life Lyrics/Wedding Day" } }));
});
afterAll(() => {
  ws?.close();
  rmSync(root, { recursive: true, force: true });
});

describe("the pure rules", () => {
  it("costs: Pro for featured, Nano Banana 2 for the rest, both to compare, plus a cutout per website picture", () => {
    expect(estimate(["open", "half", "closed"], "auto", true).models).toEqual(["pro"]);
    expect(estimate(["open", "half", "closed"], "auto", false).usd).toBeCloseTo(3 * 0.063 + 3 * 0.004, 3);
    expect(estimate(["open"], "both", false).pictures).toBe(2);
    expect(estimate(["closeup"], "flash", false).usd).toBeCloseTo(0.063, 3); // no cutout for Reels pictures
  });
  it("the house style: ivory tissue and ribbon on charcoal; the other states keep the same bouquet", () => {
    expect(promptFor("open", { flowers: "white peonies", name: "x" })).toMatch(/ivory silk ribbon.*charcoal.*white peonies/s);
    expect(promptFor("closed", { flowers: "", name: "x" })).toMatch(/exact same bouquet.*completely wrapped/s);
    expect(promptFor("held", { flowers: "", name: "x" }, { heldByName: "Bride No 1" })).toMatch(/Bride No 1.*second picture/);
  });
  it("the seasons by date", () => {
    expect(seasonOf("2026-12-21")[0]).toBe("christmas");
    expect(seasonOf("2026-12-28")[0]).toBe("new-year");
    expect(seasonOf("2027-02-08")[0]).toBe("valentine");
    expect(seasonOf("2027-04-05")[0]).toBe("spring");
  });
  it("a week: featured first, contrasting second and third, favourites back, sentiments covered, five changes", () => {
    const pool = [
      B("white", { featured: true, season: "christmas", meaning: "Tenderness", petal: "#f4efe6" }),
      B("red", { favourite: true, meaning: "Passion", petal: "#b3123a" }),
      B("sun", { favourite: true, meaning: "Joy", petal: "#f2c12e" }),
      B("blue", { meaning: "Calm", petal: "#7fa6d9" }),
      B("garden", { favourite: true, meaning: "Love", petal: "#e8a3b5" }),
      ...["a", "b", "c", "d", "e", "f", "g"].map((s, i) => B(s, { meaning: i === 0 ? "Friendship" : "Hope", petal: "#d0c0b0" })),
    ];
    const w = suggestWeek({ week: "2026-12-21", bouquets: pool, previous: ["white", "red", "sun", "a", "b", "c", "d", "e", "f", "g"], recentFeatured: [] });
    expect(w.bouquets).toHaveLength(10);
    expect(w.bouquets[0]).toBe("white");
    expect(colourDistance(pool.find((b) => b.slug === w.bouquets[1])!.petal, "#f4efe6")).toBeGreaterThan(0.35);
    const favs = w.bouquets.filter((s) => ["red", "sun", "garden"].includes(s)).length;
    expect(favs).toBeGreaterThanOrEqual(2);
    expect(favs).toBeLessThanOrEqual(3);
    expect(w.bouquets).toContain("a"); // friendship
    expect(w.story).toMatch(/season of giving/);
    // Same input, same week.
    expect(suggestWeek({ week: "2026-12-21", bouquets: pool, previous: [], recentFeatured: [] }).bouquets).toEqual(suggestWeek({ week: "2026-12-21", bouquets: pool, previous: [], recentFeatured: [] }).bouquets);
    // The lead is not featured again within four weeks.
    expect(suggestWeek({ week: "2026-12-28", bouquets: pool, previous: w.bouquets, recentFeatured: ["white"] }).bouquets[0]).not.toBe("white");
    expect(weekChanges(["a", "b", "x"], ["a", "b"])).toBe(1);
    // An older copy with a favourite's name is not a second favourite, nor a second bouquet of that name.
    const dup = suggestWeek({ week: "2026-12-21", bouquets: [...pool, B("red-old", { name: "red", meaning: "Passion", petal: "#b3123a" })], previous: [], recentFeatured: [] });
    expect(dup.bouquets.filter((s) => s === "red" || s === "red-old").length).toBe(1);
  });
  it("the site's bouquet keeps its own fields; a song's lead list", () => {
    const j = siteBouquet(B("pink", { meaning: "Grace", site: { week: "2026-12-07" } }), { name: "Old", order: 3, custom: 1 });
    expect(j).toMatchObject({ name: "pink", meaning: "Grace", order: 3, week: "2026-12-07", custom: 1, open: "/media/card/pink-open.webp", thumb: "/media/card/thumb-pink.webp" });
    expect(Object.keys(j).slice(0, 3)).toEqual(["name", "slug", "meaning"]);
    expect(siteSongBouquets({ title: "x", giftBouquet: "a", leadBouquets: ["a"] }, ["a"])).toBeNull();
    expect(siteSongBouquets({ title: "x" }, ["b", "a"])).toMatchObject({ giftBouquet: "b", leadBouquets: ["b", "a"] });
  });
  it("song.json keeps the song's bouquets", () => {
    const { recipe } = checkRecipe({ bouquets: ["white-peony", "Bad Slug", 3, "white-peony"] });
    expect(recipe.bouquets).toEqual(["white-peony"]);
    expect(recipeJson(recipe)).toMatch(/"bouquets": \[\s*"white-peony"\s*\]/);
  });
});

describe("the cards", () => {
  it("imports the website: bouquets locked with their pictures, the weeks and the song's bouquets", async () => {
    const r = await importFromWebsite(ws, localSite(site));
    expect(r.bouquets.sort()).toEqual(["2026-w50-white-peony", "red"]);
    expect(r.weeks).toEqual(["2026-12-14"]);
    expect(r.songs).toEqual(["Wedding Day"]);
    expect(songBouquets(ws, songId)).toEqual(["2026-w50-white-peony", "red"]);
    const peony = readBouquet(wsDir, "2026-w50-white-peony");
    expect(peony.versions[0].status).toBe("locked");
    expect(peony.site).toEqual({ week: "2026-12-07", order: 2 });
    expect(peony.favourite).toBe(true);
    expect(peony.featured).toBe(true); // leads a week
    expect(existsSync(path.join(wsDir, "bouquets/2026-w50-white-peony/v1/open_cut.webp"))).toBe(true);
    const again = await importFromWebsite(ws, localSite(site));
    expect(again.bouquets).toEqual([]);
    expect(again.skipped).toHaveLength(2);
    expect(bouquetsPage(ws).library.styleRefs).toEqual(["2026-w50-white-peony"]);
  });

  it("a new bouquet: make the pack (stand-in), choose, lock, new version", async () => {
    const b = createBouquet(wsDir, { name: "Winter blue", flowers: "pale blue hydrangea, white roses and silver eucalyptus", meaning: "Calm" });
    expect(b.slug).toBe("winter-blue");
    expect(() => startMake(ws, "winter-blue", { views: ["half"] }, STUB)).toThrow(/open bouquet first/);
    const { views, estimate: e } = startMake(ws, "winter-blue", { views: ["open", "half", "closed"], model: "both" }, STUB);
    expect(e.pictures).toBe(6);
    await runMake(wsDir, "winter-blue", { views, model: "both" }, { painter: stubPainter(), env: STUB });
    const after = readBouquet(wsDir, "winter-blue");
    expect(after.job?.status).toBe("done");
    expect(after.versions[0].tries).toHaveLength(6);
    expect(after.versions[0].chosen.open).toBe(after.versions[0].tries.find((t) => t.view === "open" && t.model === "flash")!.k); // its own model
    for (const f of ["open_cut.webp", "half_cut.webp", "closed_cut.webp", "thumb.webp"]) expect(existsSync(path.join(wsDir, "bouquets/winter-blue/v1", f))).toBe(true);
    const d = bouquetDetail(ws, "winter-blue", null, STUB);
    expect(d.lockProblems).toEqual([]);
    expect(d.viewFiles.open?.cut).toBe(true);
    lockBouquet(wsDir, "winter-blue");
    expect(() => startMake(ws, "winter-blue", { views: ["open"] }, STUB)).toThrow(/locked/);
    const v2 = newVersion(wsDir, "winter-blue");
    expect(v2.versions[1]).toMatchObject({ n: 2, status: "draft" });
    expect(existsSync(path.join(wsDir, "bouquets/winter-blue/v2/open_cut.webp"))).toBe(true);
    updateBouquet(wsDir, "winter-blue", { featured: true, season: "winter" });
    expect(listBouquets(ws).bouquets[0].slug).toBe("2026-w50-white-peony"); // featured first, then by name
  });

  it("the song's bouquets and the weeks", () => {
    setSongBouquets(ws, songId, ["winter-blue", "2026-w50-white-peony"]);
    expect(readRecipe(songPathsById(ws, songId).recipe).bouquets).toEqual(["winter-blue", "2026-w50-white-peony"]);
    expect(() => setSongBouquets(ws, songId, ["nope"])).toThrow(/No bouquet/);
    expect(() => saveWeek(wsDir, { week: "2026-12-22", bouquets: [] })).toThrow(/Monday/);
    const s = suggestFor(ws, "2026-12-21");
    expect(s.bouquets.length).toBe(3);
    saveWeek(wsDir, { week: "2026-12-21", name: s.name, story: s.story, approved: true, bouquets: s.bouquets });
    expect(bouquetsPage(ws).weeks.map((w) => w.week)).toEqual(["2026-12-14", "2026-12-21"]);
    expect(bouquetsPage(ws).nextWeek).toBe("2026-12-28");
  });

  it("remove and restore", () => {
    const b = createBouquet(wsDir, { name: "Gone soon" });
    removeBouquet(wsDir, b.slug);
    const r = listBouquets(ws).removed;
    expect(r.map((x) => x.name)).toEqual(["Gone soon"]);
    expect(restoreBouquet(wsDir, r[0].folder)).toBe("gone-soon");
  });

  it("Send to website: one commit with only what changed, the site's picture names kept", async () => {
    const calls: { method: string; url: string; body?: Record<string, unknown> }[] = [];
    const tree = [
      { path: "content/bouquets/red.json", type: "blob", sha: "x1" },
      { path: "public/media/card/bouquet-red-open.webp", type: "blob", sha: "x2" },
      { path: "content/songs/wedding-day.json", type: "blob", sha: "x3" },
    ];
    const fake: typeof fetch = async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
      calls.push({ method, url, body });
      const ok = (j: unknown) => new Response(JSON.stringify(j), { status: 200 });
      if (url.endsWith("/git/ref/heads/main")) return ok({ object: { sha: "head" } });
      if (url.endsWith("/git/commits/head")) return ok({ tree: { sha: "base" } });
      if (url.includes("/git/trees/base")) return ok({ tree });
      if (url.endsWith("/git/blobs/x1")) return ok({ content: Buffer.from(readFileSync(path.join(site, "content/bouquets/red.json"))).toString("base64"), encoding: "base64" });
      if (url.endsWith("/git/blobs/x3")) return ok({ content: Buffer.from(readFileSync(path.join(site, "content/songs/wedding-day.json"))).toString("base64"), encoding: "base64" });
      if (method === "POST" && url.endsWith("/git/blobs")) return ok({ sha: `b${calls.length}` });
      if (method === "POST" && url.endsWith("/git/trees")) return ok({ sha: "t" });
      if (method === "POST" && url.endsWith("/git/commits")) return ok({ sha: "c", html_url: "https://github.com/x/commit/c" });
      if (method === "PATCH") return ok({});
      return new Response("{}", { status: 404 });
    };
    const env = { WEBSITE_GITHUB_TOKEN: "t" } as NodeJS.ProcessEnv;
    const preview = await sendToWebsite(ws, { preview: true }, { fetch: fake, env });
    expect(preview.status).toBe("preview");
    expect(preview.newBouquets.sort()).toEqual(["White peonies", "Winter blue"]);
    expect(preview.notReady).toContain("Gone soon");
    expect(preview.songs).toEqual(["Wedding Day"]);
    expect(calls.some((c) => c.method === "POST")).toBe(false);
    // A sharp copy goes next to its picture as "@2x" (the site uses it for high-resolution screens).
    const wb = readBouquet(ws.dir, "winter-blue");
    const wv = wb.versions.find((x) => x.status === "locked") ?? wb.versions[0];
    writeFileSync(path.join(ws.dir, "bouquets", "winter-blue", `v${wv.n}`, "open_cut2x.webp"), "sharp");
    // The loose petals for the card's opening go too, with content/petals.json listing them per colour family.
    mkdirSync(path.join(ws.dir, "bouquets", "_petals", "blush"), { recursive: true });
    writeFileSync(path.join(ws.dir, "bouquets", "_petals", "blush", "petal-1.webp"), "petal");
    const r = await sendToWebsite(ws, {}, { fetch: fake, env });
    expect(r.status).toBe("sent");
    const treeCall = calls.find((c) => c.method === "POST" && c.url.endsWith("/git/trees"))!;
    const paths = (treeCall.body!.tree as { path: string }[]).map((t) => t.path);
    // Names carry a fingerprint of the content, so the site's host never serves an old picture under a reused name.
    expect(paths.some((p) => /^public\/media\/card\/red-half-[0-9a-f]{8}\.webp$/.test(p))).toBe(true);
    const wbOpen = paths.find((p) => /^public\/media\/card\/winter-blue-open-[0-9a-f]{8}\.webp$/.test(p))!;
    expect(wbOpen).toBeTruthy();
    expect(paths).toContain(wbOpen.replace(/\.webp$/, "@2x.webp"));
    expect(paths.some((p) => /winter-blue-half-.*@2x\.webp$/.test(p))).toBe(false);
    expect(paths.some((p) => /^public\/media\/petals\/blush-[0-9a-f]{8}\.webp$/.test(p))).toBe(true);
    expect(paths).toContain("content/petals.json");
    expect(paths).toContain("content/weekly/2026-12-21.json");
    expect(paths).toContain("content/songs/wedding-day.json");
  });
});

describe("the Opening unwrap (11 Dec 2026)", () => {
  it("keeps the paper at full size and only stirs the flowers", () => {
    const b = { flowers: "red roses" };
    for (const style of ["fall", "unfold"] as const) {
      const p = clipPrompt("opening", b, 0, style);
      expect(p).toMatch(/full size/);
      expect(p).toMatch(/only stir very slightly/);
      expect(p).toMatch(/Avoid: paper shrinking/);
      expect(clipPrompt("opening", b, 0, style, true)).not.toMatch(/Avoid:/);
    }
    expect(clipPrompt("opening", b, 0, "fall")).toMatch(/falls down and out through the bottom of the frame/);
    expect(clipPrompt("opening", b, 1, "fall")).not.toMatch(/falls down/);
    expect(clipPrompt("opening", b, 2, "fall")).toMatch(/falls down/);
    expect(clipNegative("loop")).toBeNull();
  });
  it("costs one video on Kling (keyframes) and two short ones joined elsewhere", () => {
    expect(clipPlanCost("opening", "kling", 2)).toBe(clipCost("kling"));
    expect(clipPlanCost("opening", "veo", 2)).toBe(1.6);
    expect(clipLength("opening", "veo", 2)).toBe(8);
    expect(clipPlanCost("loop", "veo", 2)).toBe(clipCost("veo"));
  });
});

describe("newestEditorial", () => {
  it("picks the newest picture of each kind and ignores the others", () => {
    const f = [
      { name: "editorial_close_1.png", mtime: 1 }, { name: "editorial_close_2.png", mtime: 5 },
      { name: "editorial_medium_window_1.png", mtime: 3 }, { name: "editorial_medium_linen_2.png", mtime: 7 },
      { name: "editorial_1.png", mtime: 9 }, { name: "notes.txt", mtime: 10 },
    ];
    expect(newestEditorial(f, "close")?.name).toBe("editorial_close_2.png");
    expect(newestEditorial(f, "life")?.name).toBe("editorial_medium_linen_2.png");
    expect(newestEditorial([], "life")).toBeNull();
  });
});

describe("sitePhotos dates", () => {
  const setup = (name: string, openAge: number, editorialAge: number, cutAge: number) => {
    const w = path.join(root, name);
    const dir = path.join(bouquetDir(w, "dated"), "v1");
    mkdirSync(path.join(bouquetDir(w, "dated"), "editorial"), { recursive: true });
    mkdirSync(dir, { recursive: true });
    const ed = path.join(bouquetDir(w, "dated"), "editorial", "editorial_close_1.png");
    ffmpeg("-f", "lavfi", "-i", "color=c=pink:s=64x64", "-frames:v", "1", ed);
    const put = (f: string, age: number) => { writeFileSync(f, "x"); const t = new Date(Date.now() - age * 1000); utimesSync(f, t, t); };
    put(path.join(dir, "open.png"), openAge);
    put(path.join(dir, "open_cut.webp"), cutAge);
    const t = new Date(Date.now() - editorialAge * 1000);
    utimesSync(ed, t, t);
    return w;
  };
  it("still returns the photos when sharp copies made the cut-out newer than the editorial picture", async () => {
    const w = setup("ws-sharp", 3000, 2000, 100);
    expect(Object.keys(await sitePhotos(w, "dated", 1))).toContain("close");
  });
  it("does not return a picture painted before the open picture", async () => {
    const w = setup("ws-old", 1000, 2000, 100);
    expect(await sitePhotos(w, "dated", 1)).toEqual({});
  });
});
