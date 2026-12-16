// Publish to website (8 Dec 2026): Publish (the song page's 5th stage) sends one song to the artist's website.
// It reads the song (title, EP, lyrics, links, cover, the chosen YouTube thumbnail / Reels cover / Canvas), reads
// the site's own copy of that song from GitHub, fills only the site's EMPTY fields (src/website.ts planSiteSong),
// makes the web-sized media with FFmpeg and commits it all to the site's repo in ONE commit through the GitHub API.
// Netlify then rebuilds the site by itself (about a minute).
// Publish is the song page's 5th stage: a checklist (cover, lyrics, Spotify link, a video; recommended Apple Music and
// YouTube links; optional story and behind the scenes) and the button.
// Settings (D:\videomaker\.env, never sent anywhere but GitHub, never committed):
//   WEBSITE_GITHUB_TOKEN  a fine-grained GitHub token: only the website repo, Contents read and write
//   WEBSITE_REPO          default laipaul/life-lyrics-website
//   WEBSITE_BRANCH        default main
//   WEBSITE_URL           default https://lifelyricsmusic.com
//   WEBSITE_ARTIST        default Life Lyrics (songs of another artist are not sent)
// Nothing else in the song folder is changed; the story texts, what was sent and the last publish: .studio\website.json.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

import { absPath, ffmpegBin, openWorkspace, project as projectTable, type Workspace } from "@lyric/db";
import { eq } from "drizzle-orm";

import { chosenCoverEffect, withEffect } from "./cover-effect";
import { describeChanges, liveChecklist, missingRequired, movingCoverOf, type MovingCover, noLastSent, planSiteSong, previewPlan, publishChecklist, siteJson, slugify, type CheckItem, type LiveItem, type LiveSiteSong, type Conflict, type LastSent, type MediaFile, type MediaJob, type SiteSong, type SongForSite } from "../website";
import { songRuns, type VideoInfo } from "./exports";
import { storedLineWords } from "./lyrics-view";
import { readRecipe } from "./recipe";
import { CANVAS_FILE, singleCoverFile, songPathsById } from "./song-folder";

const run = promisify(execFile);

export type WebsiteConfig = { token: string | null; repo: string; branch: string; url: string; artist: string };

export function websiteConfig(env: NodeJS.ProcessEnv = process.env): WebsiteConfig {
  const v = (k: string) => env[k]?.trim() || "";
  return {
    token: v("WEBSITE_GITHUB_TOKEN") || null,
    repo: v("WEBSITE_REPO") || "laipaul/life-lyrics-website",
    branch: v("WEBSITE_BRANCH") || "main",
    url: (v("WEBSITE_URL") || "https://lifelyricsmusic.com").replace(/\/+$/, ""),
    artist: v("WEBSITE_ARTIST") || "Life Lyrics",
  };
}

// The video to take a picture or loop from: the newest approved one of the platform, else the newest kept one
// (not discarded, not a try of another look).
export function chosenVideo(videos: readonly VideoInfo[]): VideoInfo | null {
  const own = videos.filter((v) => !v.try && v.mark.status !== "discarded").sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return own.find((v) => v.mark.status === "approved") ?? own[0] ?? null;
}

// The song's website file (.studio\website.json): the story and behind the scenes written in Publish, what the app
// sent last time (to tell its own values from what was changed on the website) and the last publish.
export type WebsiteFile = {
  story?: string;
  // Stories (12 Dec 2026, node/stories.ts): the one-sentence inspiration, the story's status, a hash of what Send to
  // website last sent, and the site pages found for this song (null: not looked yet).
  inspiration?: string;
  storyStatus?: string;
  storySent?: string;
  sitePages?: string[];
  storyJen?: { mode: "suggest" | "critique"; at: string; model: string; text: string }; // Ask Jen's last answer in Stories
  behindTheScenes?: string;
  coverEffect?: string; // the moving-cover effect chosen in Publish for the song's own layers (node/cover-effect.ts)
  sent?: LastSent;
  last?: { at: string; summary: string; commitUrl: string | null; pageUrl: string };
};
const NOTE_FILE = "website.json";

function websiteFilePath(ws: Workspace, projectId: string): string | null {
  const paths = songPathsById(ws, projectId);
  return paths.legacy ? null : path.join(paths.root, ".studio", NOTE_FILE);
}
export function readWebsiteFile(ws: Workspace, projectId: string): WebsiteFile {
  const f = websiteFilePath(ws, projectId);
  try {
    return f && existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")) as WebsiteFile) : {};
  } catch {
    return {};
  }
}
export function writeWebsiteFile(ws: Workspace, projectId: string, change: Partial<WebsiteFile>): WebsiteFile {
  const f = websiteFilePath(ws, projectId);
  if (!f) throw new Error("This song has no folder yet: run the migration first (pnpm songs:migrate).");
  const next = { ...readWebsiteFile(ws, projectId), ...change };
  mkdirSync(path.dirname(f), { recursive: true });
  writeFileSync(f, JSON.stringify(next, null, 2) + "\n");
  return next;
}

// Publish → The story / Behind the scenes: saved as they are typed (at most 20,000 characters each).
export function setWebsiteTexts(ws: Workspace, projectId: string, raw: { story?: unknown; behindTheScenes?: unknown }): { story: string; behindTheScenes: string } {
  const clean = (v: unknown) => (typeof v === "string" ? v.replace(/\r/g, "").slice(0, 20000) : undefined);
  const change: Partial<WebsiteFile> = {};
  if (clean(raw.story) !== undefined) change.story = clean(raw.story);
  if (clean(raw.behindTheScenes) !== undefined) change.behindTheScenes = clean(raw.behindTheScenes);
  const f = writeWebsiteFile(ws, projectId, change);
  return { story: f.story ?? "", behindTheScenes: f.behindTheScenes ?? "" };
}

const fileHash = (file: string) => createHash("sha1").update(readFileSync(file)).digest("hex").slice(0, 16);
const media = (file: string | null | undefined): MediaFile | null => (file && existsSync(file) ? { path: file, hash: fileHash(file) } : null);

// What the app has for the song (local files).
export function songForSite(ws: Workspace, projectId: string): SongForSite & { slug: string } {
  const p = ws.db.select().from(projectTable).where(eq(projectTable.id, projectId)).get();
  if (!p) throw new Error(`Song not found: ${projectId}`);
  const paths = songPathsById(ws, projectId);
  const recipe = paths.recipe ? readRecipe(paths.recipe) : {};
  const lyrics = !paths.instrumental && existsSync(paths.lyricsTxt) ? readFileSync(paths.lyricsTxt, "utf8") : null;
  const byPlatform = new Map<string, VideoInfo[]>();
  try {
    for (const r of songRuns(ws, projectId)) for (const pl of r.platforms) byPlatform.set(pl.name, [...(byPlatform.get(pl.name) ?? []), ...pl.videos]);
  } catch {
    // no videos yet
  }
  const rel = (r: string | null | undefined) => (r ? absPath(ws, r) : null);
  const yt = chosenVideo(byPlatform.get("youtube") ?? []);
  const reel = chosenVideo(byPlatform.get("reels") ?? []);
  const canvas = chosenVideo(byPlatform.get("canvas") ?? []);
  // Paul's own Canvas (made outside the app), put in the song folder as canvas.mp4: it wins over one made in Make (14 Dec 2026).
  const ownCanvas = paths.legacy ? null : path.join(paths.root, CANVAS_FILE);
  const texts = readWebsiteFile(ws, projectId);
  return {
    title: p.title,
    artist: p.artist,
    slug: slugify(p.title),
    instrumental: paths.instrumental,
    ep: recipe.ep || undefined,
    released: recipe.released || undefined,
    track: recipe.track || undefined,
    lyrics,
    links: recipe.links ?? [],
    story: texts.story ?? "",
    behindTheScenes: texts.behindTheScenes ?? "",
    cover: media(paths.cover),
    singleCover: paths.legacy ? null : media(singleCoverFile(paths.root)),
    youtubeThumb: media(rel(yt?.thumbnail)),
    reelCover: media(rel(reel?.cover)),
    canvas: media(ownCanvas) ?? media(rel(canvas?.mp4)),
    hasYoutubeVideo: !!yt,
    hasReelsVideo: !!reel,
    hasVocalStem: !!paths.vocals && existsSync(paths.vocals),
  };
}

// What Publish sends: the song as above, with its 30-second preview and the lyrics that light up (12 Dec 2026).
export async function songForPublish(ws: Workspace, projectId: string): Promise<SongForSite & { slug: string }> {
  const s = songForSite(ws, projectId);
  const paths = songPathsById(ws, projectId);
  const song = media(paths.audio);
  if (!song || !s.lyrics || s.instrumental) return s;
  const lines = await storedLineWords(ws, projectId);
  const plan = lines ? previewPlan(lines, s.lyrics, s.artist) : null;
  return plan ? { ...s, preview: { song, ...plan } } : s;
}

// ---- GitHub (REST, the token from .env) ------------------------------------------------------------------------

type Fetch = typeof fetch;

export function github(token: string, repo: string, f: Fetch = (...a) => globalThis.fetch(...a)) {
  const call = async <T>(method: string, route: string, body?: unknown): Promise<T> => {
    const r = await f(`https://api.github.com/repos/${repo}${route}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "lyric-studio",
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!r.ok) {
      const text = await r.text().catch(() => "");
      const err = new Error(githubProblem(r.status, repo, text)) as Error & { status?: number };
      err.status = r.status;
      throw err;
    }
    return (await r.json()) as T;
  };
  return { call };
}

export function githubProblem(status: number, repo: string, text = ""): string {
  if (status === 401) return "GitHub refused the token: it is wrong or has expired. Make a new one (see the steps under the button) and put it in D:\\videomaker\\.env as WEBSITE_GITHUB_TOKEN, then restart Lyric Studio.";
  if (status === 404) return `The token cannot see ${repo}: on GitHub open the token (Settings → Developer settings → Fine-grained tokens), set Repository access to "Only select repositories" with ${repo.split("/").pop()} (Resource owner ${repo.split("/")[0]}) and Contents to "Read and write", save, then try again (no restart needed).`;
  if (status === 403) return `The token cannot write to ${repo}: give it Contents "Read and write" on that repository (GitHub → Settings → Developer settings → Fine-grained tokens), then try again.`;
  return `GitHub answered ${status}${text ? `: ${text.slice(0, 200)}` : ""}`;
}

// ---- media ----------------------------------------------------------------------------------------------------

// Web-sized copies (the same settings as the website's importer). A failed image is sent as it is.
export async function makeMedia(job: MediaJob, dir: string): Promise<Buffer> {
  const out = path.join(dir, path.basename(job.dest));
  if (job.kind === "text") return Buffer.from(job.text ?? "", "utf8");
  if (job.kind === "preview") {
    // A copy of 30 s of the song for the page's player (the song file itself is only read): 0.3 s fade in, 1.5 s fade out.
    await run(ffmpegBin(), ["-v", "error", "-y", "-ss", String(job.start ?? 0), "-t", "30", "-i", job.src, "-af", "afade=t=in:d=0.3,afade=t=out:st=28.5:d=1.5", "-ac", "2", "-ar", "44100", "-b:a", "96k", out], { windowsHide: true });
    return readFileSync(out);
  }
  if (job.kind === "image") {
    try {
      await run(ffmpegBin(), ["-v", "error", "-y", "-i", job.src, "-vf", `scale='min(${job.width},iw)':-2`, "-q:v", "3", out], { windowsHide: true });
      return readFileSync(out);
    } catch {
      return readFileSync(job.src);
    }
  }
  await run(ffmpegBin(), ["-v", "error", "-y", "-i", job.src, "-an", "-vf", `scale=${job.width}:-2`, "-c:v", "libx264", "-crf", "27", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out], { windowsHide: true });
  return readFileSync(out);
}

// ---- publish ----------------------------------------------------------------------------------------------------

export type PublishResult =
  | { status: "published" | "up-to-date"; slug: string; changes: string[]; summary: string; pageUrl: string; commitUrl: string | null; kept: string[] }
  | { status: "needs-choice"; slug: string; conflicts: Conflict[]; pageUrl: string }
  | { status: "not-ready"; missing: string[] };

type Ref = { object: { sha: string } };
type Commit = { sha: string; tree: { sha: string }; html_url?: string };
type Tree = { tree: { path: string; type: string; sha: string }[]; truncated?: boolean };

export type PublishDeps = { fetch?: Fetch; media?: (job: MediaJob, dir: string) => Promise<Buffer>; env?: NodeJS.ProcessEnv; now?: () => Date; timed?: LyricsTimed };
// decided: Paul has seen the conflicts; `replace` lists the ones to replace with the app's value (the others keep the website's).
export type PublishChoice = { decided?: boolean; replace?: string[] };

export async function publishToWebsite(ws: Workspace, projectId: string, choice: PublishChoice = {}, deps: PublishDeps = {}): Promise<PublishResult> {
  const cfg = websiteConfig(deps.env);
  if (!cfg.token) throw new Error("No WEBSITE_GITHUB_TOKEN in D:\\videomaker\\.env yet: nothing was sent. Add it (see the steps in Publish), then restart Lyric Studio.");
  const published = await songForPublish(ws, projectId);
  const song = published.instrumental || !published.lyrics ? published : { ...published, lyricsSynced: !!published.preview || (await (deps.timed ?? lyricsTimed)(ws, projectId)) };
  if (song.artist !== cfg.artist) throw new Error(`This song is by ${song.artist}: the website is ${cfg.artist}'s, so it is not sent.`);
  const missing = missingRequired(publishChecklist(song)).map((i) => i.label);
  if (missing.length) return { status: "not-ready", missing };
  const gh = github(cfg.token, cfg.repo, deps.fetch);
  const makeFile = deps.media ?? makeMedia;
  const replace = new Set(choice.replace ?? []);
  const lastSent = readWebsiteFile(ws, projectId).sent ?? noLastSent();
  const tmp = mkdtempSync(path.join(os.tmpdir(), "lyric-website-"));
  try {
    // Twice at most: if the site changed while we were sending (a save in the website's admin), start again from it.
    for (let attempt = 1; ; attempt++) {
      const head = await gh.call<Ref>("GET", `/git/ref/heads/${encodeURIComponent(cfg.branch)}`);
      const base = await gh.call<Commit>("GET", `/git/commits/${head.object.sha}`);
      const tree = await gh.call<Tree>("GET", `/git/trees/${base.tree.sha}?recursive=1`);
      const onSite = new Set(tree.tree.filter((t) => t.type === "blob").map((t) => t.path));
      const file = `content/songs/${song.slug}.json`;
      const entry = tree.tree.find((t) => t.path === file);
      let existing: SiteSong | null = null;
      let existingText = "";
      if (entry) {
        const blob = await gh.call<{ content: string; encoding: string }>("GET", `/git/blobs/${entry.sha}`);
        existingText = Buffer.from(blob.content, blob.encoding === "base64" ? "base64" : "utf8").toString("utf8");
        existing = JSON.parse(existingText) as SiteSong;
      }
      const plan = planSiteSong(song, existing, (p) => onSite.has(p), lastSent, replace);
      // The moving cover's effect chosen here (16 Dec 2026): the song's own layers on its page, the EP's in its release.
      const ownEffect = withEffect(plan.song, chosenCoverEffect(ws, { id: projectId }));
      if (ownEffect) { plan.song = ownEffect; plan.changes.push("moving cover effect"); }
      const epName = (typeof plan.song.release === "string" ? plan.song.release.trim() : "") || (song.ep ?? "").trim();
      const epEffect = epName ? chosenCoverEffect(ws, { ep: (song.ep ?? "").trim() || epName }) : undefined;
      let releaseOut: { path: string; text: string } | null = null;
      if (epEffect) {
        const blobText = async (p: string) => {
          const e = tree.tree.find((t) => t.path === p);
          if (!e) return null;
          const b = await gh.call<{ content: string; encoding: string }>("GET", `/git/blobs/${e.sha}`);
          try { return JSON.parse(Buffer.from(b.content, b.encoding === "base64" ? "base64" : "utf8").toString("utf8")) as Record<string, unknown>; } catch { return null; }
        };
        const fits = (r: Record<string, unknown> | null) => !!r && String(r.match ?? r.title ?? "").trim().toLowerCase() === epName.toLowerCase();
        const first = `content/releases/${slugify(epName)}.json`;
        let relPath: string | null = null;
        let rel = await blobText(first);
        if (fits(rel)) relPath = first;
        else for (const t of tree.tree.filter((x) => x.type === "blob" && x.path.startsWith("content/releases/") && x.path.endsWith(".json") && x.path !== first)) {
          rel = await blobText(t.path);
          if (fits(rel)) { relPath = t.path; break; }
        }
        const next = relPath && rel ? withEffect(rel, epEffect) : null;
        if (relPath && next) { releaseOut = { path: relPath, text: JSON.stringify(next, null, 2) + "\n" }; plan.changes.push("the EP's moving cover effect"); }
      }
      const pageUrl = `${cfg.url}/songs/${plan.slug}/`;
      if (plan.conflicts.length && !choice.decided) return { status: "needs-choice", slug: plan.slug, conflicts: plan.conflicts, pageUrl };
      const kept = plan.conflicts.map((c) => c.label);
      const text = siteJson(plan.song);
      if (existing && text === existingText && !plan.media.length && !releaseOut) {
        writeWebsiteFile(ws, projectId, { sent: plan.sent });
        return { status: "up-to-date", slug: plan.slug, changes: [], kept, summary: `Already up to date: the site has everything this song has here${kept.length ? ` (the website's own ${kept.join(", ")} kept)` : ""}.`, pageUrl, commitUrl: null };
      }
      const entries: { path: string; mode: "100644"; type: "blob"; sha: string }[] = [];
      for (const job of plan.media) {
        const data = await makeFile(job, tmp);
        const b = await gh.call<{ sha: string }>("POST", "/git/blobs", { content: data.toString("base64"), encoding: "base64" });
        entries.push({ path: job.dest, mode: "100644", type: "blob", sha: b.sha });
      }
      const jb = await gh.call<{ sha: string }>("POST", "/git/blobs", { content: Buffer.from(text, "utf8").toString("base64"), encoding: "base64" });
      entries.push({ path: plan.file, mode: "100644", type: "blob", sha: jb.sha });
      if (releaseOut) {
        const rb = await gh.call<{ sha: string }>("POST", "/git/blobs", { content: Buffer.from(releaseOut.text, "utf8").toString("base64"), encoding: "base64" });
        entries.push({ path: releaseOut.path, mode: "100644", type: "blob", sha: rb.sha });
      }
      const newTree = await gh.call<{ sha: string }>("POST", "/git/trees", { base_tree: base.tree.sha, tree: entries });
      const what = describeChanges(plan.changes, plan.isNew);
      const commit = await gh.call<Commit>("POST", "/git/commits", { message: `Lyric Studio: publish ${song.title} (${what})`, tree: newTree.sha, parents: [head.object.sha] });
      try {
        await gh.call("PATCH", `/git/refs/heads/${encodeURIComponent(cfg.branch)}`, { sha: commit.sha, force: false });
      } catch (e) {
        if ((e as { status?: number }).status === 422 && attempt < 2) continue; // the site moved on meanwhile: redo on top of it
        throw e;
      }
      const commitUrl = commit.html_url ?? `https://github.com/${cfg.repo}/commit/${commit.sha}`;
      const summary = `Sent ${what}${kept.length ? `; kept the website's own ${kept.join(", ")}` : ""}. It goes live once the website is built (usually 1 to 3 minutes).`;
      writeWebsiteFile(ws, projectId, { sent: plan.sent, last: { at: (deps.now?.() ?? new Date()).toISOString(), summary, commitUrl, pageUrl } });
      // Bouquet clips (15 Dec 2026): the song's bouquet lines get their beat-cut clips, in the background (its own
      // commit; a song without bouquet lines: nothing). Not in tests (they pass their own fetch).
      if (!deps.fetch) {
        const dir = ws.dir;
        void import("./bouquet-clips").then(async (m) => {
          const own = openWorkspace(dir);
          try {
            await m.makeBouquetClips(own, [plan.slug]);
          } finally {
            own.close();
          }
        }).catch((e: unknown) => console.warn(`Bouquet clips for ${plan.slug} were not made: ${(e as Error).message}`));
      }
      return { status: "published", slug: plan.slug, changes: plan.changes, kept, summary, pageUrl, commitUrl };
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

// ---- Which songs are on the website (12 Dec 2026, Paul: a "Website" chip on the Library cards) -----------------
// The site's public sitemap lists every song page (/songs/<slug>/). Read at most every 10 minutes (kept in memory
// and in workspace\.cache\site-songs.json, so a Library without internet still shows the last known state); a
// song counts as on the website when its slug (from the title) is there, or Publish sent its page.
const SITE_SONGS_TTL = 10 * 60_000;
let siteSongsMemo: { at: number; slugs: string[] } | null = null;

export async function siteSongSlugs(ws: Workspace, deps: { fetch?: Fetch; env?: NodeJS.ProcessEnv; now?: () => number } = {}): Promise<Set<string> | null> {
  const now = deps.now?.() ?? Date.now();
  const cacheFile = path.join(ws.dir, ".cache", "site-songs.json");
  if (!siteSongsMemo && existsSync(cacheFile)) {
    try {
      siteSongsMemo = JSON.parse(readFileSync(cacheFile, "utf8")) as { at: number; slugs: string[] };
    } catch {
      siteSongsMemo = null;
    }
  }
  if (siteSongsMemo && now - siteSongsMemo.at < SITE_SONGS_TTL) return new Set(siteSongsMemo.slugs);
  try {
    const f = deps.fetch ?? ((...a: Parameters<Fetch>) => globalThis.fetch(...a));
    const r = await f(`${websiteConfig(deps.env).url}/sitemap.xml`, { signal: AbortSignal.timeout(4000) });
    if (!r.ok) throw new Error(String(r.status));
    const slugs = [...new Set([...(await r.text()).matchAll(/\/songs\/([a-z0-9-]+)\//g)].map((m) => m[1]))];
    siteSongsMemo = { at: now, slugs };
    mkdirSync(path.dirname(cacheFile), { recursive: true });
    writeFileSync(cacheFile, JSON.stringify(siteSongsMemo));
  } catch {
    // offline: the last known list, if any
  }
  return siteSongsMemo ? new Set(siteSongsMemo.slugs) : null;
}

// Each song of the website's artist: its page URL when it is on the website, else null. Songs of other artists are left out.
export function onWebsite(ws: Workspace, songs: readonly { id: string; title: string; artist: string }[], slugs: Set<string> | null, env: NodeJS.ProcessEnv = process.env): Record<string, string | null> {
  const cfg = websiteConfig(env);
  const out: Record<string, string | null> = {};
  for (const s of songs) {
    if (s.artist !== cfg.artist) continue;
    const slug = slugify(s.title);
    const sent = readWebsiteFile(ws, s.id).last?.pageUrl ?? null;
    out[s.id] = slugs?.has(slug) ? `${cfg.url}/songs/${slug}/` : sent;
  }
  return out;
}

// Songs sent to the website in the last half hour (15 Dec 2026, Paul): the Library's Website chip shows "Going live"
// until the deployed site has them (node/site-live.ts), red if it did not update.
export type RecentSend = { at: string; commitUrl: string; pageUrl: string };
export function recentlySent(ws: Workspace, ids: readonly string[], now: Date = new Date()): Record<string, RecentSend> {
  const out: Record<string, RecentSend> = {};
  for (const id of ids) {
    const last = readWebsiteFile(ws, id).last;
    if (last?.commitUrl && now.getTime() - new Date(last.at).getTime() < 30 * 60_000) out[id] = { at: last.at, commitUrl: last.commitUrl, pageUrl: last.pageUrl };
  }
  return out;
}

// ---- Ready for the website: the live page's checklist (12 Dec 2026) --------------------------------------------
// Reads the site's own copy of the song and of its release from GitHub (read only, the same token), so Publish can
// tick what the live page has. Nothing is written anywhere.
export type LiveCheck = { status: "checked"; pageUrl: string; items: LiveItem[]; missing: number; movingCover: MovingCover | null } | { status: "no-token" | "other-artist" };

export async function checkLivePage(ws: Workspace, projectId: string, deps: { fetch?: Fetch; env?: NodeJS.ProcessEnv } = {}): Promise<LiveCheck> {
  const cfg = websiteConfig(deps.env);
  if (!cfg.token) return { status: "no-token" };
  const song = songForSite(ws, projectId);
  if (song.artist !== cfg.artist) return { status: "other-artist" };
  const gh = github(cfg.token, cfg.repo, deps.fetch);
  const read = async <T>(file: string): Promise<T | null> => {
    try {
      const r = await gh.call<{ content: string; encoding: string }>("GET", `/contents/${file}?ref=${encodeURIComponent(cfg.branch)}`);
      return JSON.parse(Buffer.from(r.content, r.encoding === "base64" ? "base64" : "utf8").toString("utf8")) as T;
    } catch (e) {
      if ((e as { status?: number }).status === 404) return null;
      throw e;
    }
  };
  const site = await read<LiveSiteSong>(`content/songs/${song.slug}.json`);
  // The release: the page's own, else the song's EP in the app (its EP page may exist before the song's page does).
  const relName = (typeof site?.release === "string" ? site.release.trim() : "") || (song.ep ?? "").trim();
  // The site joins a song to its release by the release's "match" (e.g. "Perfect Day (The Wedding EP)" is perfect-day.json).
  type Rel = { layers?: unknown; match?: string; title?: string };
  const fits = (r: Rel | null) => !!r && (r.match ?? r.title ?? "").trim().toLowerCase() === relName.toLowerCase();
  let release = relName ? await read<Rel>(`content/releases/${slugify(relName)}.json`) : null;
  if (relName && !fits(release)) {
    const list = await gh.call<{ name: string; path: string }[]>("GET", `/contents/content/releases?ref=${encodeURIComponent(cfg.branch)}`).catch(() => []);
    let found: Rel | null = null;
    for (const f of list.filter((x) => x.name.endsWith(".json"))) {
      const r = await read<Rel>(f.path);
      if (fits(r)) { found = r; break; }
    }
    release = found ?? release;
  }
  const items = liveChecklist(site, release, song);
  return { status: "checked", pageUrl: `${cfg.url}/songs/${song.slug}/`, items, missing: items.filter((i) => !i.done).length, movingCover: movingCoverOf(site, release, cfg.url, song.title, { song: chosenCoverEffect(ws, { id: projectId }), ep: song.ep?.trim() ? chosenCoverEffect(ws, { ep: song.ep }) : undefined }) };
}

// ---- what Publish shows (local only: no network) --------------------------------------------------------------

export type WebsiteView = {
  ready: boolean; // a token is set
  forThisArtist: boolean;
  artist: string;
  siteUrl: string;
  pageUrl: string;
  repo: string;
  checklist: CheckItem[];
  canvas: string | null; // workspace-relative: the Canvas Publish sends (Paul's own canvas.mp4, else Make's), shown beside the video check
  canPublish: boolean; // every required item is done
  story: string;
  behindTheScenes: string;
  last: { at: string; summary: string; commitUrl: string | null } | null;
};

// Are the song's lyrics timed (Prepare → Lyrics Sync)? A stored alignment for its current lyrics; read only, never aligns.
export type LyricsTimed = (ws: Workspace, projectId: string) => Promise<boolean>;
export const lyricsTimed: LyricsTimed = async (ws, projectId) => !!(await storedLineWords(ws, projectId))?.length;

export async function websiteView(ws: Workspace, projectId: string, env: NodeJS.ProcessEnv = process.env, timed: LyricsTimed = lyricsTimed): Promise<WebsiteView> {
  const cfg = websiteConfig(env);
  const plain = songForSite(ws, projectId);
  const s = plain.instrumental || !plain.lyrics ? plain : { ...plain, lyricsSynced: await timed(ws, projectId) };
  const checklist = publishChecklist(s);
  const f = readWebsiteFile(ws, projectId);
  return {
    ready: !!cfg.token,
    forThisArtist: s.artist === cfg.artist,
    artist: cfg.artist,
    siteUrl: cfg.url,
    pageUrl: `${cfg.url}/songs/${s.slug}/`,
    repo: cfg.repo,
    checklist,
    canvas: s.canvas ? path.relative(ws.dir, s.canvas.path).split(path.sep).join("/") : null,
    canPublish: !missingRequired(checklist).length,
    story: f.story ?? "",
    behindTheScenes: f.behindTheScenes ?? "",
    last: f.last ? { at: f.last.at, summary: f.last.summary, commitUrl: f.last.commitUrl ?? null } : null,
  };
}

// The Publish stage's line on the rail.
export function publishStatus(view: Pick<WebsiteView, "forThisArtist" | "checklist" | "last" | "artist">): { text: string; tone: "done" | "todo" | "muted" } {
  if (!view.forThisArtist) return { text: `The website is ${view.artist}'s`, tone: "muted" };
  const missing = missingRequired(view.checklist).length;
  if (missing) return { text: `${missing} to do`, tone: "todo" };
  if (view.last) return { text: `Published ${new Date(view.last.at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`, tone: "done" };
  return { text: "Ready to publish", tone: "todo" };
}
