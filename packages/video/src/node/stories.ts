// Stories (12 Dec 2026, Paul: "a new section called Stories, like Bouquets"): the story behind each song and each EP,
// managed here and sent to the website. The pure rules: ../stories.ts.
//   a song's story     the song's .studio\website.json: inspiration, story, storyStatus, storySent, sitePages
//                      (the same file Publish uses; Publish no longer sends the story)
//   an EP's story      WORKSPACE_DIR\stories\eps\<EP name>.json { ep, inspiration, story, storyStatus, storySent, sitePages }
//   the last import / send   WORKSPACE_DIR\stories\stories.json
// Import from website fills what is empty here; Send to website writes every changed story in ONE commit to the
// site's content/songs/<slug>.json and content/releases/<slug>.json (the song's page must exist: Publish makes it).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { absPath, project as projectTable, safeName, type Workspace } from "@lyric/db";

import { titleKey } from "../soundcheck";
import { applyToSite, asStatus, cleanPatch, emptyStory, fromSite, hasStory, jenStoryPrompt, matchesRelease, matchesSong, mergeImport, quoteProblem, storyFromAnswer, storyHash, storyState, type JenAnswer, type JenMode, type StoryState, type StoryText } from "../stories";
import { slugify } from "../website";
import { githubSite } from "./bouquets";
import { songEp, songTrack } from "./project-settings";
import { openaiKey, pickOpenAiModel, readCatalog, readSongReviews } from "./soundcheck";
import { isRemovedSong, songPathsById } from "./song-folder";
import { github, readWebsiteFile, websiteConfig, writeWebsiteFile } from "./website";

const DIR = "stories";
const EPS = "eps";
const SITE_SONGS = "content/songs";
const SITE_RELEASES = "content/releases";

type Saved = { inspiration?: string; story?: string; storyStatus?: string; storySent?: string; sitePages?: string[]; storyJen?: JenAnswer };
type EpFile = Saved & { ep: string; coverEffect?: string }; // coverEffect: the EP's moving-cover effect chosen here (node/cover-effect.ts)
type Library = { lastImport?: { at: string; summary: string }; lastSend?: { at: string; summary: string; commitUrl: string | null } };

const root = (ws: Workspace) => absPath(ws, DIR);
const epFile = (ws: Workspace, ep: string) => path.join(root(ws), EPS, `${safeName(ep.trim())}.json`);
const readJson = <T>(file: string, fallback: T): T => {
  try {
    return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as T) : fallback;
  } catch {
    return fallback;
  }
};
const writeJson = (file: string, v: unknown) => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(v, null, 2)}\n`);
};
const readLibrary = (ws: Workspace) => readJson<Library>(path.join(root(ws), "stories.json"), {});
const writeLibrary = (ws: Workspace, change: Library) => writeJson(path.join(root(ws), "stories.json"), { ...readLibrary(ws), ...change });

const textOf = (s: Saved): StoryText => ({ inspiration: s.inspiration ?? "", story: s.story ?? "", storyStatus: asStatus(s.storyStatus) });

export function readEp(ws: Workspace, ep: string): EpFile {
  return { ...readJson<EpFile>(epFile(ws, ep), { ep }), ep };
}
export function writeEp(ws: Workspace, ep: string, change: Partial<EpFile>): EpFile {
  const next = { ...readEp(ws, ep), ...change, ep };
  writeJson(epFile(ws, ep), next);
  return next;
}

// ---- the page --------------------------------------------------------------------------------------------------

type Row = StoryText & { state: StoryState; sitePages: string[] | null; jen: JenAnswer | null };
// The song's notes from Sound Check (packages/video/src/node/soundcheck.ts), read only.
export type SoundCheckNotes = { key: string; reviews: { reviewer: string; date: string; basis: string; summary: string }[] };
export type StorySong = Row & { id: string; title: string; ep: string | null; soundCheck: SoundCheckNotes | null };
export type StoryEp = Row & { ep: string; songs: string[] };
export type StoriesPage = { artist: string; ready: boolean; eps: StoryEp[]; songs: StorySong[]; lastImport: Library["lastImport"] | null; lastSend: Library["lastSend"] | null };

// The artist's songs (the website's artist), not removed.
function artistSongs(ws: Workspace, artist: string) {
  return ws.db.select().from(projectTable).all()
    .filter((p) => p.artist === artist && !isRemovedSong(p.folder))
    .map((p) => ({ id: p.id, title: p.title, ep: songEp(ws, p.id) ?? null, track: songTrack(ws, p.id) || 999 }))
    // An EP's songs in track order (12 Dec 2026, Paul: "the EP is in wrong order"), then by title.
    .sort((a, b) => (a.ep ?? "").localeCompare(b.ep ?? "") || a.track - b.track || a.title.localeCompare(b.title))
    .map(({ track: _track, ...s }) => s);
}
const row = (s: Saved): Row => {
  const t = textOf(s);
  const pages = Array.isArray(s.sitePages) ? s.sitePages : null;
  return { ...t, sitePages: pages, jen: s.storyJen ?? null, state: storyState(t, { onSite: pages ? pages.length > 0 : null, sentHash: s.storySent }) };
};

// Sound Check's catalog row for a song: the Master folder whose title matches (titleKey, as Sound Check does).
function soundCheckNotes(ws: Workspace): (title: string) => SoundCheckNotes | null {
  let rows: { key: string; folder: string }[] = [];
  try {
    rows = readCatalog(ws).rows;
  } catch {
    return () => null;
  }
  const byTitle = new Map(rows.map((r) => [titleKey(r.folder), r.key]));
  return (title) => {
    const key = byTitle.get(titleKey(title));
    if (!key) return null;
    const reviews = readSongReviews(ws, key).reviews.map((r) => ({ reviewer: r.reviewer, date: r.date, basis: r.basis, summary: (r.summary ?? "").trim() })).filter((r) => r.summary);
    return { key, reviews };
  };
}

export function storiesPage(ws: Workspace, env: NodeJS.ProcessEnv = process.env): StoriesPage {
  const cfg = websiteConfig(env);
  const notes = soundCheckNotes(ws);
  const songs = artistSongs(ws, cfg.artist).map((s) => ({ ...s, ...row(readWebsiteFile(ws, s.id)), soundCheck: notes(s.title) }));
  const names = [...new Set(songs.map((s) => s.ep).filter((e): e is string => !!e))];
  // EPs written here whose songs are gone stay listed.
  if (existsSync(path.join(root(ws), EPS))) for (const f of readdirSync(path.join(root(ws), EPS)).filter((f) => f.endsWith(".json"))) {
    const ep = readJson<EpFile>(path.join(root(ws), EPS, f), { ep: "" }).ep;
    if (ep && !names.includes(ep)) names.push(ep);
  }
  const eps = names.sort((a, b) => a.localeCompare(b)).map((ep) => ({ ep, songs: songs.filter((s) => s.ep === ep).map((s) => s.id), ...row(readEp(ws, ep)) }));
  const lib = readLibrary(ws);
  return { artist: cfg.artist, ready: !!cfg.token, eps, songs, lastImport: lib.lastImport ?? null, lastSend: lib.lastSend ?? null };
}

// Saved as typed (only the fields given).
export function saveSongStory(ws: Workspace, projectId: string, raw: Record<string, unknown>): void {
  writeWebsiteFile(ws, projectId, cleanPatch(raw));
}
export function saveEpStory(ws: Workspace, ep: string, raw: Record<string, unknown>): void {
  if (!ep.trim()) throw new Error("Which EP?");
  writeEp(ws, ep, cleanPatch(raw));
}

// ---- the website -----------------------------------------------------------------------------------------------

type SiteFile = { path: string; slug: string; json: Record<string, unknown> };
type Site = ReturnType<typeof githubSite>;

function siteFor(env: NodeJS.ProcessEnv, f?: typeof fetch): { site: Site; cfg: ReturnType<typeof websiteConfig> } {
  const cfg = websiteConfig(env);
  if (!cfg.token) throw new Error("No WEBSITE_GITHUB_TOKEN in D:\\videomaker\\.env yet (the same token as Publish and Bouquets): nothing was read or sent. Add it, then restart Lyric Studio.");
  return { site: githubSite(cfg.token, cfg.repo, cfg.branch, f), cfg };
}
async function readFolder(site: Site, folder: string): Promise<SiteFile[]> {
  const out: SiteFile[] = [];
  for (const p of (await site.list(folder)).filter((p) => p.endsWith(".json"))) {
    const b = await site.read(p);
    try {
      if (b) out.push({ path: p, slug: path.basename(p, ".json"), json: JSON.parse(b.toString("utf8")) as Record<string, unknown> });
    } catch {
      // a broken file on the site: left alone
    }
  }
  return out;
}
const songPages = (files: SiteFile[], artist: string, title: string) => files.filter((f) => matchesSong(artist, title, slugify(title), f.json, f.slug));
const epPages = (files: SiteFile[], ep: string) => files.filter((f) => matchesRelease(ep, f.json));

export type StoriesImport = { songs: string[]; eps: string[]; summary: string };

// Import from website: the website's inspiration and story fill what is empty here; what Paul wrote here stays.
export async function importStories(ws: Workspace, deps: { env?: NodeJS.ProcessEnv; fetch?: typeof fetch } = {}): Promise<StoriesImport> {
  const env = deps.env ?? process.env;
  const { site, cfg } = siteFor(env, deps.fetch);
  const songFiles = await readFolder(site, SITE_SONGS);
  const relFiles = await readFolder(site, SITE_RELEASES);
  const out: StoriesImport = { songs: [], eps: [], summary: "" };
  const take = (local: Saved, pages: SiteFile[]): { next: Saved; took: boolean } => {
    let cur = textOf(local);
    let took = false;
    for (const pg of pages) {
      const m = mergeImport(cur, fromSite(pg.json));
      if (m.took.length) took = true;
      cur = m.next;
    }
    // Taken as it is on the site: nothing new to send.
    const first = pages.find((pg) => hasStory(fromSite(pg.json)));
    const sameAsSite = first && storyHash(fromSite(first.json)) === storyHash(cur);
    return { next: { ...cur, sitePages: pages.map((pg) => pg.slug), ...(sameAsSite ? { storySent: storyHash(cur) } : {}) }, took };
  };
  for (const s of artistSongs(ws, cfg.artist)) {
    const r = take(readWebsiteFile(ws, s.id), songPages(songFiles, cfg.artist, s.title));
    writeWebsiteFile(ws, s.id, r.next);
    if (r.took) out.songs.push(s.title);
  }
  const eps = new Set(artistSongs(ws, cfg.artist).map((s) => s.ep).filter((e): e is string => !!e));
  for (const ep of eps) {
    const pages = epPages(relFiles, ep);
    const r = take(readEp(ws, ep), pages);
    if (r.took || pages.length || existsSync(epFile(ws, ep))) writeEp(ws, ep, r.next);
    if (r.took) out.eps.push(ep);
  }
  const n = out.songs.length + out.eps.length;
  out.summary = n ? `Brought in ${[out.eps.length && `${out.eps.length} EP ${out.eps.length === 1 ? "story" : "stories"}`, out.songs.length && `${out.songs.length} song ${out.songs.length === 1 ? "story" : "stories"}`].filter(Boolean).join(" and ")} from the website. What was already here is kept.` : "Nothing new on the website: every story there is already here.";
  writeLibrary(ws, { lastImport: { at: new Date().toISOString(), summary: out.summary } });
  return out;
}

export type StoriesSend = { status: "sent" | "up-to-date" | "preview"; songs: string[]; eps: string[]; noPage: string[]; summary: string; commitUrl: string | null };

// Send to website: every story that changed since it was last sent, in one commit.
export async function sendStories(ws: Workspace, o: { preview?: boolean } = {}, deps: { env?: NodeJS.ProcessEnv; fetch?: typeof fetch } = {}): Promise<StoriesSend> {
  const env = deps.env ?? process.env;
  const { site, cfg } = siteFor(env, deps.fetch);
  const gh = github(cfg.token!, cfg.repo, deps.fetch);
  const { head, base } = await site.tree();
  const songFiles = await readFolder(site, SITE_SONGS);
  const relFiles = await readFolder(site, SITE_RELEASES);
  const files: { path: string; text: string }[] = [];
  const out: StoriesSend = { status: "sent", songs: [], eps: [], noPage: [], summary: "", commitUrl: null };
  const after: (() => void)[] = [];
  const plan = (label: string, saved: Saved, pages: SiteFile[], list: string[], done: (c: Saved) => void) => {
    const t = textOf(saved);
    if (!hasStory(t)) return;
    if (!pages.length) {
      out.noPage.push(label);
      after.push(() => done({ sitePages: [] }));
      return;
    }
    let changed = false;
    for (const pg of pages) {
      const next = applyToSite(pg.json, t);
      if (next) {
        files.push({ path: pg.path, text: `${JSON.stringify(next, null, 2)}\n` });
        changed = true;
      }
    }
    if (changed) list.push(label);
    after.push(() => done({ storySent: storyHash(t), sitePages: pages.map((p) => p.slug) }));
  };
  for (const s of artistSongs(ws, cfg.artist)) plan(s.title, readWebsiteFile(ws, s.id), songPages(songFiles, cfg.artist, s.title), out.songs, (c) => writeWebsiteFile(ws, s.id, c));
  for (const ep of storiesPage(ws, env).eps.map((e) => e.ep)) plan(`${ep} (EP)`, readEp(ws, ep), epPages(relFiles, ep), out.eps, (c) => writeEp(ws, ep, c));

  const what = [out.eps.length && `${out.eps.length} EP ${out.eps.length === 1 ? "story" : "stories"}`, out.songs.length && `${out.songs.length} song ${out.songs.length === 1 ? "story" : "stories"}`].filter(Boolean).join(" and ");
  const noPage = out.noPage.length ? ` Not on the website yet (publish the song first): ${out.noPage.join(", ")}.` : "";
  if (o.preview) return { ...out, status: "preview", summary: files.length ? `Would send ${what}.${noPage}` : `Nothing to send: the website has every story.${noPage}` };
  for (const a of after) a();
  if (!files.length) {
    const summary = `The website already has every story: nothing to send.${noPage}`;
    return { ...out, status: "up-to-date", summary };
  }
  const tree: { path: string; mode: "100644"; type: "blob"; sha: string }[] = [];
  for (const f of files) {
    const b = await gh.call<{ sha: string }>("POST", "/git/blobs", { content: Buffer.from(f.text, "utf8").toString("base64"), encoding: "base64" });
    tree.push({ path: f.path, mode: "100644", type: "blob", sha: b.sha });
  }
  const newTree = await gh.call<{ sha: string }>("POST", "/git/trees", { base_tree: base, tree });
  const commit = await gh.call<{ sha: string; html_url?: string }>("POST", "/git/commits", { message: `Lyric Studio: stories (${what})`, tree: newTree.sha, parents: [head] });
  await gh.call("PATCH", `/git/refs/heads/${encodeURIComponent(cfg.branch)}`, { sha: commit.sha, force: false });
  const commitUrl = commit.html_url ?? `https://github.com/${cfg.repo}/commit/${commit.sha}`;
  const summary = `Sent ${what}. Live on the website in about a minute.${noPage}`;
  writeLibrary(ws, { lastSend: { at: new Date().toISOString(), summary, commitUrl } });
  return { ...out, status: "sent", summary, commitUrl };
}

// ---- Ask Jen ---------------------------------------------------------------------------------------------------

const songLyrics = (ws: Workspace, id: string): string | null => {
  try {
    const f = songPathsById(ws, id).lyricsTxt;
    return existsSync(f) ? readFileSync(f, "utf8") : null;
  } catch {
    return null;
  }
};

// Jen suggests a story (from the inspiration and the lyrics) or critiques the one written. Her answer is kept with the
// song or EP (storyJen) and shown under the story; it never replaces the story by itself ("Use as the story" does).
export async function askJenStory(ws: Workspace, target: { kind: "song"; id: string } | { kind: "ep"; ep: string }, mode: JenMode, deps: { env?: NodeJS.ProcessEnv; fetch?: typeof fetch; now?: () => Date } = {}): Promise<JenAnswer> {
  const env = deps.env ?? process.env;
  const f = deps.fetch ?? ((...a: Parameters<typeof fetch>) => globalThis.fetch(...a));
  const apiKey = deps.env ? env.OPENAI_API_KEY?.trim() || null : openaiKey();
  if (!apiKey) throw new Error("No OPENAI_API_KEY in D:\\videomaker\\.env (the same key as Sound Check's Ask Jen): add it, then restart Lyric Studio.");
  const cfg = websiteConfig(env);
  const songs = artistSongs(ws, cfg.artist);
  let input;
  if (target.kind === "song") {
    const s = songs.find((x) => x.id === target.id);
    if (!s) throw new Error("Song not found");
    const t = textOf(readWebsiteFile(ws, s.id));
    input = { mode, kind: "song" as const, title: s.title, ep: s.ep, inspiration: t.inspiration, story: t.story, lyrics: songLyrics(ws, s.id) };
  } else {
    const t = textOf(readEp(ws, target.ep));
    const list = songs.filter((s) => s.ep === target.ep).map((s) => ({ title: s.title, inspiration: textOf(readWebsiteFile(ws, s.id)).inspiration, lyrics: songLyrics(ws, s.id) }));
    input = { mode, kind: "ep" as const, title: target.ep, inspiration: t.inspiration, story: t.story, songs: list };
  }
  if (mode === "critique" && !input.story.trim()) throw new Error("There is no story yet to critique: ask Jen to suggest one first.");
  const prompt = jenStoryPrompt(input);
  const model = deps.env ? env.OPENAI_JEN_MODEL?.trim() || (await pickOpenAiModel(apiKey, f)) : await pickOpenAiModel(apiKey, f);
  const r = await f("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages: [{ role: "system", content: prompt.system }, { role: "user", content: prompt.user }] }),
  });
  const d = (await r.json()) as { choices?: { message?: { content?: string } }[]; error?: { message?: string } };
  if (d.error?.message) throw new Error(`OpenAI: ${d.error.message}`);
  const text = d.choices?.[0]?.message?.content?.trim() ?? "";
  if (!text) throw new Error("Jen gave no answer. Try again.");
  const lyrics = input.kind === "song" ? [input.lyrics] : input.songs.map((x) => x.lyrics);
  const answer: JenAnswer = { mode, at: (deps.now?.() ?? new Date()).toISOString(), model, text, ...(mode === "suggest" ? { check: quoteProblem(storyFromAnswer(text), lyrics) } : {}) };
  if (target.kind === "song") writeWebsiteFile(ws, target.id, { storyJen: answer });
  else writeEp(ws, target.ep, { storyJen: answer });
  return answer;
}

export { emptyStory };
