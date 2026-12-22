// Sync Reels (22 Dec 2026, Paul: "There are many songs without any reels but they still appear on my website as reels.
// Advise a cleanup and sync", then "go"): every song page on the website shows exactly the Reels whose Instagram link
// the song has in Lyric Studio (Song Details → Links), in that order. A Reel shown with the song's cover gets a picture
// of its own: a frame of the song's Reel video (the song folder's reels\, else the Reels in its Master folder, oldest
// first, one per link). Preview first, then one commit to the website. Songs on the site that Lyric Studio does not
// have are left alone.
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { ffmpegBin, project as projectTable, type Workspace } from "@lyric/db";

import { matchesSong } from "../stories";
import { reelId, reelLinks, slugify, syncReels, type SiteReel } from "../website";
import { githubSite } from "./bouquets";
import { masterRoot, masterSongFolder } from "./master-copy";
import { readRecipe } from "./recipe";
import { isRemovedSong, songPathsById } from "./song-folder";
import { github, websiteConfig } from "./website";

const SITE_SONGS = "content/songs";
const VIDEO = /\.(mp4|mov)$/i;

type SiteFile = { path: string; slug: string; json: Record<string, unknown> & { title?: string; cover?: string; reels?: SiteReel[] } };
export type ReelSyncRow = {
  title: string; // the song in Lyric Studio
  page: string; // the website page (its slug)
  before: number; // Reels on the page now
  after: number; // Reels after the sync
  added: string[]; // Reel ids added
  removed: number; // Reels taken off (no Lyric Studio link)
  pictures: number; // Reels that get a picture from their video
};
export type ReelSyncResult = { status: "preview" | "sent" | "up-to-date"; rows: ReelSyncRow[]; untouched: string[]; summary: string; commitUrl: string | null };

// The song's Reel videos: its folder's reels\, then the Master folder's videos with "reel" in the name (two levels deep), oldest first.
export function reelVideos(songRoot: string | null, title: string, master = masterRoot()): string[] {
  const list = (dir: string, depth: number, out: string[]) => {
    if (!existsSync(dir)) return out;
    for (const d of readdirSync(dir, { withFileTypes: true })) {
      const f = path.join(dir, d.name);
      if (d.isDirectory() && depth > 0 && !/^(_removed|\.studio)$/i.test(d.name)) list(f, depth - 1, out);
      else if (d.isFile() && VIDEO.test(d.name)) out.push(f);
    }
    return out;
  };
  const byAge = (a: string, b: string) => statSync(a).mtimeMs - statSync(b).mtimeMs || a.localeCompare(b);
  const own = songRoot ? list(path.join(songRoot, "reels"), 0, []).sort(byAge) : [];
  const folder = masterSongFolder(master, title);
  const fromMaster = folder ? list(path.join(master, folder), 2, []).filter((f) => /reel/i.test(path.basename(f)) && !/canvas/i.test(path.basename(f))).sort(byAge) : [];
  return [...own, ...fromMaster.filter((f) => !own.some((o) => path.basename(o) === path.basename(f)))];
}

// A frame of the video as a 720 px wide JPEG (the most typical frame of its first seconds), kept in the cache.
async function frameOf(ws: Workspace, video: string): Promise<Buffer | null> {
  const key = createHash("sha1").update(`${video}|${statSync(video).mtimeMs}`).digest("hex").slice(0, 16);
  const out = path.join(ws.dir, "cache", "reel-frames", `${key}.jpg`);
  if (!existsSync(out)) {
    mkdirSync(path.dirname(out), { recursive: true });
    const ok = await new Promise<boolean>((resolve) =>
      execFile(ffmpegBin(), ["-y", "-v", "error", "-ss", "1", "-i", video, "-vf", "thumbnail=90,scale=720:-2", "-frames:v", "1", "-q:v", "3", out], { windowsHide: true, timeout: 120_000 }, (e) => resolve(!e)),
    );
    if (!ok || !existsSync(out)) return null;
  }
  return readFileSync(out);
}

async function readSongs(site: ReturnType<typeof githubSite>): Promise<SiteFile[]> {
  const out: SiteFile[] = [];
  for (const p of (await site.list(SITE_SONGS)).filter((x) => x.endsWith(".json"))) {
    const b = await site.read(p);
    try {
      if (b) out.push({ path: p, slug: path.basename(p, ".json"), json: JSON.parse(b.toString("utf8")) });
    } catch {
      // a broken file on the site: left alone
    }
  }
  return out;
}

export async function syncSiteReels(ws: Workspace, o: { preview?: boolean } = {}, deps: { env?: NodeJS.ProcessEnv; fetch?: typeof fetch; master?: string } = {}): Promise<ReelSyncResult> {
  const env = deps.env ?? process.env;
  const cfg = websiteConfig(env);
  if (!cfg.token) throw new Error("No WEBSITE_GITHUB_TOKEN in D:\\videomaker\\.env yet (the same token as Publish): nothing was read or sent.");
  const site = githubSite(cfg.token, cfg.repo, cfg.branch, deps.fetch);
  const { head, base } = await site.tree();
  const files = await readSongs(site);
  const songs = ws.db.select().from(projectTable).all().filter((p) => p.artist === cfg.artist && !isRemovedSong(p.folder));
  const rows: ReelSyncRow[] = [];
  const blobs: { path: string; bytes: Buffer }[] = [];
  const matched = new Set<string>();
  for (const p of songs) {
    const pages = files.filter((f) => matchesSong(cfg.artist, p.title, slugify(p.title), f.json, f.slug));
    if (!pages.length) continue;
    const paths = songPathsById(ws, p.id);
    const links = reelLinks(paths.recipe ? (readRecipe(paths.recipe).links ?? []) : []);
    const videos = reelVideos(paths.legacy ? null : paths.root, p.title, deps.master);
    // One song with several pages (a main and an Intimate Version): a Reel already on one of them stays there; a new
    // one goes to the main page (the shortest slug).
    const ids = (pg: SiteFile) => new Set((Array.isArray(pg.json.reels) ? pg.json.reels : []).map((r) => reelId(r.url)).filter(Boolean));
    const main = [...pages].sort((a, b) => a.slug.length - b.slug.length)[0];
    const linksFor = (page: SiteFile) => links.filter((u) => ids(page).has(reelId(u)) || (page === main && !pages.some((pg) => ids(pg).has(reelId(u)))));
    for (const page of pages) {
      matched.add(page.slug);
      const siteReels = Array.isArray(page.json.reels) ? page.json.reels : [];
      const pageLinks = pages.length > 1 ? linksFor(page) : links;
      const want = new Map<string, Buffer>();
      // a picture is only made when the sync would use it (the frame is cut once and cached)
      const pics = new Map<string, string>();
      for (const url of pageLinks) {
        const i = links.indexOf(url);
        const id = reelId(url)!;
        const had = siteReels.find((r) => reelId(r.url) === id);
        const generic = !had?.cover || had.cover === page.json.cover || /^\/media\/covers\//.test(had.cover);
        if (!generic || !videos[i]) continue;
        const bytes = await frameOf(ws, videos[i]);
        if (!bytes) continue;
        const pic = `/media/reels/${page.slug}-${id}-${createHash("sha1").update(bytes).digest("hex").slice(0, 8)}.jpg`;
        pics.set(id, pic);
        want.set(pic, bytes);
      }
      const r = syncReels(siteReels, pageLinks, { songCover: String(page.json.cover ?? ""), title: String(page.json.title ?? p.title), picture: (id) => pics.get(id) ?? null });
      const same = JSON.stringify(r.reels) === JSON.stringify(siteReels);
      if (same) continue;
      rows.push({ title: p.title, page: page.slug, before: siteReels.length, after: r.reels.length, added: r.added, removed: r.removed.length, pictures: r.pictures.length });
      for (const id of r.pictures) blobs.push({ path: `public${pics.get(id)}`, bytes: want.get(pics.get(id)!)! });
      blobs.push({ path: page.path, bytes: Buffer.from(`${JSON.stringify({ ...page.json, reels: r.reels }, null, 2)}\n`, "utf8") });
    }
  }
  const untouched = files.filter((f) => !matched.has(f.slug) && Array.isArray(f.json.reels) && f.json.reels.length).map((f) => String(f.json.title ?? f.slug));
  const tell = (verb: string) => {
    const removed = rows.reduce((n, r) => n + r.removed, 0), pictures = rows.reduce((n, r) => n + r.pictures, 0), added = rows.reduce((n, r) => n + r.added.length, 0);
    return `${verb} ${rows.length} song page${rows.length === 1 ? "" : "s"}: ${removed} Reel${removed === 1 ? "" : "s"} without a Lyric Studio link removed, ${added} added, ${pictures} given a picture from their video.`;
  };
  if (!rows.length) return { status: "up-to-date", rows, untouched, summary: "The website's Reels already match Lyric Studio.", commitUrl: null };
  if (o.preview) return { status: "preview", rows, untouched, summary: tell("Would change"), commitUrl: null };
  const gh = github(cfg.token, cfg.repo, deps.fetch);
  const tree: { path: string; mode: "100644"; type: "blob"; sha: string }[] = [];
  for (const b of blobs) {
    const made = await gh.call<{ sha: string }>("POST", "/git/blobs", { content: b.bytes.toString("base64"), encoding: "base64" });
    tree.push({ path: b.path, mode: "100644", type: "blob", sha: made.sha });
  }
  const newTree = await gh.call<{ sha: string }>("POST", "/git/trees", { base_tree: base, tree });
  const commit = await gh.call<{ sha: string; html_url?: string }>("POST", "/git/commits", { message: `Lyric Studio: Reels synced (${rows.map((r) => r.title).join(", ")})`, tree: newTree.sha, parents: [head] });
  await gh.call("PATCH", `/git/refs/heads/${encodeURIComponent(cfg.branch)}`, { sha: commit.sha, force: false });
  return { status: "sent", rows, untouched, summary: `${tell("Changed")} Live in about two minutes.`, commitUrl: commit.html_url ?? `https://github.com/${cfg.repo}/commit/${commit.sha}` };
}
