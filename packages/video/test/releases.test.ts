// Releases: a group of songs (workspace\releases\<name>.json), the grid (songs x platforms in the Library's
// colours), and Make all (only what is missing, never what is waiting or approved; songs that cannot be
// made are skipped with the reason; an estimate from past renders).
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { ffmpegBin, makeRun, openWorkspace, videoMark, type Workspace } from "@lyric/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createSong, readRecipe, songPathsById, writeRecipe } from "../src/node";
import {
  addSuggestedPlaylists,
  createRelease,
  missingSuggestions,
  DEFAULT_UNIT_S,
  getRelease,
  listReleases,
  makeAll,
  makeAllPlan,
  releaseCandidates,
  releaseView,
  removedReleases,
  removeRelease,
  renderSecondsPerUnit,
  pickPage,
  restoreRelease,
  sendCompilation,
  setReleaseCover,
  updateRelease,
} from "../src/node/releases";

const root = mkdtempSync(path.join(os.tmpdir(), "lyric-releases-"));
const inDir = path.join(root, "in");
let ws: Workspace;
const ids: Record<string, string> = {};
const video = (dir: string, name: string) => {
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, `${name}.mp4`), "x");
  writeFileSync(path.join(dir, `${name}.manifest.json`), JSON.stringify({ manifest_version: 1, created_at: "2026-10-29T09:00:00Z", command: "pnpm make", variation: { order: "story", seed: 1, style: "Simple", cinematic_bars: false }, props: {} }));
  writeFileSync(path.join(dir, `${name}.qa.txt`), "x\nSummary: PASS\n");
};

beforeAll(async () => {
  mkdirSync(inDir, { recursive: true });
  ws = openWorkspace(path.join(root, "workspace"));
  writeFileSync(path.join(inDir, "lyrics.txt"), "Hold on to me\n");
  for (const [title, hz] of [["Heart", 330], ["Love", 440], ["Roads", 550]] as const) {
    const f = path.join(inDir, `${title}.wav`);
    execFileSync(ffmpegBin(), ["-y", "-v", "error", "-f", "lavfi", "-i", `sine=frequency=${hz}:duration=3`, f]);
    ids[title] = (await createSong(ws, { song: f, lyrics: path.join(inDir, "lyrics.txt"), ep: title === "Roads" ? undefined : "In The Mood" })).id;
  }
  // Heart: Reels + YouTube only, clips from "wedding"; Reels approved, YouTube waiting for review.
  const heart = songPathsById(ws, ids.Heart);
  writeRecipe(heart.recipe!, { ...readRecipe(heart.recipe!), platforms: ["reels", "youtube"], collections: ["wedding"] });
  video(path.join(heart.exports, "2026-10-29_1000", "reels"), "v1");
  video(path.join(heart.exports, "2026-10-29_1000", "youtube"), "v1");
  ws.db.insert(videoMark).values({ project_id: ids.Heart, video: path.relative(ws.dir, path.join(heart.exports, "2026-10-29_1000", "reels", "v1.manifest.json")).split(path.sep).join("/"), status: "approved" }).run();
  // Love: every platform, clips from "wedding"; nothing made.  Roads: no clips at all (blocked).
  const love = songPathsById(ws, ids.Love);
  writeRecipe(love.recipe!, { ...readRecipe(love.recipe!), collections: ["wedding"] });
}, 60_000);
afterAll(() => {
  ws?.close();
  rmSync(root, { recursive: true, force: true });
});

describe("releases", () => {
  it("candidates carry their EP (pre-ticked together); a release is a small file of song ids", () => {
    const c = releaseCandidates(ws);
    expect(c.filter((s) => s.ep === "In The Mood").map((s) => s.title).sort()).toEqual(["Heart", "Love"]);
    const r = createRelease(ws, "In The Mood: EP", [ids.Heart, ids.Love, ids.Roads, "not-a-song"], new Date("2026-10-30T10:00:00Z"));
    expect(r).toEqual({ name: "In The Mood_ EP", songs: [ids.Heart, ids.Love, ids.Roads], createdAt: "2026-10-30T10:00:00.000Z" });
    expect(existsSync(path.join(ws.dir, "releases", "In The Mood_ EP.json"))).toBe(true);
    expect(() => createRelease(ws, "in the mood_ ep", [])).toThrow(/already exists/);
    expect(() => createRelease(ws, " ", [])).toThrow(/Give the release a name/);
  });

  it("the grid: songs x the platforms they use, in the Library's colours", () => {
    const v = releaseView(ws, "In The Mood_ EP");
    expect(v.platforms.map((p) => p.name)).toEqual(["reels", "tiktok", "shorts", "youtube", "canvas"]);
    const row = (t: string) => Object.fromEntries(v.rows.find((r) => r.title === t)!.cells.map((c) => [c.platform, c.state]));
    expect(row("Heart")).toEqual({ reels: "ready", tiktok: "unused", shorts: "unused", youtube: "review", canvas: "unused" });
    expect(row("Love")).toEqual({ reels: "none", tiktok: "none", shorts: "none", youtube: "none", canvas: "none" });
    expect([v.ready, v.total]).toEqual([1, 12]); // Heart 2 + Love 5 + Roads 5
  });

  it("Make all: only what is missing; a blocked song is skipped with the reason; an estimate", async () => {
    const plan = await makeAllPlan(ws, "In The Mood_ EP");
    expect(plan.songs.map((s) => [s.title, s.platforms.map((p) => p.name)])).toEqual([["Love", ["reels", "tiktok", "shorts", "youtube", "canvas"]]]); // Heart: approved + waiting -> nothing
    expect(plan.skipped.map((s) => s.title)).toEqual(["Roads"]);
    expect(plan.skipped[0].why).toMatch(/Add your clips/);
    expect(plan.videos).toBe(5);
    expect(plan).toMatchObject({ estimateS: 7 * DEFAULT_UNIT_S, estimateFrom: "default" }); // YouTube counts 3
    const { queued } = await makeAll(ws, "In The Mood_ EP");
    expect(queued.map((q) => q.title)).toEqual(["Love"]);
    const run = ws.db.select().from(makeRun).all().at(-1)!;
    expect(run.options_json).toMatchObject({ platforms: "reels,tiktok,shorts,youtube,canvas", variations: 1 });
  });

  it("two site pages from one song: the song's own address, then its EP, then the original before a version", () => {
    const a = { slug: "all-i-know-is-mahal-kita-intimate", json: { title: "All I Know Is Mahal Kita (Intimate Version)" } };
    const b = { slug: "all-i-know-is-mahal-kita", json: { title: "All I Know Is Mahal Kita", release: "Love Hunters & Love Stories" } };
    expect(pickPage([a, b], "all-i-know-is-mahal-kital", "Love Hunters & Love Stories")).toBe(b);
    expect(pickPage([a, b], "all-i-know-is-mahal-kital", null)).toBe(b);
    expect(pickPage([b, a], "all-i-know-is-mahal-kita-intimate", null)).toBe(a);
    expect(pickPage([], "x", null)).toBeUndefined();
  });

  it("Make all for one platform only (e.g. YouTube)", async () => {
    const plan = await makeAllPlan(ws, "In The Mood_ EP", "youtube");
    expect(plan.songs.every((s) => s.platforms.every((p) => p.name === "youtube"))).toBe(true);
    expect(plan.videos).toBe(plan.songs.length);
    expect((await makeAllPlan(ws, "In The Mood_ EP", "canvas")).songs.flatMap((s) => s.platforms.map((p) => p.name))).not.toContain("youtube");
  });

  it("the estimate learns from past renders on this PC", () => {
    const t0 = new Date("2026-10-29T10:00:00Z");
    const runRow = (minutes: number, states: { platform: string; name: string; status: string; progress: number }[]) =>
      ws.db.insert(makeRun).values({ project_id: ids.Heart, status: "done", options_json: {}, label: "x", started_at: t0, finished_at: new Date(t0.getTime() + minutes * 60_000), states_json: states }).run();
    runRow(10, [{ platform: "reels", name: "v1", status: "done", progress: 1 }, { platform: "youtube", name: "v1", status: "done", progress: 1 }]); // 4 units in 10 min
    runRow(5, [{ platform: "reels", name: "v1", status: "done", progress: 1 }, { platform: "shorts", name: "v1", status: "done", progress: 1 }]); // 2 units in 5 min
    expect(renderSecondsPerUnit(ws)).toEqual({ seconds: 150, from: "history" }); // 900 s / 6 units
  });

  it("rename, change the songs, delete (moved aside) and restore; the songs are never touched", () => {
    expect(updateRelease(ws, "In The Mood_ EP", { name: "In The Mood", songs: [ids.Love, ids.Heart] })).toMatchObject({ name: "In The Mood", songs: [ids.Love, ids.Heart] });
    expect(listReleases(ws).map((r) => r.name)).toEqual(["In The Mood"]);
    expect(readdirSync(path.join(ws.dir, "releases", "_removed")).some((f) => f.startsWith("In The Mood_ EP (renamed "))).toBe(true);
    expect(updateRelease(ws, "In The Mood", { name: "in the mood" }).name).toBe("in the mood"); // case only
    expect(removeRelease(ws, "in the mood")).toMatch(/^releases\/_removed\/in the mood \(removed .+\)\.json$/);
    expect(listReleases(ws)).toEqual([]);
    expect(() => getRelease(ws, "in the mood")).toThrow(/No release/);
    const [removed] = removedReleases(ws);
    expect(restoreRelease(ws, removed.file)).toBe("in the mood");
    expect(getRelease(ws, "in the mood").songs).toEqual([ids.Love, ids.Heart]);
    expect(existsSync(songPathsById(ws, ids.Heart).recipe!)).toBe(true);
  });

  it("compilations: links, date, its own cover (follows a rename) and the order", () => {
    createRelease(ws, "Best Of", [ids.Heart, ids.Love]);
    expect(updateRelease(ws, "Best Of", { spotify: "https://open.spotify.com/album/x?si=1", apple: "https://music.apple.com/album/y/1", released: "2025-12-19", songs: [ids.Love, ids.Heart] })).toMatchObject({ spotify: "https://open.spotify.com/album/x", released: "2025-12-19", songs: [ids.Love, ids.Heart] });
    expect(() => updateRelease(ws, "Best Of", { apple: "https://evil.example" })).toThrow(/music\.apple\.com/);
    expect(() => setReleaseCover(ws, "Best Of", "cover.gif", Buffer.from("x"))).toThrow(/JPG, PNG or WebP/);
    setReleaseCover(ws, "Best Of", "My Cover.JPEG", Buffer.from("one"));
    expect(releaseView(ws, "Best Of")).toMatchObject({ cover: "releases/Best Of.cover.jpg", ownCover: true });
    setReleaseCover(ws, "Best Of", "b.png", Buffer.from("two")); // the old one is kept aside
    expect(readdirSync(path.join(ws.dir, "releases", "_removed")).some((f) => f.startsWith("Best Of.cover (replaced "))).toBe(true);
    const r = updateRelease(ws, "Best Of", { name: "Best Of 2025" });
    expect(r.cover).toBe("Best Of 2025.cover.png");
    expect(existsSync(path.join(ws.dir, "releases", "Best Of 2025.cover.png"))).toBe(true);
    expect(getRelease(ws, "Best Of 2025")).toMatchObject({ spotify: "https://open.spotify.com/album/x", apple: "https://music.apple.com/album/y/1" });
  });

  it("Send to website: one commit with the collection file (each song linked to its page) and the cover", async () => {
    const files: Record<string, string> = {
      "content/songs/love.json": JSON.stringify({ title: "Love", slug: "love" }),
      "content/collections/best-of-2025.json": JSON.stringify({ title: "Best Of 2025", slug: "best-of-2025", published: true, intro: "Kept", layers: { back: "/b.webp" }, tracks: [] }),
    };
    const sent: { path: string; text: string }[] = [];
    const blobs: Record<string, string> = {};
    let n = 0;
    const fetch = (async (url: string, init?: RequestInit) => {
      const u = String(url).replace("https://api.github.com/repos/laipaul/life-lyrics-website", "");
      const ok = (j: unknown) => new Response(JSON.stringify(j), { status: 200 });
      if (u.startsWith("/git/ref/heads/")) return ok({ object: { sha: "head" } });
      if (u.startsWith("/git/commits/head")) return ok({ tree: { sha: "base" } });
      if (u.startsWith("/git/trees/base")) return ok({ tree: Object.keys(files).map((p) => ({ path: p, type: "blob", sha: `sha:${p}` })) });
      if (u.startsWith("/git/blobs/sha:")) return ok({ content: Buffer.from(files[u.slice("/git/blobs/sha:".length)]).toString("base64"), encoding: "base64" });
      if (u === "/git/blobs") {
        const b = JSON.parse(String(init!.body)) as { content: string };
        blobs[`b${++n}`] = Buffer.from(b.content, "base64").toString("utf8");
        return ok({ sha: `b${n}` });
      }
      if (u === "/git/trees") {
        for (const e of (JSON.parse(String(init!.body)) as { tree: { path: string; sha: string }[] }).tree) sent.push({ path: e.path, text: blobs[e.sha] });
        return ok({ sha: "t" });
      }
      if (u === "/git/commits") return ok({ sha: "c", html_url: "https://github.com/x/commit/c" });
      if (u.startsWith("/git/refs/heads/")) return ok({});
      return new Response("?", { status: 404 });
    }) as typeof globalThis.fetch;
    const env = { WEBSITE_GITHUB_TOKEN: "t" } as NodeJS.ProcessEnv;
    const media = async () => Buffer.from("jpeg");
    const preview = await sendCompilation(ws, "Best Of 2025", { preview: true }, { env, fetch, media });
    expect(preview).toMatchObject({ status: "preview", slug: "best-of-2025", cover: "new", isNew: false, noPage: ["Heart"] });
    expect(preview.tracks).toEqual([{ title: "Love", page: true }, { title: "Heart", page: false }]);
    expect(sent).toEqual([]);
    const r = await sendCompilation(ws, "Best Of 2025", {}, { env, fetch, media });
    expect(r.status).toBe("sent");
    expect(sent.map((s) => s.path)).toEqual(["public/media/covers/best-of-2025.jpg", "content/collections/best-of-2025.json"]);
    const j = JSON.parse(sent[1].text) as Record<string, unknown>;
    expect(j).toMatchObject({ title: "Best Of 2025", intro: "Kept", layers: { back: "/b.webp" }, cover: "/media/covers/best-of-2025.jpg", spotifyPlaylist: "https://open.spotify.com/album/x", releaseDate: "2025-12-19" });
    expect(j.tracks).toEqual([{ title: "Love", song: "love" }, { title: "Heart", song: "" }]);
    expect(getRelease(ws, "Best Of 2025").website).toMatchObject({ slug: "best-of-2025", pageUrl: "https://lifelyricsmusic.com/collections/best-of-2025/" });
  });
  it("playlists (19 Dec 2026): a Spotify playlist link, a moment and a few words; sent as kind playlist", async () => {
    const p = createRelease(ws, "Wedding songs", [ids.Love, ids.Heart], new Date(), "playlist");
    expect(p.kind).toBe("playlist");
    expect(() => createRelease(ws, "wedding songs", [])).toThrow(/playlist “Wedding songs” already exists/);
    expect(() => updateRelease(ws, "Wedding songs", { spotify: "https://open.spotify.com/album/4aawyAB9vmqN3uQ7FjRGTy" })).toThrow(/Copy link to playlist/);
    expect(updateRelease(ws, "Wedding songs", { spotify: "https://open.spotify.com/intl-fr/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc", moments: " Wedding , anniversary, wedding", audience: "someone", intro: "For the big day" })).toMatchObject({ spotify: "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M", moments: ["Wedding", "anniversary"], audience: "someone", intro: "For the big day" });
    expect(updateRelease(ws, "Wedding songs", { audience: "nobody" }).audience).toBeUndefined();
    updateRelease(ws, "Wedding songs", { audience: "both" });
    const files: Record<string, string> = {
      "content/songs/love.json": JSON.stringify({ title: "Love", slug: "love" }),
      "content/collections/best-of.json": JSON.stringify({ title: "Best Of", slug: "best-of", tracks: [] }),
    };
    const sent: { path: string; text: string }[] = [];
    const blobs: Record<string, string> = {};
    let n = 0;
    const fetch = (async (url: string, init?: RequestInit) => {
      const u = String(url).replace("https://api.github.com/repos/laipaul/life-lyrics-website", "");
      const ok = (j: unknown) => new Response(JSON.stringify(j), { status: 200 });
      if (u.startsWith("/git/ref/heads/")) return ok({ object: { sha: "head" } });
      if (u.startsWith("/git/commits/head")) return ok({ tree: { sha: "base" } });
      if (u.startsWith("/git/trees/base")) return ok({ tree: Object.keys(files).map((x) => ({ path: x, type: "blob", sha: `sha:${x}` })) });
      if (u.startsWith("/git/blobs/sha:")) return ok({ content: Buffer.from(files[u.slice("/git/blobs/sha:".length)]).toString("base64"), encoding: "base64" });
      if (u === "/git/blobs") {
        blobs[`b${++n}`] = Buffer.from((JSON.parse(String(init!.body)) as { content: string }).content, "base64").toString("utf8");
        return ok({ sha: `b${n}` });
      }
      if (u === "/git/trees") {
        for (const e of (JSON.parse(String(init!.body)) as { tree: { path: string; sha: string }[] }).tree) sent.push({ path: e.path, text: blobs[e.sha] });
        return ok({ sha: "t" });
      }
      if (u === "/git/commits") return ok({ sha: "c", html_url: "https://github.com/x/commit/c" });
      if (u.startsWith("/git/refs/heads/")) return ok({});
      return new Response("?", { status: 404 });
    }) as typeof globalThis.fetch;
    const env = { WEBSITE_GITHUB_TOKEN: "t" } as NodeJS.ProcessEnv;
    const r = await sendCompilation(ws, "Wedding songs", {}, { env, fetch, media: async () => Buffer.from("jpeg") });
    expect(r.status).toBe("sent");
    const j = JSON.parse(sent.find((x) => x.path === "content/collections/wedding-songs.json")!.text) as Record<string, unknown>;
    expect(j).toMatchObject({ kind: "playlist", title: "Wedding songs", moments: ["Wedding", "anniversary"], audience: "both", intro: "For the big day", spotifyPlaylist: "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M", tracks: [{ title: "Love", song: "love" }, { title: "Heart", song: "" }] });
    expect(j.apple).toBeUndefined();
    // A playlist never overwrites a compilation of the same name on the site.
    createRelease(ws, "Best Of", [ids.Love], new Date(), "playlist");
    updateRelease(ws, "Best Of", { spotify: "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M" });
    await expect(sendCompilation(ws, "Best Of", { preview: true }, { env, fetch })).rejects.toThrow(/already has a compilation/);
  });
  it("the suggested moment playlists come in once, as drafts, with the songs found by title", () => {
    const { added, notFound } = addSuggestedPlaylists(ws, new Date("2030-01-01T00:00:00Z"));
    expect(added).toHaveLength(10);
    expect(notFound.find((n) => n.playlist === "Our Wedding Day")?.titles).toContain("Wedding Day");
    const r = getRelease(ws, "Still Choosing You");
    expect(r).toMatchObject({ kind: "playlist", moments: ["Anniversary", "Love"], audience: "someone", intro: "After all these years, it’s still you.", launch: true });
    expect(listReleases(ws).filter((x) => x.kind === "playlist").slice(0, 2).map((x) => x.name)).toEqual(["I Love You", "Our Wedding Day"]);
    expect(missingSuggestions(ws)).toEqual([]);
    expect(addSuggestedPlaylists(ws).added).toEqual([]);
    removeRelease(ws, "Lonely Nights"); // a deleted suggestion is not offered again
    expect(missingSuggestions(ws)).toEqual([]);
  });
});
