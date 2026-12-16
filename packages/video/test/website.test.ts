// Publish to website (8 Dec 2026): a song goes to the artist's website repo in one commit, filling only empty fields.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { openWorkspace, project as projectTable, storedPath, type Workspace } from "@lyric/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { findOrCreateSongProject, readRecipe, songPathsById, writeRecipe } from "../src/node";
import { addSongReels, removeSongVideo, replaceAsset, songAssets } from "../src/node/assets";
import { restoreReplacedFile, songReplacedFiles } from "../src/node/replaced-files";
import { askJenStory, importStories, saveEpStory, saveSongStory, sendStories, storiesPage, writeEp } from "../src/node/stories";
import { publishChecks } from "../src/node/publish-checks";
import { publishToWebsite, publishStatus, setWebsiteTexts, songForSite, websiteView as view, writeWebsiteFile } from "../src/node/website";
import { chosenCoverEffect, setCoverEffect, withEffect } from "../src/node/cover-effect";
import { convertLyrics, coverEffectOf, describeChanges, liveChecklist, missingRequired, movingCoverOf, nextSteps, previewPlan, noLastSent, planSiteSong, reelLinks, publishChecklist, slugify, type SiteSong } from "../src/website";
import { makeSong } from "./media-helpers";

const M = (path: string, hash = "h1") => ({ path, hash });
const yes = async () => true; // the lyrics are timed (Lyrics Sync)
const websiteView = (ws: Workspace, id: string, e: NodeJS.ProcessEnv = process.env) => view(ws, id, e, yes);

describe("the site's song (pure)", () => {
  it("slugs like the website", () => {
    expect(slugify("We're Beautiful")).toBe("were-beautiful");
    expect(slugify("Café & Moi")).toBe("cafe-and-moi");
  });
  it("turns hook lines into [Chorus] stanzas, and later stanzas starting the same way", () => {
    const raw = "I walk in\nthe light\n\n* Today is yours\nand mine\n\nverse two\n\nToday is yours\nagain";
    expect(convertLyrics(raw)).toBe("I walk in\nthe light\n\n[Chorus]\nToday is yours\nand mine\n\nverse two\n\n[Chorus]\nToday is yours\nagain");
  });
  it("the checklist: cover, lyrics, Spotify and a video are required", () => {
    const empty = publishChecklist({ title: "A", artist: "Life Lyrics" });
    expect(missingRequired(empty).map((i) => i.id)).toEqual(["cover", "lyrics", "spotify", "video", "lyricsSync"]);
    const full = publishChecklist({ title: "A", artist: "Life Lyrics", cover: M("/c.jpg"), lyrics: "la", links: [{ service: "spotify", url: "s" }], canvas: M("/v1.mp4"), lyricsSynced: true });
    expect(missingRequired(full)).toEqual([]);
    expect(full.filter((i) => !i.done).map((i) => `${i.id}:${i.level}`)).toEqual(["vocalStem:recommended", "apple:recommended", "youtube:recommended", "story:optional", "behindTheScenes:optional"]);
    expect(publishChecklist({ title: "A", artist: "Life Lyrics", hasVocalStem: true }).find((i) => i.id === "vocalStem")!.done).toBe(true);
    const withLink = publishChecklist({ title: "A", artist: "Life Lyrics", links: [{ service: "youtube", url: "y" }] });
    expect(withLink.find((i) => i.id === "video")!.done).toBe(true); // a posted YouTube video counts
    expect(publishChecklist({ title: "A", artist: "Life Lyrics", instrumental: true }).some((i) => i.id === "lyrics" || i.id === "vocalStem" || i.id === "lyricsSync")).toBe(false);
  });
  it("Do this next (15 Dec 2026): stem, Lyrics Sync, Publish, then story, bouquet lines and YouTube as reminders", () => {
    const base = { title: "A", artist: "Life Lyrics", cover: M("/c.jpg"), lyrics: "la", links: [{ service: "spotify", url: "s" }], canvas: M("/v1.mp4") };
    const steps = nextSteps(publishChecklist(base), null, false);
    expect(steps.map((s) => `${s.id}:${s.done}:${s.blocks}`)).toEqual(["vocalStem:false:false", "lyricsSync:false:true", "publish:false:true", "story:false:false", "bouquet:false:false", "youtube:false:false"]);
    expect(steps.find((s) => s.id === "publish")!.hint).toBe("First: Lyrics Sync.");
    // Synced without a Suno stem (the app's own separated vocals): it can publish; the live page answers for the rest.
    const live = liveChecklist({ title: "A", published: true, story: "x", storyStatus: "final", lyricOptions: [{ lines: ["a"] }] }, null);
    const after = nextSteps(publishChecklist({ ...base, lyricsSynced: true }), live, true);
    expect(missingRequired(publishChecklist({ ...base, lyricsSynced: true }))).toEqual([]);
    expect(after.filter((s) => !s.done).map((s) => s.id)).toEqual(["vocalStem", "youtube"]);
  });
  it("Publish keeps a hidden page hidden (Hide from website, 15 Dec 2026)", () => {
    expect(planSiteSong({ title: "A", artist: "Life Lyrics", story: "New" }, { title: "A", slug: "a", published: false }, () => true).song.published).toBe(false);
  });

  it("never sends the story (Stories does)", () => {
    const plan = planSiteSong({ title: "A", artist: "Life Lyrics", story: "From Publish" }, { title: "A", slug: "a", story: "" }, () => true);
    expect(plan.song.story).toBe("");
    expect(plan.changes).not.toContain("story");
  });
  it("sends the release date (the site sorts songs newest first by it)", () => {
    const plan = planSiteSong({ title: "A", artist: "Life Lyrics", released: "2026-08-14" }, { title: "A", slug: "a", releaseDate: "" }, () => true);
    expect(plan.song.releaseDate).toBe("2026-08-14");
    const withTrack = planSiteSong({ title: "A", artist: "Life Lyrics", track: 3 }, { title: "A", slug: "a" }, () => true);
    expect(withTrack.song.track).toBe(3);
    expect(withTrack.changes).toContain("track number");
    expect(plan.changes).toContain("release date");
    expect(planSiteSong({ title: "A", artist: "Life Lyrics", released: "soon" }, { title: "A", slug: "a", releaseDate: "" }, () => true).song.releaseDate).toBe("");
  });
  it("sends a single's own cover as singleCover (the page keeps the EP cover)", () => {
    const plan = planSiteSong({ title: "A", artist: "Life Lyrics", cover: { path: "/ep.jpg", hash: "e" }, singleCover: { path: "/s.png", hash: "s" } }, { title: "A", slug: "a" }, () => false);
    expect(plan.song.singleCover).toBe("/media/covers/a-single.jpg");
    expect(plan.song.cover).toBe("/media/covers/a.jpg");
    expect(plan.media.find((m) => m.dest === "public/media/covers/a-single.jpg")).toMatchObject({ kind: "image", src: "/s.png" });
    expect(plan.changes).toContain("single cover");
    expect(planSiteSong({ title: "A", artist: "Life Lyrics" }, { title: "A", slug: "a" }, () => false).song.singleCover).toBeUndefined();
  });
  it("sends the song's Instagram Reel links to the page's Reels, never removing the site's", () => {
    const links = [
      { service: "instagramReel", url: "https://www.instagram.com/reel/AAA111/?igsh=x" },
      { service: "instagram", url: "https://www.instagram.com/lifelyricsstudio/reel/BBB222/" },
      { service: "instagramReel", url: "https://instagram.com/reel/AAA111/" },
      { service: "instagram", url: "https://www.instagram.com/lifelyricsstudio/" },
    ];
    expect(reelLinks(links)).toEqual(["https://www.instagram.com/reel/AAA111/", "https://www.instagram.com/reel/BBB222/"]);
    const existing: SiteSong = { title: "A", slug: "a", cover: "/media/covers/a.jpg", reels: [{ url: "", cover: "/media/reels/a-1.jpg", caption: "Mine" }, { url: "https://www.instagram.com/reel/BBB222/", cover: "/x.jpg", caption: "Kept" }] };
    const plan = planSiteSong({ title: "A", artist: "Life Lyrics", links }, existing, () => true);
    expect(plan.song.reels).toEqual([
      { url: "https://www.instagram.com/reel/AAA111/", cover: "/media/reels/a-1.jpg", caption: "Mine" },
      { url: "https://www.instagram.com/reel/BBB222/", cover: "/x.jpg", caption: "Kept" },
    ]);
    expect(plan.changes).toEqual(["Instagram Reel link"]);
    const added = planSiteSong({ title: "A", artist: "Life Lyrics", links: links.slice(0, 1) }, { title: "A", slug: "a", cover: "/media/covers/a.jpg", reels: [] }, () => true);
    expect(added.song.reels).toEqual([{ url: "https://www.instagram.com/reel/AAA111/", cover: "/media/covers/a.jpg", caption: "A · Reel" }]);
    expect(planSiteSong({ title: "A", artist: "Life Lyrics", links }, plan.song, () => true).changes).toEqual([]);
  });
  it("fills empty fields, keeps what was changed on the website and asks about it", () => {
    const existing: SiteSong = { title: "Wedding Day", slug: "wedding-day", behindTheScenes: "Typed in the admin", lyrics: "", cover: "/media/covers/wedding-day.jpg", links: { spotify: "https://open.spotify.com/track/mine", apple: "" }, reels: [] };
    const plan = planSiteSong(
      { title: "Wedding Day", artist: "Life Lyrics", ep: "Perfect Day", lyrics: "* Hello\nworld", behindTheScenes: "From the app", links: [{ service: "spotify", url: "https://open.spotify.com/track/app" }, { service: "appleMusic", url: "https://music.apple.com/x" }], cover: M("/c.jpg"), canvas: M("/v1.mp4") },
      existing,
      (p) => p === "public/media/video/wedding-day-loop.mp4" || p === "public/media/covers/wedding-day.jpg",
    );
    expect(plan.song.behindTheScenes).toBe("Typed in the admin");
    expect(plan.song.links?.spotify).toBe("https://open.spotify.com/track/mine");
    expect(plan.conflicts.map((c) => c.field)).toEqual(["links.spotify", "behindTheScenes"]);
    expect(plan.song.links?.apple).toBe("https://music.apple.com/x");
    expect(plan.song.lyrics).toBe("[Chorus]\nHello\nworld");
    expect(plan.song.motion).toBe("/media/video/wedding-day-loop.mp4");
    expect(plan.media).toEqual([]); // the cover and the loop are on the site already
    expect(plan.changes).toEqual(["release", "lyrics", "Apple Music link", "Canvas loop"]);
    expect(describeChanges(plan.changes, false)).toBe("release, lyrics, Apple Music link and Canvas loop");

    const replaced = planSiteSong({ title: "Wedding Day", artist: "Life Lyrics", behindTheScenes: "From the app" }, existing, () => true, noLastSent(), new Set(["behindTheScenes"]));
    expect(replaced.song).toMatchObject({ behindTheScenes: "From the app" });
    expect(replaced.conflicts).toEqual([]);
  });
  it("updates what the app sent before, unless it was changed on the website since", () => {
    const first = planSiteSong({ title: "A", artist: "Life Lyrics", behindTheScenes: "v1" }, null, () => false);
    const site = first.song;
    const second = planSiteSong({ title: "A", artist: "Life Lyrics", behindTheScenes: "v2" }, site, () => true, first.sent);
    expect(second.song.behindTheScenes).toBe("v2");
    expect(second.conflicts).toEqual([]);
    const edited = planSiteSong({ title: "A", artist: "Life Lyrics", behindTheScenes: "v2" }, { ...site, behindTheScenes: "v1, edited on the site" }, () => true, first.sent);
    expect(edited.conflicts.map((c) => c.field)).toEqual(["behindTheScenes"]);
    expect(edited.song.behindTheScenes).toBe("v1, edited on the site");
  });
  it("media: new files go up, a changed file goes up again, another file on the site is asked about", () => {
    const first = planSiteSong({ title: "Just Your Hand", artist: "Life Lyrics", cover: M("/c.jpg", "aaa") }, null, () => false);
    expect(first.isNew).toBe(true);
    expect(first.file).toBe("content/songs/just-your-hand.json");
    expect(first.song).toMatchObject({ published: true, storyStatus: "draft", cover: "/media/covers/just-your-hand.jpg", credits: "Music and lyrics: Life Lyrics" });
    expect(first.media).toEqual([{ kind: "image", src: "/c.jpg", dest: "public/media/covers/just-your-hand.jpg", width: 1000 }]);
    const same = planSiteSong({ title: "Just Your Hand", artist: "Life Lyrics", cover: M("/c.jpg", "aaa") }, first.song, () => true, first.sent);
    expect(same.media).toEqual([]);
    const changed = planSiteSong({ title: "Just Your Hand", artist: "Life Lyrics", cover: M("/c.jpg", "bbb") }, first.song, () => true, first.sent);
    expect(changed.media.map((m) => m.dest)).toEqual(["public/media/covers/just-your-hand.jpg"]);
    expect(changed.changes).toEqual(["new cover"]);
    const other = planSiteSong({ title: "Just Your Hand", artist: "Life Lyrics", cover: M("/c.jpg", "bbb") }, { ...first.song, cover: "/media/uploads/admin.jpg" }, () => true, first.sent);
    expect(other.conflicts.map((c) => c.field)).toEqual(["cover"]);
    expect(other.song.cover).toBe("/media/uploads/admin.jpg");
  });
});

// A small stand-in for GitHub's git data API.
function fakeGitHub(files: Record<string, string>) {
  let n = 0;
  const sha = () => `sha${++n}`;
  const blobs = new Map<string, string>(); // sha -> base64
  const trees = new Map<string, Map<string, string>>(); // tree sha -> path -> blob sha
  const commits = new Map<string, { tree: string; parents: string[]; message: string }>();
  const t0 = new Map<string, string>();
  for (const [p, text] of Object.entries(files)) { const s = sha(); blobs.set(s, Buffer.from(text).toString("base64")); t0.set(p, s); }
  const tree0 = sha(); trees.set(tree0, t0);
  let head = sha(); commits.set(head, { tree: tree0, parents: [], message: "start" });
  const state = { calls: [] as string[], moveHeadOnce: false, get head() { return head; }, commits, blobs, trees,
    file(p: string) { const s = trees.get(commits.get(head)!.tree)!.get(p); return s ? Buffer.from(blobs.get(s)!, "base64").toString("utf8") : null; },
    edit(p: string, text: string) { // someone edits on the website's admin
      const t = new Map(trees.get(commits.get(head)!.tree)!); const b = sha(); blobs.set(b, Buffer.from(text).toString("base64")); t.set(p, b);
      const ts = sha(); trees.set(ts, t); const c = sha(); commits.set(c, { tree: ts, parents: [head], message: "admin" }); head = c;
    } };
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  const fetch = (async (url: string, init?: RequestInit) => {
    const route = url.replace("https://api.github.com/repos/laipaul/life-lyrics-website", "");
    const method = init?.method ?? "GET";
    state.calls.push(`${method} ${route}`);
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    if ((init?.headers as Record<string, string>).Authorization !== "Bearer tok") return json({ message: "Bad credentials" }, 401);
    if (method === "GET" && route === "/git/ref/heads/main") return json({ object: { sha: head } });
    let m = /^\/git\/commits\/(\w+)$/.exec(route);
    if (method === "GET" && m) return json({ sha: m[1], tree: { sha: commits.get(m[1])!.tree } });
    m = /^\/git\/trees\/(\w+)\?recursive=1$/.exec(route);
    if (method === "GET" && m) return json({ tree: [...trees.get(m[1])!].map(([p, s]) => ({ path: p, type: "blob", sha: s })) });
    m = /^\/git\/blobs\/(\w+)$/.exec(route);
    if (method === "GET" && m) return json({ content: blobs.get(m[1]), encoding: "base64" });
    if (method === "POST" && route === "/git/blobs") { const s = sha(); blobs.set(s, body.content); return json({ sha: s }); }
    if (method === "POST" && route === "/git/trees") {
      const t = new Map(trees.get(body.base_tree)!); for (const e of body.tree) t.set(e.path, e.sha);
      const s = sha(); trees.set(s, t); return json({ sha: s });
    }
    if (method === "POST" && route === "/git/commits") { const s = sha(); commits.set(s, { tree: body.tree, parents: body.parents, message: body.message }); return json({ sha: s, tree: { sha: body.tree } }); }
    if (method === "PATCH" && route === "/git/refs/heads/main") {
      if (state.moveHeadOnce) { state.moveHeadOnce = false; state.edit("content/site.json", "{\"changed\":true}\n"); }
      if (commits.get(body.sha)!.parents[0] !== head) return json({ message: "Update is not a fast forward" }, 422);
      head = body.sha; return json({ object: { sha: head } });
    }
    return json({ message: "Not Found" }, 404);
  }) as typeof globalThis.fetch;
  return { fetch, state };
}

const root = mkdtempSync(path.join(os.tmpdir(), "lyric-website-"));
const previous = process.env.WORKSPACE_DIR;
let ws: Workspace;
let id = "";
const env = { WEBSITE_GITHUB_TOKEN: "tok" };
const media = async () => Buffer.from("JPEGDATA");

beforeAll(async () => {
  const wsDir = path.join(root, "workspace");
  process.env.WORKSPACE_DIR = wsDir;
  ws = openWorkspace(wsDir);
  const file = path.join(root, "Wedding Day.wav");
  makeSong(file, 4);
  id = (await findOrCreateSongProject(ws, file)).project.id;
  const paths = songPathsById(ws, id);
  writeFileSync(paths.lyricsTxt, "Morning light\non your face\n\n* And today is yours\ntoo\n");
  const cover = path.join(paths.root, "cover.jpg");
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=pink:s=64x64", "-frames:v", "1", cover]);
  ws.db.update(projectTable).set({ cover_path: storedPath(ws, cover) }).where(eq(projectTable.id, id)).run();
  writeRecipe(paths.recipe!, { ...readRecipe(paths.recipe!), ep: "Perfect Day", links: [{ service: "spotify", url: "https://open.spotify.com/track/abc" }] });
});
afterAll(() => {
  ws?.close();
  if (previous === undefined) delete process.env.WORKSPACE_DIR;
  else process.env.WORKSPACE_DIR = previous;
  rmSync(root, { recursive: true, force: true });
});

describe("publishToWebsite", () => {
  const go = (gh: ReturnType<typeof fakeGitHub>, choice = {}, e: Record<string, string> = env) => publishToWebsite(ws, id, choice, { env: e, fetch: gh.fetch, media, timed: yes });

  it("the checklist says what is missing, and the button waits for it", async () => {
    const v = await websiteView(ws, id, {});
    // Not timed yet: Lyrics Sync blocks Publish, for a new page and a live one alike.
    expect(missingRequired((await view(ws, id, {}, async () => false)).checklist).map((i) => i.id)).toEqual(["video", "lyricsSync"]);
    expect(v.ready).toBe(false);
    expect(v.forThisArtist).toBe(true);
    expect(v.pageUrl).toBe("https://lifelyricsmusic.com/songs/wedding-day/");
    expect(missingRequired(v.checklist).map((i) => i.id)).toEqual(["video"]);
    expect(v.canPublish).toBe(false);
    expect(publishStatus(v)).toEqual({ text: "1 to do", tone: "todo" });
    expect(await go(fakeGitHub({}))).toEqual({ status: "not-ready", missing: ["A Canvas, Reels or YouTube video"] });
    // A posted YouTube video counts as the song's video.
    const paths = songPathsById(ws, id);
    const r = readRecipe(paths.recipe!);
    writeRecipe(paths.recipe!, { ...r, links: [...(r.links ?? []), { service: "youtube", url: "https://youtu.be/abc" }] });
    expect((await websiteView(ws, id, env)).canPublish).toBe(true);
    expect(publishStatus(await websiteView(ws, id, env)).text).toBe("Ready to publish");
  });

  it("the Library's checklist (15 Dec 2026): the same needed items as the Publish lock, per song", async () => {
    const [c] = await publishChecks(ws, { env: {}, timed: async () => false });
    expect(c.id).toBe(id);
    expect(c.missing.map((i) => i.id)).toEqual(missingRequired((await view(ws, id, {}, async () => false)).checklist).map((i) => i.id));
    expect(c.steps.find((st) => st.id === "lyricsSync")).toMatchObject({ done: false, blocks: true });
    const [ok] = await publishChecks(ws, { env: {}, timed: yes });
    expect(ok.missing.map((i) => i.id)).not.toContain("lyricsSync");
  });

  it("sends nothing without a token, and names a refused token in plain words", async () => {
    await expect(go(fakeGitHub({}), {}, {})).rejects.toThrow(/WEBSITE_GITHUB_TOKEN/);
    await expect(go(fakeGitHub({}), {}, { WEBSITE_GITHUB_TOKEN: "wrong" })).rejects.toThrow(/refused the token/);
  });

  it("a new song: one commit with the page and its cover; the next click has nothing to send", async () => {
    const gh = fakeGitHub({ "content/site.json": "{}\n" });
    const r = await go(gh);
    expect(r.status).toBe("published");
    if (r.status !== "published") return;
    expect(r.changes).toEqual(["release", "lyrics", "Spotify link", "YouTube link", "cover"]);
    const page = JSON.parse(gh.state.file("content/songs/wedding-day.json")!);
    expect(page).toMatchObject({ title: "Wedding Day", release: "Perfect Day", cover: "/media/covers/wedding-day.jpg", links: { spotify: "https://open.spotify.com/track/abc", youtube: "https://youtu.be/abc" }, source: { lyricStudio: "Life Lyrics/Wedding Day" } });
    expect(page.lyrics).toBe("Morning light\non your face\n\n[Chorus]\nAnd today is yours\ntoo");
    expect(gh.state.file("public/media/covers/wedding-day.jpg")).toBe("JPEGDATA");
    expect(gh.state.commits.get(gh.state.head)!.message).toBe("Lyric Studio: publish Wedding Day (a new page with release, lyrics, Spotify link, YouTube link and cover)");
    expect(publishStatus(await websiteView(ws, id, env)).text).toMatch(/^Published /);
    expect((await go(gh)).status).toBe("up-to-date");

    // Behind the scenes written in Publish goes up; written again, it replaces the one the app sent. The story does not (Stories sends it).
    setWebsiteTexts(ws, id, { story: "Not sent from Publish", behindTheScenes: "Recorded at night." });
    await go(gh);
    expect(JSON.parse(gh.state.file("content/songs/wedding-day.json")!)).toMatchObject({ behindTheScenes: "Recorded at night.", story: "" });
    setWebsiteTexts(ws, id, { behindTheScenes: "Recorded at night, in one take." });
    const again = await go(gh);
    expect(again.status === "published" && again.changes).toEqual(["behind the scenes"]);

    // Changed in the website's admin since: Paul picks.
    const page2 = JSON.parse(gh.state.file("content/songs/wedding-day.json")!);
    gh.state.edit("content/songs/wedding-day.json", JSON.stringify({ ...page2, behindTheScenes: "Edited in the admin" }, null, 2) + "\n");
    setWebsiteTexts(ws, id, { behindTheScenes: "A third version" });
    const ask = await go(gh);
    expect(ask.status).toBe("needs-choice");
    expect(ask.status === "needs-choice" && ask.conflicts.map((c) => [c.field, c.site, c.app])).toEqual([["behindTheScenes", "Edited in the admin", "A third version"]]);
    const keep = await go(gh, { decided: true, replace: [] });
    expect((keep as { kept?: string[] }).kept).toEqual(["behind the scenes"]);
    expect(JSON.parse(gh.state.file("content/songs/wedding-day.json")!)).toMatchObject({ behindTheScenes: "Edited in the admin" });
    await go(gh, { decided: true, replace: ["behindTheScenes"] });
    expect(JSON.parse(gh.state.file("content/songs/wedding-day.json")!).behindTheScenes).toBe("A third version");
  });

  it("an admin save while sending: starts again on top of it, losing nothing", async () => {
    const gh = fakeGitHub({ "content/site.json": "{}\n" });
    gh.state.moveHeadOnce = true;
    const r = await go(gh, { decided: true });
    expect(r.status).toBe("published");
    expect(gh.state.file("content/site.json")).toBe("{\"changed\":true}\n");
    expect(gh.state.file("content/songs/wedding-day.json")).toContain("Perfect Day");
  });

  it("a song of another artist is not sent", async () => {
    await expect(go(fakeGitHub({}), {}, { ...env, WEBSITE_ARTIST: "Pômé" })).rejects.toThrow(/website is Pômé's/);
  });
});

describe("Paul's own Canvas (14 Dec 2026)", () => {
  it("canvas.mp4 in the song folder is the page's moving background and counts as the song's video", () => {
    expect(songForSite(ws, id).canvas).toBeNull();
    const own = path.join(songPathsById(ws, id).root, "canvas.mp4");
    writeFileSync(own, "MP4DATA");
    try {
      const s = songForSite(ws, id);
      expect(s.canvas?.path).toBe(own);
      expect(publishChecklist(s).find((i) => i.id === "video")?.done).toBe(true);
    } finally {
      unlinkSync(own);
    }
  });

  it("Prepare → Assets: the single cover is added, sent, removed to Replaced files and restored (15 Dec 2026)", async () => {
    const src = path.join(path.dirname(ws.dir), "Single art.png");
    writeFileSync(src, "PNGDATA");
    await expect(replaceAsset(ws, id, "singleCover", src, "Single art.mp4")).rejects.toThrow(/JPG, PNG or WEBP/);
    expect(await replaceAsset(ws, id, "singleCover", src, "Single art.png")).toMatch(/single-cover\.png$/);
    expect((await songAssets(ws, id, { queue: false })).singleCover).toMatch(/\/single-cover\.png$/);
    expect(songForSite(ws, id).singleCover?.path).toMatch(/single-cover\.png$/);
    const kept = removeSongVideo(ws, id, "singleCover");
    expect((await songAssets(ws, id, { queue: false })).singleCover).toBeNull();
    expect(songReplacedFiles(ws, id).find((f) => f.file === kept)?.role).toBe("singleCover");
    await restoreReplacedFile(ws, id, kept);
    expect((await songAssets(ws, id, { queue: false })).singleCover).toMatch(/single-cover\.png$/);
    removeSongVideo(ws, id, "singleCover");
  });

  it("Prepare → Assets: Canvas and Reels are added, shown, removed to Replaced files and restored", async () => {
    const root = songPathsById(ws, id).root;
    const src = path.join(path.dirname(ws.dir), "My Canvas.mp4");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=blue:s=64x112:d=1", "-pix_fmt", "yuv420p", src]);
    await expect(replaceAsset(ws, id, "canvas", src, "My Canvas.mov")).rejects.toThrow(/MP4/);
    expect(await replaceAsset(ws, id, "canvas", src, "My Canvas.mp4")).toMatch(/canvas\.mp4$/);
    expect(existsSync(src)).toBe(true); // copied, the source stays
    expect(addSongReels(ws, id, [{ file: src, name: "Reel 25 Sep.mp4" }, { file: src, name: "Reel 25 Sep.mp4" }]).map((f) => path.basename(f))).toEqual(["Reel 25 Sep.mp4", "Reel 25 Sep-2.mp4"]);
    expect(() => addSongReels(ws, id, [{ file: src, name: "notes.txt" }])).toThrow(/MP4 or MOV/);
    const a = await songAssets(ws, id, { queue: false });
    expect(a.canvas).toMatch(/\/canvas\.mp4$/);
    expect(a.reels?.map((r) => r.name)).toEqual(["Reel 25 Sep-2.mp4", "Reel 25 Sep.mp4"]);
    // The card also counts the Reel links (Song Details → Links), which are what the website shows (16 Dec 2026).
    const recipeFile = songPathsById(ws, id).recipe!, before = readRecipe(recipeFile);
    expect(a.reelLinks).toBe(0);
    writeRecipe(recipeFile, { ...before, links: [...(before.links ?? []), { service: "instagramReel", url: "https://www.instagram.com/reel/abc/" }] });
    expect((await songAssets(ws, id, { queue: false })).reelLinks).toBe(1);
    writeRecipe(recipeFile, before);
    expect((await websiteView(ws, id, env)).canvas).toBe(a.canvas);

    removeSongVideo(ws, id, "canvas");
    removeSongVideo(ws, id, "reel", "Reel 25 Sep-2.mp4");
    expect(() => removeSongVideo(ws, id, "reel", "..\\song.json")).toThrow(/no Reel/);
    expect(existsSync(path.join(root, "canvas.mp4"))).toBe(false);
    expect(readdirSync(path.join(root, "reels"))).toEqual(["Reel 25 Sep.mp4"]);
    const kept = songReplacedFiles(ws, id);
    const canvas = kept.find((k) => k.role === "canvas")!;
    const reel = kept.find((k) => k.role === "reel")!;
    expect([canvas.original, reel.original]).toEqual(["canvas.mp4", "Reel 25 Sep-2.mp4"]);
    await restoreReplacedFile(ws, id, canvas.file);
    await restoreReplacedFile(ws, id, reel.file);
    expect(existsSync(path.join(root, "canvas.mp4"))).toBe(true);
    expect(readdirSync(path.join(root, "reels")).sort()).toEqual(["Reel 25 Sep-2.mp4", "Reel 25 Sep.mp4"]);
    rmSync(path.join(root, "canvas.mp4"));
    rmSync(path.join(root, "reels"), { recursive: true });
  });
});

describe("Stories (12 Dec 2026)", () => {
  it("imports the website's stories into what is empty, then sends only what changed, in one commit", async () => {
    const song = { title: "Wedding Day", slug: "wedding-day", story: "From the site", storyStatus: "draft", inspiration: "", source: { lyricStudio: "Life Lyrics/Wedding Day" } };
    const rel = { title: "Perfect Day", slug: "perfect-day", match: "Perfect Day", story: "" };
    const gh = fakeGitHub({ "content/songs/wedding-day.json": JSON.stringify(song, null, 2) + "\n", "content/releases/perfect-day.json": JSON.stringify(rel, null, 2) + "\n" });
    setWebsiteTexts(ws, id, { story: "" });
    const imp = await importStories(ws, { env, fetch: gh.fetch });
    expect(imp.songs).toEqual(["Wedding Day"]);
    const page = storiesPage(ws, env);
    const mine = page.songs.find((s) => s.id === id)!;
    expect(mine).toMatchObject({ story: "From the site", storyStatus: "draft", state: "on-site", sitePages: ["wedding-day"] });
    expect(page.eps.map((e) => e.ep)).toEqual(["Perfect Day"]);
    expect((await sendStories(ws, {}, { env, fetch: gh.fetch })).status).toBe("up-to-date");

    saveSongStory(ws, id, { inspiration: "The morning she gets ready.", storyStatus: "final" });
    saveEpStory(ws, "Perfect Day", { inspiration: "One bride, one day.", story: "I wanted to tell a wedding day.", storyStatus: "suggested" });
    expect(storiesPage(ws, env).songs.find((s) => s.id === id)!.state).toBe("not-sent");
    const commits = gh.state.commits.size;
    const sent = await sendStories(ws, {}, { env, fetch: gh.fetch });
    expect(sent.status).toBe("sent");
    expect(gh.state.commits.size).toBe(commits + 1);
    expect(JSON.parse(gh.state.file("content/songs/wedding-day.json")!)).toMatchObject({ inspiration: "The morning she gets ready.", story: "From the site", storyStatus: "final" });
    expect(JSON.parse(gh.state.file("content/releases/perfect-day.json")!)).toMatchObject({ story: "I wanted to tell a wedding day.", storyStatus: "suggested" });
    const after = storiesPage(ws, env);
    expect(after.songs.find((s) => s.id === id)!.state).toBe("on-site");
    expect(after.eps[0].state).toBe("to-review");
  });
  it("Ask Jen: one call with the song's sentence and lyrics, her answer kept with the song", async () => {
    let sent = "";
    const fake = (async (url: string, init?: RequestInit) => {
      sent = String(init?.body ?? "");
      return new Response(JSON.stringify({ choices: [{ message: { content: "Story by Jen.\n\n> And today is yours" } }] }));
    }) as unknown as typeof fetch;
    await expect(askJenStory(ws, { kind: "song", id }, "suggest", { env: {}, fetch: fake })).rejects.toThrow(/OPENAI_API_KEY/);
    const a = await askJenStory(ws, { kind: "song", id }, "suggest", { env: { OPENAI_API_KEY: "k", OPENAI_JEN_MODEL: "gpt-test" }, fetch: fake });
    expect(a).toMatchObject({ mode: "suggest", model: "gpt-test", text: "Story by Jen.\n\n> And today is yours" });
    expect(sent).toContain("The morning she gets ready.");
    expect(sent).toContain("And today is yours");
    expect(storiesPage(ws, env).songs.find((s) => s.id === id)!.jen?.text).toBe("Story by Jen.\n\n> And today is yours");
    expect(storiesPage(ws, env).songs.find((s) => s.id === id)!.story).toBe("From the site"); // never replaced by itself
  });
});

describe("Ready for the website (the live page's checklist)", () => {
  const full = {
    published: true, preview: "/media/previews/x.mp3", syncedLyrics: "/media/lyrics/x.lrc", cover: "/media/covers/x.jpg",
    links: { spotify: "https://open.spotify.com/track/abc", apple: "https://music.apple.com/song/x/1", youtube: "https://youtu.be/abc" },
    story: "Once.", storyStatus: "final", lyricOptions: [{ show: true, lines: "Hold on, {name}" }], releaseDate: "2026-08-14", release: "The Night Can Wait", track: 3,
    reels: [{ url: "https://www.instagram.com/reel/abc/" }],
  };
  const ids = (items: { id: string; done: boolean }[]) => items.filter((i) => !i.done).map((i) => i.id);
  it("ticks everything a complete page has", () => {
    expect(ids(liveChecklist(full, { layers: { back: "/a.webp" } }))).toEqual([]);
  });
  it("lists what the page misses: no preview, a playlist link, a Reel without its link, a draft story, no track", () => {
    const site = { ...full, preview: "", syncedLyrics: "", links: { ...full.links, spotify: "https://open.spotify.com/playlist/xyz" }, reels: [{ url: "" }], storyStatus: "draft", track: 0, lyricOptions: [] };
    expect(ids(liveChecklist(site, null))).toEqual(["preview", "syncedLyrics", "movingCover", "spotify", "reels", "story", "bouquet", "track"]);
  });
  it("the moving cover: the song's own layers, else its release's, as addresses on the website (15 Dec 2026)", () => {
    const rel = { layers: { back: "/media/layers/ep/sky.webp", front: "/media/layers/ep/sofa.webp", scene: "landscape", titleFront: true } };
    expect(movingCoverOf({ title: "A" }, rel, "https://site.com/", "A")).toEqual({ back: "https://site.com/media/layers/ep/sky.webp", middle: undefined, front: "https://site.com/media/layers/ep/sofa.webp", scene: "landscape", titleFront: true, title: "A", from: "release", effect: "front", onSite: "front", epTitle: null });
    expect(movingCoverOf({ layers: { back: "/b.webp", front: "/f.webp" } }, rel, "https://site.com", "A")?.from).toBe("song");
    expect(movingCoverOf({ title: "A" }, null, "https://site.com", "A")).toBeNull();
    expect(movingCoverOf(null, { layers: { back: "/b.webp" } }, "https://site.com", "A")).toBeNull(); // no front: a flat cover
  });
  it("the moving cover's effect: the file's own, else the EP's agreed start, else the older switches (16 Dec 2026)", () => {
    expect(coverEffectOf({ effect: "sky", titleFront: true })).toBe("sky");
    expect(coverEffectOf({ titleFront: true }, "Close Enough To Feel")).toBe("rise"); // Paul's pick wins over the old switch
    expect(coverEffectOf({ titleFront: true, scene: "landscape" }, "Let It Be Love")).toBe("rise"); // the agreed start wins over the old switch
    expect(coverEffectOf({ scene: "landscape" }, "Dreams Of Past Days")).toBe("sky");
    expect(coverEffectOf({ scene: "landscape" }, "Almost Memories")).toBe("rise");
    expect(coverEffectOf({ titleGhost: true, titleFront: true })).toBe("see-through");
    expect(coverEffectOf({ scene: "face" })).toBe("rise");
    const rel = { title: "Perfect Day", layers: { back: "/b.webp", front: "/f.webp" } };
    const m = movingCoverOf({ title: "A" }, rel, "https://site.com", "A", { ep: "see-through" });
    expect([m?.effect, m?.onSite, m?.epTitle]).toEqual(["see-through", "rise", "Perfect Day"]);
    expect(movingCoverOf({ layers: { back: "/b.webp", front: "/f.webp", effect: "front" } }, rel, "https://site.com", "A", { ep: "sky" })?.effect).toBe("front"); // the song's own layers: the EP's choice is not theirs
  });
  it("Publish puts the chosen effect in layers, keeping the rest; nothing without layers or when it is the same", () => {
    const page = { title: "A", layers: { back: "/b.webp", front: "/f.webp", titleFront: true } };
    expect(withEffect(page, "rise")).toEqual({ title: "A", layers: { back: "/b.webp", front: "/f.webp", titleFront: true, effect: "rise" } });
    expect(withEffect({ title: "A" }, "rise")).toBeNull();
    expect(withEffect({ layers: { ...page.layers, effect: "rise" } }, "rise")).toBeNull();
    expect(withEffect(page, undefined)).toBeNull();
  });
  it("the cover counts as the hero; a song outside an EP needs no track; no page at all says so", () => {
    const solo = { ...full, release: "", track: undefined };
    const items = liveChecklist(solo, null);
    expect(items.find((i) => i.id === "hero")?.done).toBe(true);
    expect(items.find((i) => i.id === "movingCover")?.done).toBe(false); // the cover alone is not the moving cover
    expect(liveChecklist(solo, { layers: { back: "/a.webp", front: "/b.webp" } }).find((i) => i.id === "movingCover")?.done).toBe(true);
    expect(items.some((i) => i.id === "track")).toBe(false);
    expect(liveChecklist(null, null).map((i) => i.id)).toEqual(["page"]);
  });
});

describe("the 30-second preview Publish makes", () => {
  const lines = [{ text: "Verse one line", startMs: 10_000 }, { text: "Funny what the mind lets go", startMs: 30_000 }, { text: "This is the music of my life", startMs: 48_060 }, { text: "Funny what the mind lets go", startMs: 90_000 }];
  it("starts 0.8 s before the first marked hook line, else the first line sung twice", () => {
    expect(previewPlan(lines, "Verse one line\n\n* This is the music of my life", "Life Lyrics")!.start).toBe(47.3);
    expect(previewPlan(lines, "Verse one line", "Life Lyrics")!.start).toBe(29.2);
    expect(previewPlan([], "x", "A")).toBeNull();
    expect(previewPlan(lines, "", "Life Lyrics")!.lrc.split("\n").slice(0, 2)).toEqual(["[ar:Life Lyrics]", "[00:10.00]Verse one line"]);
  });
  it("is sent once, when the page has none (a hand-made one stays)", () => {
    const input = { title: "A", artist: "Life Lyrics", preview: { song: { path: "/s.wav", hash: "h" }, start: 47.3, lrc: "[ar:x]\n" } };
    const plan = planSiteSong(input, { title: "A", slug: "a" }, () => false);
    expect(plan.media.map((m) => `${m.kind}:${m.dest}`)).toEqual(["preview:public/media/previews/a.mp3", "text:public/media/lyrics/a.lrc"]);
    expect(plan.song.previewStart).toBe(47.3);
    const kept = planSiteSong(input, { title: "A", slug: "a", preview: "/media/previews/a.mp3", syncedLyrics: "/media/lyrics/a.lrc" }, () => true);
    expect(kept.media).toEqual([]);
  });
});

describe("liveChecklist: saved in the app, not on the live page yet (13 Dec 2026)", () => {
  it("marks a link the app has as pending, with a Publish hint", () => {
    const site = { title: "Love Is A Good Thing", links: { spotify: "https://open.spotify.com/track/abc", apple: "", youtube: "" } };
    const items = liveChecklist(site, null, { links: [{ service: "youtube", url: "https://www.youtube.com/watch?v=x1" }] });
    const yt = items.find((i) => i.id === "youtube")!;
    expect(yt.done).toBe(false);
    expect(yt.pending).toBe(true);
    expect(yt.hint).toMatch(/click Publish/);
    expect(items.find((i) => i.id === "apple")!.pending).toBeUndefined();
  });
});

describe("the moving cover's effect goes with Publish (16 Dec 2026)", () => {
  it("the EP's chosen effect goes into its release file in the same commit; the song's own effect into its page", async () => {
    const rel = { title: "Perfect Day", match: "Perfect Day", layers: { back: "/media/layers/pd/room.webp", front: "/media/layers/pd/bride.webp", titleFront: true } };
    const gh = fakeGitHub({ "content/releases/perfect-day-ep.json": JSON.stringify(rel, null, 2) + "\n" });
    try {
      expect(chosenCoverEffect(ws, { ep: "Perfect Day" })).toBeUndefined();
      setCoverEffect(ws, { ep: "Perfect Day" }, "see-through");
      expect(() => setCoverEffect(ws, { ep: "Perfect Day" }, "spin")).toThrow(/Unknown effect/);
      const r = await publishToWebsite(ws, id, { decided: true }, { env, fetch: gh.fetch, media, timed: yes });
      expect(r.status).toBe("published");
      const sent = JSON.parse(gh.state.file("content/releases/perfect-day-ep.json")!);
      expect(sent.layers).toEqual({ ...rel.layers, effect: "see-through" }); // titleFront kept: the site reads effect first
      expect(gh.state.calls.filter((c) => c.startsWith("PATCH")).length).toBe(1); // one commit
      // The song's own layers: its own effect, on its page.
      const page = JSON.parse(gh.state.file("content/songs/wedding-day.json")!);
      gh.state.edit("content/songs/wedding-day.json", JSON.stringify({ ...page, layers: { back: "/b.webp", front: "/f.webp" } }, null, 2) + "\n");
      setCoverEffect(ws, { id }, "sky");
      expect((await publishToWebsite(ws, id, { decided: true }, { env, fetch: gh.fetch, media, timed: yes })).status).toBe("published");
      expect(JSON.parse(gh.state.file("content/songs/wedding-day.json")!).layers.effect).toBe("sky");
    } finally {
      writeEp(ws, "Perfect Day", { coverEffect: undefined });
      writeWebsiteFile(ws, id, { coverEffect: undefined });
    }
  });
});
