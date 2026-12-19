// Releases (Step "Releases + Make all"): a group of songs put out together (an EP, a batch). Each release is
// a small file workspace\releases\<name>.json { name, songs: [song ids], createdAt }; songs are only
// referenced, never moved or changed. Removing a release moves its file to releases\_removed\ (Restore).
// The release grid (songs x platforms, the Library's colours) and "Make all" (one video for every missing
// platform of every song, queued for the worker) are built here. No rendering code is imported.
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { absPath, makeRun, project as projectTable, safeName, type Workspace } from "@lyric/db";

import { cleanDate, cleanLink, cleanMoments, cleanPlaylistLink, collectionJson, collectionText, compilationCoverPath, compilationFile, compilationSlug, type CompilationTrack } from "../compilation";
import { chipState, type ChipState } from "../library-status";
import { AUDIENCES, baseTitleKey, PLAYLIST_SUGGESTIONS, titleKey, type PlaylistAudience } from "../playlist-suggestions";
import { matchesSong } from "../stories";
import { slugify } from "../website";
import { githubSite } from "./bouquets";
import { platformLabels, songCard, type SongCard } from "./library";
import { isRemovedSong } from "./song-folder";
import { songEp } from "./project-settings";
import { enqueueRun, generateOptions } from "./runs";
import { RELEASE_PLATFORMS, songTodo } from "./song-stages";
import { github, makeMedia, websiteConfig } from "./website";

export const RELEASES_DIR = "releases";
const REMOVED = "_removed";

// Since 15 Dec 2026 (Compilations): a cover of its own (a file beside the release file), the Spotify and Apple Music
// album links, the release date, and what was last sent to the website (its slug there and the cover's hash).
export type Release = {
  name: string;
  songs: string[];
  createdAt: string;
  cover?: string; // file name in workspace\releases\ ("<name>.cover.jpg")
  spotify?: string;
  apple?: string;
  released?: string; // YYYY-MM-DD
  kind?: "playlist"; // a Spotify playlist by theme or moment (19 Dec 2026), shown on the Playlists page
  moments?: string[]; // several allowed (Paul's adviser, 19 Dec 2026)
  audience?: PlaylistAudience; // For someone / For myself / both
  intro?: string;
  launch?: boolean; // one of the five suggested to launch first
  website?: { slug: string; coverHash?: string; at?: string; commitUrl?: string; pageUrl?: string };
};
export type ReleaseCell = { platform: string; state: ChipState | "unused"; videos: number; approved: number };
export type ReleaseRow = { id: string; title: string; cover: string | null; cells: ReleaseCell[] };
export type ReleaseView = Omit<Release, "cover"> & {
  platforms: { name: string; label: string }[]; // the grid's columns: every platform a song of the release uses
  rows: ReleaseRow[];
  missingSongs: string[]; // ids no longer in the Library
  ready: number; // cells approved
  total: number; // cells the songs use
  cover: string | null; // its own cover, else the first song's cover (a workspace path for /api/files)
  ownCover: boolean;
};

const dir = (ws: Workspace) => absPath(ws, RELEASES_DIR);
const fileOf = (ws: Workspace, name: string) => path.join(dir(ws), `${name}.json`);

function cleanName(name: string): string {
  const clean = safeName(name.trim());
  if (!name.trim() || !clean || clean.startsWith(".") || clean === REMOVED) throw new Error("Give the release a name (e.g. the EP's title).");
  return clean;
}

function read(file: string): Release | null {
  try {
    const r = JSON.parse(readFileSync(file, "utf8")) as Partial<Release>;
    // The first playlists (19 Dec 2026) had one "moment".
    const old = (r as { moment?: unknown }).moment;
    if (!r.moments && typeof old === "string" && old) r.moments = cleanMoments(old);
    delete (r as { moment?: unknown }).moment;
    return { ...r, name: String(r.name ?? path.basename(file, ".json")), songs: Array.isArray(r.songs) ? r.songs.map(String) : [], createdAt: String(r.createdAt ?? "") };
  } catch {
    return null;
  }
}
const write = (ws: Workspace, r: Release) => {
  mkdirSync(dir(ws), { recursive: true });
  writeFileSync(fileOf(ws, r.name), `${JSON.stringify(r, null, 2)}\n`);
};

export function listReleases(ws: Workspace): Release[] {
  if (!existsSync(dir(ws))) return [];
  return readdirSync(dir(ws))
    .filter((f) => f.endsWith(".json"))
    .map((f) => read(path.join(dir(ws), f)))
    .filter((r): r is Release => !!r)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getRelease(ws: Workspace, name: string): Release {
  const r = existsSync(fileOf(ws, name)) ? read(fileOf(ws, name)) : null;
  if (!r) throw new Error(`No release "${name}".`);
  return r;
}

const knownIds = (ws: Workspace) => new Set(ws.db.select({ id: projectTable.id }).from(projectTable).all().map((p) => p.id));

// Compilations and playlists share one folder (and so one list of names).
const taken = (ws: Workspace, clean: string, except?: string) => {
  const same = listReleases(ws).find((x) => x.name !== except && x.name.toLowerCase() === clean.toLowerCase());
  if (same) throw new Error(`A ${same.kind === "playlist" ? "playlist" : "compilation"} “${same.name}” already exists: pick another name.`);
};

export function createRelease(ws: Workspace, name: string, songs: string[], now = new Date(), kind?: "playlist"): Release {
  const clean = cleanName(name);
  taken(ws, clean);
  const ids = knownIds(ws);
  const r: Release = { name: clean, songs: [...new Set(songs)].filter((s) => ids.has(s)), createdAt: now.toISOString(), ...(kind === "playlist" ? { kind } : {}) };
  write(ws, r);
  return r;
}

// Rename and / or a new song list (in the order given).
export type ReleaseChange = { name?: string; songs?: string[]; spotify?: string; apple?: string; released?: string; moments?: string | string[]; audience?: string; intro?: string };
export function updateRelease(ws: Workspace, name: string, change: ReleaseChange): Release {
  const r = getRelease(ws, name);
  let next: Release = { ...r };
  if (change.spotify !== undefined) next.spotify = r.kind === "playlist" ? cleanPlaylistLink(change.spotify) : cleanLink("spotify", change.spotify);
  if (change.moments !== undefined) next.moments = cleanMoments(change.moments);
  if (change.audience !== undefined) next.audience = AUDIENCES.some((a) => a.value === change.audience) ? (change.audience as PlaylistAudience) : undefined;
  if (change.intro !== undefined) next.intro = change.intro.trim().slice(0, 1200);
  if (change.apple !== undefined) next.apple = cleanLink("apple", change.apple);
  if (change.released !== undefined) next.released = cleanDate(change.released);
  if (change.songs) {
    const ids = knownIds(ws);
    next.songs = [...new Set(change.songs)].filter((s) => ids.has(s));
  }
  if (change.name !== undefined && change.name.trim() !== r.name) {
    const clean = cleanName(change.name);
    taken(ws, clean, r.name);
    const from = fileOf(ws, r.name);
    const to = fileOf(ws, clean);
    if (from.toLowerCase() === to.toLowerCase()) {
      // A change of case only (the same file on Windows): rename through a temporary name.
      renameSync(from, `${from}.renaming`);
      renameSync(`${from}.renaming`, to);
    } else {
      // The old file is kept in _removed\ (nothing is ever deleted).
      mkdirSync(path.join(dir(ws), REMOVED), { recursive: true });
      renameSync(from, path.join(dir(ws), REMOVED, `${r.name} (renamed ${stamp()}).json`));
    }
    next = { ...next, name: clean };
    // Its cover follows the new name (the website keeps the same page: its slug was saved when it was sent).
    if (r.cover && existsSync(path.join(dir(ws), r.cover))) {
      const to = `${clean}.cover${path.extname(r.cover)}`;
      renameSync(path.join(dir(ws), r.cover), path.join(dir(ws), `${to}.moving`));
      renameSync(path.join(dir(ws), `${to}.moving`), path.join(dir(ws), to));
      next.cover = to;
    }
  }
  write(ws, next);
  return next;
}
const stamp = () => new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);

// ---- Suggested playlists (19 Dec 2026) ----------------------------------------------------------------------
// The ten moment playlists (src/playlist-suggestions.ts) as drafts: each one whose name is not taken yet is made with its
// moments, audience, introduction and songs in order (found by title in the Library). Nothing goes to the website.
export function missingSuggestions(ws: Workspace): string[] {
  const names = new Set(listReleases(ws).map((r) => r.name.toLowerCase()));
  const removed = new Set(removedReleases(ws).map((r) => r.name.toLowerCase()));
  return PLAYLIST_SUGGESTIONS.filter((s) => !names.has(s.name.toLowerCase()) && !removed.has(s.name.toLowerCase())).map((s) => s.name);
}

export function addSuggestedPlaylists(ws: Workspace, now = new Date()): { added: string[]; notFound: { playlist: string; titles: string[] }[] } {
  const rows = ws.db.select().from(projectTable).all().filter((p) => !isRemovedSong(p.folder));
  const find = (title: string) => {
    const pick = (key: (t: string) => string) => {
      const hits = rows.filter((p) => key(p.title) === key(title));
      return hits.find((p) => /life lyrics/i.test(p.artist)) ?? hits[0];
    };
    return pick(titleKey) ?? pick(baseTitleKey);
  };
  const missing = new Set(missingSuggestions(ws));
  const added: string[] = [];
  const notFound: { playlist: string; titles: string[] }[] = [];
  PLAYLIST_SUGGESTIONS.forEach((s, i) => {
    if (!missing.has(s.name)) return;
    const songs = s.songs.map((t) => ({ t, p: find(t) }));
    const lost = songs.filter((x) => !x.p).map((x) => x.t);
    if (lost.length) notFound.push({ playlist: s.name, titles: lost });
    // Made a second apart, in the suggested order (the page lists the newest first, so the launch five come first).
    const r = createRelease(ws, s.name, songs.flatMap((x) => (x.p ? [x.p.id] : [])), new Date(now.getTime() + (PLAYLIST_SUGGESTIONS.length - i) * 1000), "playlist");
    write(ws, { ...r, moments: s.moments, audience: s.audience, intro: s.intro, launch: s.launch });
    added.push(s.name);
  });
  return { added, notFound };
}

// "Delete": the file moves to releases\_removed\ (the songs and their videos are not touched).
export function removeRelease(ws: Workspace, name: string): string {
  getRelease(ws, name);
  const to = path.join(dir(ws), REMOVED, `${name} (removed ${stamp()}).json`);
  mkdirSync(path.dirname(to), { recursive: true });
  renameSync(fileOf(ws, name), to);
  return path.relative(ws.dir, to).split(path.sep).join("/");
}

export function removedReleases(ws: Workspace): { file: string; name: string; playlist: boolean }[] {
  const d = path.join(dir(ws), REMOVED);
  if (!existsSync(d)) return [];
  return readdirSync(d)
    .filter((f) => / \(removed [^)]+\)\.json$/.test(f))
    .map((f) => ({ file: f, name: f.replace(/ \(removed [^)]+\)\.json$/, ""), playlist: read(path.join(d, f))?.kind === "playlist" }));
}

export function restoreRelease(ws: Workspace, file: string): string {
  const from = path.join(dir(ws), REMOVED, path.basename(file));
  const r = existsSync(from) ? read(from) : null;
  if (!r) throw new Error(`No removed release "${file}".`);
  const taken = new Set(listReleases(ws).map((x) => x.name.toLowerCase()));
  let name = r.name;
  for (let n = 2; taken.has(name.toLowerCase()); n += 1) name = `${r.name} (${n})`;
  write(ws, { ...r, name });
  renameSync(from, `${from}.restored`);
  return name;
}

// The songs offered for a new release, with their EP (songs sharing an EP are pre-ticked together).
export function releaseCandidates(ws: Workspace): { id: string; title: string; artist: string; ep: string | null; cover: string | null }[] {
  return ws.db
    .select()
    .from(projectTable)
    .all()
    .map((p) => ({ id: p.id, title: p.title, artist: p.artist, ep: songEp(ws, p.id) ?? null, cover: p.cover_path }))
    .sort((a, b) => a.title.localeCompare(b.title));
}

// A song's platforms in a release: its own (song.json), else every platform you post to.
const usedBy = (card: SongCard) => card.wanted ?? RELEASE_PLATFORMS;

export function releaseView(ws: Workspace, name: string): ReleaseView {
  const r = getRelease(ws, name);
  const labels = platformLabels();
  const byId = new Map(ws.db.select().from(projectTable).all().filter((p) => !isRemovedSong(p.folder)).map((p) => [p.id, p]));
  const cards = r.songs.flatMap((id) => (byId.has(id) ? [songCard(ws, byId.get(id)!, labels)] : []));
  const used = new Set(cards.flatMap((c) => usedBy(c)));
  const platforms = labels.filter((l) => used.has(l.name));
  let ready = 0;
  let total = 0;
  const rows: ReleaseRow[] = cards.map((c) => ({
    id: c.id,
    title: c.title,
    cover: c.cover,
    cells: platforms.map((pl) => {
      const p = c.platforms.find((x) => x.name === pl.name)!;
      if (!usedBy(c).includes(pl.name)) return { platform: pl.name, state: "unused", videos: 0, approved: 0 };
      const state = chipState(p);
      total += 1;
      if (state === "ready") ready += 1;
      return { platform: pl.name, state, videos: p.videos, approved: p.approved };
    }),
  }));
  const own = r.cover && existsSync(path.join(dir(ws), r.cover)) ? `${RELEASES_DIR}/${r.cover}` : null;
  return { ...r, platforms, rows, missingSongs: r.songs.filter((id) => !byId.has(id)), ready, total, cover: own ?? cards.find((c) => c.cover)?.cover ?? null, ownCover: !!own };
}

// ---- Cover (15 Dec 2026) ------------------------------------------------------------------------------------
// A picture of its own, kept beside the release file. A new one replaces the old, which moves to _removed\.
const COVER_TYPES = [".jpg", ".jpeg", ".png", ".webp"];
export function setReleaseCover(ws: Workspace, name: string, fileName: string, data: Buffer): Release {
  const r = getRelease(ws, name);
  const ext = path.extname(fileName).toLowerCase();
  if (!COVER_TYPES.includes(ext)) throw new Error("The cover is a picture: JPG, PNG or WebP.");
  if (r.cover && existsSync(path.join(dir(ws), r.cover))) {
    mkdirSync(path.join(dir(ws), REMOVED), { recursive: true });
    renameSync(path.join(dir(ws), r.cover), path.join(dir(ws), REMOVED, `${path.basename(r.cover, path.extname(r.cover))} (replaced ${stamp()})${path.extname(r.cover)}`));
  }
  const file = `${r.name}.cover${ext === ".jpeg" ? ".jpg" : ext}`;
  writeFileSync(path.join(dir(ws), file), data);
  const next = { ...r, cover: file };
  write(ws, next);
  return next;
}

// ---- Send to website (15 Dec 2026) --------------------------------------------------------------------------
// One commit: content/collections/<slug>.json (the songs in this order, each linked to its own page on the site) and
// the cover (public/media/covers/<slug>.jpg, only when it is new or changed). What the site already has in that file
// (intro, subtitle, moving cover layers, published) stays.
export type CompilationSend = {
  status: "preview" | "sent" | "up-to-date";
  slug: string;
  tracks: { title: string; page: boolean }[];
  noPage: string[];
  cover: "new" | "same" | "none";
  isNew: boolean;
  summary: string;
  pageUrl: string;
  commitUrl: string | null;
};

export function pickPage<T extends { slug: string; json: Record<string, unknown> }>(found: T[], slug: string, ep: string | null): T | undefined {
  const title = (p: T) => String(p.json.title ?? p.slug);
  const score = (p: T) => (p.slug === slug || p.json.slug === slug ? 2 : 0) + (ep && String(p.json.release ?? "").toLowerCase() === ep.toLowerCase() ? 1 : 0);
  return [...found].sort((a, b) => score(b) - score(a) || title(a).length - title(b).length)[0];
}

const fileHash = (f: string) => createHash("sha1").update(readFileSync(f)).digest("hex").slice(0, 16);

export async function sendCompilation(ws: Workspace, name: string, o: { preview?: boolean } = {}, deps: { env?: NodeJS.ProcessEnv; fetch?: typeof fetch; media?: typeof makeMedia; now?: () => Date } = {}): Promise<CompilationSend> {
  const r = getRelease(ws, name);
  const cfg = websiteConfig(deps.env);
  if (!cfg.token) throw new Error("No WEBSITE_GITHUB_TOKEN in D:\\videomaker\\.env yet (the same token as Publish): nothing was sent. Add it, then restart Lyric Studio.");
  const byId = new Map(ws.db.select().from(projectTable).all().filter((p) => !isRemovedSong(p.folder)).map((p) => [p.id, p]));
  const songs = r.songs.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
  if (!songs.length) throw new Error("Add the songs first (Songs), then send it.");
  const slug = compilationSlug(r.name, r.website?.slug);
  const site = githubSite(cfg.token, cfg.repo, cfg.branch, deps.fetch);
  const { head, base } = await site.tree();
  // The site's song pages, read 10 at a time (one by one took about 20 s).
  const pages: { slug: string; json: Record<string, unknown> }[] = [];
  const list = (await site.list("content/songs")).filter((p) => p.endsWith(".json"));
  for (let i = 0; i < list.length; i += 10) {
    const got = await Promise.all(list.slice(i, i + 10).map(async (p) => ({ p, b: await site.read(p) })));
    for (const { p, b } of got) {
      try {
        if (b) pages.push({ slug: path.basename(p, ".json"), json: JSON.parse(b.toString("utf8")) as Record<string, unknown> });
      } catch {
        // a broken file on the site: left alone
      }
    }
  }
  const tracks: CompilationTrack[] = songs.map((s) => {
    // Two pages may come from the same song here (15 Dec 2026: "All I Know Is Mahal Kita" and its Intimate Version
    // single both name it): the one with the song's own address wins, then the one on the song's EP, then the
    // shortest title (the original before a version).
    const ep = songEp(ws, s.id) ?? null;
    const page = pickPage(pages.filter((pg) => matchesSong(s.artist, s.title, slugify(s.title), pg.json, pg.slug)), slugify(s.title), ep);
    return { title: page && typeof page.json.title === "string" ? page.json.title : s.title, song: page ? String(page.json.slug ?? page.slug) : "" };
  });
  const file = compilationFile(slug);
  const existingBuf = await site.read(file);
  let existing: Record<string, unknown> | null = null;
  try {
    existing = existingBuf ? (JSON.parse(existingBuf.toString("utf8")) as Record<string, unknown>) : null;
  } catch {
    existing = null;
  }
  const coverSrc = r.cover && existsSync(path.join(dir(ws), r.cover)) ? path.join(dir(ws), r.cover) : null;
  const coverHash = coverSrc ? fileHash(coverSrc) : undefined;
  const coverOnSite = (await site.list("public/media/covers")).includes(compilationCoverPath(slug));
  const sendCover = !!coverSrc && (!coverOnSite || r.website?.coverHash !== coverHash);
  const playlist = r.kind === "playlist";
  if (playlist && !r.spotify) throw new Error("Paste the playlist's Spotify link first (Share → Copy link to playlist): it is what visitors save.");
  if (existing && (existing.kind === "playlist") !== playlist) throw new Error(`The website already has a ${playlist ? "compilation" : "playlist"} called “${String(existing.title ?? slug)}”: rename this one, then send it.`);
  const json = collectionJson(existing, { title: r.name, slug, cover: coverSrc ? `/media/covers/${slug}.jpg` : null, spotify: r.spotify ?? "", apple: playlist ? "" : (r.apple ?? ""), released: playlist ? "" : (r.released ?? ""), tracks, ...(playlist ? { kind: "playlist" as const, moments: r.moments ?? [], audience: r.audience, intro: r.intro ?? "" } : {}) });
  const text = collectionText(json);
  const pageUrl = `${cfg.url}/collections/${slug}/`;
  const noPage = tracks.filter((t) => !t.song).map((t) => t.title);
  const out: CompilationSend = { status: "preview", slug, tracks: tracks.map((t) => ({ title: t.title, page: !!t.song })), noPage, cover: sendCover ? "new" : coverSrc ? "same" : "none", isNew: !existing, summary: "", pageUrl, commitUrl: null };
  const unchanged = !!existingBuf && existingBuf.toString("utf8").replace(/\r\n/g, "\n") === text && !sendCover;
  const what = playlist ? "playlist" : "compilation";
  const notOn = noPage.length ? ` ${noPage.length} song${noPage.length === 1 ? " has" : "s have"} no page on the website yet, so ${noPage.length === 1 ? "it is" : "they are"} listed without a link: ${noPage.join(", ")}.` : "";
  if (o.preview) return { ...out, summary: unchanged ? `The website already has this ${what} as it is here.${notOn}` : `Would send “${r.name}” (${tracks.length} songs${sendCover ? ", the cover" : ""})${existing ? "" : " as a new page"}.${notOn}` };
  if (unchanged) return { ...out, status: "up-to-date", summary: `Already up to date: the website has this ${what} as it is here.${notOn}` };
  const gh = github(cfg.token, cfg.repo, deps.fetch);
  const entries: { path: string; mode: "100644"; type: "blob"; sha: string }[] = [];
  if (sendCover && coverSrc) {
    const tmp = mkdtempSync(path.join(os.tmpdir(), "lyric-compilation-"));
    try {
      const src = path.join(tmp, `src${path.extname(coverSrc)}`);
      copyFileSync(coverSrc, src);
      const data = await (deps.media ?? makeMedia)({ kind: "image", src, dest: compilationCoverPath(slug), width: 1200 } as Parameters<typeof makeMedia>[0], tmp);
      const b = await gh.call<{ sha: string }>("POST", "/git/blobs", { content: data.toString("base64"), encoding: "base64" });
      entries.push({ path: compilationCoverPath(slug), mode: "100644", type: "blob", sha: b.sha });
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }
  const jb = await gh.call<{ sha: string }>("POST", "/git/blobs", { content: Buffer.from(text, "utf8").toString("base64"), encoding: "base64" });
  entries.push({ path: file, mode: "100644", type: "blob", sha: jb.sha });
  const tree = await gh.call<{ sha: string }>("POST", "/git/trees", { base_tree: base, tree: entries });
  const commit = await gh.call<{ sha: string; html_url?: string }>("POST", "/git/commits", { message: `Lyric Studio: ${playlist ? "playlist" : "compilation"} ${r.name} (${tracks.length} songs${sendCover ? ", cover" : ""})`, tree: tree.sha, parents: [head] });
  await gh.call("PATCH", `/git/refs/heads/${encodeURIComponent(cfg.branch)}`, { sha: commit.sha, force: false });
  const commitUrl = commit.html_url ?? `https://github.com/${cfg.repo}/commit/${commit.sha}`;
  const hidden = existing && existing.published === false ? " It is still hidden on the website (switch it on in the website's admin)." : "";
  const summary = `Sent “${r.name}” (${tracks.length} songs${sendCover ? ", the cover" : ""}). It goes live once the website is built (usually 1 to 3 minutes).${hidden}${notOn}`;
  write(ws, { ...r, website: { slug, coverHash: coverHash ?? r.website?.coverHash, at: (deps.now?.() ?? new Date()).toISOString(), commitUrl, pageUrl } });
  return { ...out, status: "sent", summary, commitUrl };
}

// ---- Make all ---------------------------------------------------------------------------------------

export type MakeAllPlan = {
  songs: { id: string; title: string; platforms: { name: string; label: string }[] }[]; // what will be queued
  skipped: { id: string; title: string; why: string }[]; // songs that cannot be made yet
  videos: number;
  estimateS: number; // from the past renders on this PC (else a default)
  estimateFrom: "history" | "default";
};

// What is missing: a used platform with nothing kept yet, or whose last run failed / was stopped. Videos
// waiting for review, approved or rendering are never made again.
const MISSING: (ChipState | "unused")[] = ["none", "error", "stopped"];

// Seconds per "unit" of render: a YouTube video (the whole song) counts 3 units, every other video 1.
export const YOUTUBE_UNITS = 3;
export const DEFAULT_UNIT_S = 240;
const units = (platform: string) => (platform === "youtube" ? YOUTUBE_UNITS : 1);

export function renderSecondsPerUnit(ws: Workspace): { seconds: number; from: "history" | "default" } {
  let time = 0;
  let count = 0;
  for (const r of ws.db.select().from(makeRun).all()) {
    if (r.status !== "done" || !r.started_at || !r.finished_at || !r.states_json?.length) continue;
    const done = r.states_json.filter((s) => s.status === "done");
    if (!done.length) continue;
    time += (r.finished_at.getTime() - r.started_at.getTime()) / 1000;
    count += done.reduce((n, s) => n + units(s.platform), 0);
  }
  return count >= 2 && time > 0 ? { seconds: Math.round(time / count), from: "history" } : { seconds: DEFAULT_UNIT_S, from: "default" };
}

// only: one platform (15 Dec 2026, Paul: "Only: YouTube" for the lyric videos); empty = every platform.
export async function makeAllPlan(ws: Workspace, name: string, only?: string): Promise<MakeAllPlan> {
  const view = releaseView(ws, name);
  const plan: MakeAllPlan = { songs: [], skipped: [], videos: 0, estimateS: 0, estimateFrom: "default" };
  const labels = Object.fromEntries(view.platforms.map((p) => [p.name, p.label]));
  let u = 0;
  for (const row of view.rows) {
    const missing = row.cells.filter((c) => MISSING.includes(c.state) && (!only || c.platform === only)).map((c) => ({ name: c.platform, label: labels[c.platform] ?? c.platform }));
    if (!missing.length) continue;
    const blocking = (await songTodo(ws, row.id)).find((t) => t.blocking);
    if (blocking) {
      plan.skipped.push({ id: row.id, title: row.title, why: blocking.text });
      continue;
    }
    plan.songs.push({ id: row.id, title: row.title, platforms: missing });
    plan.videos += missing.length;
    u += missing.reduce((n, p) => n + units(p.name), 0);
  }
  const rate = renderSecondsPerUnit(ws);
  plan.estimateS = u * rate.seconds;
  plan.estimateFrom = rate.from;
  return plan;
}

// Queues the plan: one run per song (its missing platforms, one video each, its own recipe and clips).
export async function makeAll(ws: Workspace, name: string, only?: string): Promise<{ queued: { id: string; title: string; label: string }[]; plan: MakeAllPlan }> {
  const plan = await makeAllPlan(ws, name, only);
  const queued: { id: string; title: string; label: string }[] = [];
  for (const s of plan.songs) {
    const run = enqueueRun(ws, s.id, generateOptions(ws, s.id, { platforms: s.platforms.map((p) => p.name), variations: 1 }));
    queued.push({ id: s.id, title: s.title, label: run.label });
  }
  return { queued, plan };
}
