// Bouquet clips (15 Dec 2026, Paul: "i agree go" to the bouquet plan, step 2): for every bouquet line of a song page
// (the website's content/songs/<slug>.json, lyricOptions[i].lines), a short MP3 of the song cut on the beat around
// that line, so the person receiving the bouquet hears the line sung while their name appears. Lyric Studio does
// the technical part: the line's time from the stored alignment (the same timebase as the page's .lrc), the bar
// starts from the song's beats, a start where nobody is singing yet, an end a phrase later with a two-bar fade.
// The song file is only read; the clip is a copy of that part of it, with only the fades (no level change).
// Written to the site in ONE commit: public/media/clips/<slug>-<h>.mp3 and lyricOptions[i].clip = { src, from, to }
// (h: sha1 of the option's lines, first 8 hex: the same lines give the same file, whatever the order).
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

import { ffmpegBin, project as projectTable, type Workspace } from "@lyric/db";
import { eq } from "drizzle-orm";

import { matchesSong } from "../stories";
import { slugify } from "../website";
import { analyzeSongAsync } from "./analysis";
import { githubSite } from "./bouquets";
import { readRecipe } from "./recipe";
import { songPathsById } from "./song-folder";
import { storedLineWords } from "./lyrics-view";
import { singerContext } from "./singer";
import { github, websiteConfig } from "./website";

const run = promisify(execFile);
export const CLIP_DIR = "public/media/clips";
const MAX_MS = 30_000;

export type ClipLine = { text: string; startMs: number; sungEndMs?: number; words?: { text: string; startMs: number }[] };
export type ClipCut = { fromMs: number; toMs: number; fadeFromMs: number; t0: number; t1: number; first: number; last: number };
export type ClipField = { src: string; from: number; at: number; to: number }; // at: where the option's first line is sung

const norm = (s: string) => s.replace(/^\s*\*\s*/, "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
// The sung words of an option: its lines without {name} (and the comma beside it).
export const sungLines = (lines: string) =>
  lines.replace(/\r/g, "").split("\n").map((l) => l.replace(/,?\s*\{name\}\s*$/g, "").replace(/\{name\}\s*,?\s*/g, "").trim()).filter(Boolean);
export const clipHash = (lines: string) => createHash("sha1").update(lines, "utf8").digest("hex").slice(0, 8);

// Where the option is sung: its lines as consecutive lines of the song (the first place they all match); else (an
// option made of lines from different places, 15 Dec 2026) the same lines in that order within 27 s of singing.
export const SPAN_MAX_MS = 27_000;
export function findLines(song: readonly ClipLine[], option: readonly string[]): { first: number; last: number; gaps?: boolean } | null {
  const want = option.map(norm);
  if (!want.length) return null;
  for (let i = 0; i + want.length <= song.length; i++) {
    if (want.every((w, k) => norm(song[i + k].text) === w)) return { first: i, last: i + want.length - 1 };
  }
  for (let i = 0; i < song.length; i++) {
    if (norm(song[i].text) !== want[0]) continue;
    let j = i;
    let ok = true;
    for (const w of want.slice(1)) {
      let k = j + 1;
      while (k < song.length && norm(song[k].text) !== w) k++;
      if (k >= song.length) { ok = false; break; }
      j = k;
    }
    if (!ok) continue;
    const end = song[j].sungEndMs ?? song[j + 1]?.startMs ?? song[j].startMs + 6000;
    if (end - song[i].startMs <= SPAN_MAX_MS) return { first: i, last: j, gaps: true };
  }
  return null;
}

// When each line is being sung: [start, sung end) (without a sung end: the last word plus 0.7 s, at most the next line).
const spans = (song: readonly ClipLine[]) =>
  song.map((l, i) => {
    const next = song[i + 1]?.startMs ?? Infinity;
    const end = l.sungEndMs ?? Math.min(next, Math.max(l.startMs, ...(l.words ?? []).map((w) => w.startMs)) + 700);
    const w = (l.words ?? []).map((x) => x.startMs).filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
    return { start: l.startMs, end: Math.min(end, next), words: w };
  });
// A pause between two words of more than 2.5 s is music, not singing (a line held across a break in the alignment).
const WORD_GAP_MS = 2500;

// The cut (all in ms of the song). downbeats: bar starts; beats: every beat.
// The start (15 Dec 2026, a lead-in of 2.5 to 6 s so the music arrives before their words): the latest point at or
// before t0 − 2.5 s and not before t0 − 6 s that is a bar start where nobody is singing, or the start of a line
// (a bar start just before it is taken instead). Nothing there: the start of the line before. The words sung before
// `at` (t0) play as music only on the card.
export function planCut(song: readonly ClipLine[], at: { first: number; last: number }, downbeats: readonly number[], beats: readonly number[], songMs: number): ClipCut {
  void beats;
  const sp = spans(song);
  const t0 = song[at.first].startMs;
  const last = song[at.last];
  const nextStart = song[at.last + 1]?.startMs ?? songMs;
  const t1 = last.sungEndMs !== undefined ? Math.min(last.sungEndMs, nextStart) : Math.min(nextStart, last.startMs + 6000);
  const bars = [...downbeats].sort((x, y) => x - y);
  const bar = (() => {
    const gaps = bars.slice(1).map((d, i) => d - bars[i]).filter((g) => g > 800 && g < 6000).sort((x, y) => x - y);
    return gaps[Math.floor(gaps.length / 2)] ?? 2000;
  })();
  const singing = (x: number) =>
    sp.some((s) => {
      if (!(x > s.start + 60 && x < s.end - 60)) return false;
      if (!s.words.length) return true;
      const marks = [s.start, ...s.words.filter((w) => w > s.start), s.end];
      const k = marks.findIndex((m, i) => m <= x && x < (marks[i + 1] ?? Infinity));
      return k < 0 || marks[k + 1] - marks[k] <= WORD_GAP_MS || x - marks[k] < 700;
    });
  const lo = Math.max(0, t0 - 6000);
  const hi = t0 - 2500;
  const lineStarts = song.map((l) => l.startMs).filter((x) => x >= lo && x <= hi).map((x) => {
    const b = bars.filter((d) => d <= x && d >= x - 250 && !singing(d)).at(-1);
    return b ?? x;
  });
  const quietBars = bars.filter((d) => d >= lo && d <= hi && !singing(d));
  const points = [...quietBars, ...lineStarts].sort((x, y) => x - y);
  let fromMs: number;
  if (points.length) fromMs = points.at(-1)!;
  else if (at.first > 0) fromMs = song[at.first - 1].startMs;
  else fromMs = Math.max(0, t0 - 3500);
  // The end: the bar start after the line's end, then two bars of fade.
  const after = bars.findIndex((d) => d >= t1);
  let fadeFromMs = after >= 0 ? bars[after] : t1;
  let toMs = after >= 0 && bars[after + 2] !== undefined ? bars[after + 2] : fadeFromMs + 2 * bar;
  toMs = Math.min(toMs, songMs);
  if (toMs - fromMs > MAX_MS) {
    toMs = fromMs + MAX_MS;
    fadeFromMs = Math.min(fadeFromMs, toMs - 1500);
  }
  if (fadeFromMs >= toMs) fadeFromMs = Math.max(fromMs, toMs - 1500);
  return { fromMs: Math.round(fromMs), toMs: Math.round(toMs), fadeFromMs: Math.round(fadeFromMs), t0, t1, first: at.first, last: at.last };
}

// The MP3: a copy of the song between from and to, 0.15 s fade in, fade out over the last two bars; 44.1 kHz stereo,
// 160 kbps. No level change (like the page's 30-second preview).
export async function renderClip(songFile: string, cut: ClipCut, out: string): Promise<void> {
  const len = (cut.toMs - cut.fromMs) / 1000;
  const fadeSt = (cut.fadeFromMs - cut.fromMs) / 1000;
  await run(ffmpegBin(), ["-v", "error", "-y", "-ss", (cut.fromMs / 1000).toFixed(3), "-t", len.toFixed(3), "-i", songFile, "-af", `afade=t=in:d=0.15,afade=t=out:st=${fadeSt.toFixed(3)}:d=${(len - fadeSt).toFixed(3)}`, "-ac", "2", "-ar", "44100", "-b:a", "160k", out], { windowsHide: true });
}

export type ClipReport = { slug: string; title: string; made: { lines: string; clip: ClipField; at: number }[]; same: number; skipped: { lines: string; why: string }[] };
export type ClipsResult = { branch: string; songs: ClipReport[]; commitUrl: string | null; summary: string };

type Deps = { env?: NodeJS.ProcessEnv; fetch?: typeof fetch; branch?: string; render?: typeof renderClip; context?: (ws: Workspace, id: string) => Promise<{ songFile: string; songMs: number; downbeats: number[]; beats: number[]; lines: ClipLine[] | null }> };

// The song's bar starts and beats: from the audio analysis (the same as Make: the song's downbeat offset and tempo).
async function songContext(ws: Workspace, id: string) {
  const c = await singerContext(ws, id);
  const lines = await storedLineWords(ws, id);
  const p = ws.db.select().from(projectTable).where(eq(projectTable.id, id)).get();
  const recipe = songPathsById(ws, id).recipe;
  const tempo = recipe ? Number(readRecipe(recipe).tempo) || undefined : undefined;
  const a = await analyzeSongAsync(c.songFile, { downbeatOffset: p?.downbeat_offset ?? 0, ...(tempo ? { bpm: tempo } : {}) });
  const beats = a.beats.map((b) => b.time_ms).sort((x, y) => x - y);
  const downbeats = a.beats.filter((b) => b.is_downbeat).map((b) => b.time_ms).sort((x, y) => x - y);
  return { songFile: c.songFile, songMs: a.duration_ms || c.songMs, downbeats, beats, lines };
}

// slugs: the site's song pages to do (empty: every page with bouquet lines). One commit for all of them.
export async function makeBouquetClips(ws: Workspace, slugs: readonly string[] = [], o: { dryRun?: boolean } = {}, deps: Deps = {}): Promise<ClipsResult> {
  const cfg = websiteConfig(deps.env);
  if (!cfg.token) throw new Error("No WEBSITE_GITHUB_TOKEN in D:\\videomaker\\.env: nothing was made.");
  const branch = deps.branch ?? cfg.branch;
  const site = githubSite(cfg.token, cfg.repo, branch, deps.fetch);
  const { head, base, entries } = await site.tree();
  const onSite = new Map(entries.map((e) => [e.path, e]));
  const pages = (await site.list("content/songs")).filter((p) => p.endsWith(".json")).filter((p) => !slugs.length || slugs.includes(path.basename(p, ".json")));
  const projects = ws.db.select().from(projectTable).all().filter((p) => p.artist === cfg.artist);
  const ctx = deps.context ?? songContext;
  const render = deps.render ?? renderClip;
  const tmp = mkdtempSync(path.join(os.tmpdir(), "lyric-bouquet-clips-"));
  const gh = github(cfg.token, cfg.repo, deps.fetch);
  const tree: { path: string; mode: "100644"; type: "blob"; sha: string }[] = [];
  const pageClips = new Map<string, Map<string, ClipField>>(); // page → its options' clips (by lines), to apply again if the site moved on
  const reports: ClipReport[] = [];
  try {
    for (const file of pages) {
      const buf = await site.read(file);
      if (!buf) continue;
      const raw = buf.toString("utf8");
      const page = JSON.parse(raw) as Record<string, unknown> & { lyricOptions?: Record<string, unknown>[] };
      const opts = Array.isArray(page.lyricOptions) ? page.lyricOptions : [];
      const slug = String(page.slug ?? path.basename(file, ".json"));
      const title = String(page.title ?? slug);
      if (!opts.some((x) => typeof x?.lines === "string" && x.lines.trim())) continue;
      const rep: ClipReport = { slug, title, made: [], same: 0, skipped: [] };
      reports.push(rep);
      const p = projects.find((x) => matchesSong(x.artist, x.title, slugify(x.title), page, path.basename(file, ".json")));
      const c = p ? await ctx(ws, p.id).catch(() => null) : null;
      if (!p || !c?.lines?.length) {
        for (const x of opts) if (typeof x?.lines === "string") rep.skipped.push({ lines: x.lines, why: !p ? "no song in Lyric Studio" : "the lyrics are not timed (Lyrics Sync)" });
        continue;
      }
      let changed = false;
      for (const x of opts) {
        if (typeof x?.lines !== "string" || !x.lines.trim() || x.show === false) continue; // a hidden option: no clip
        const at = findLines(c.lines, sungLines(x.lines));
        if (!at) {
          rep.skipped.push({ lines: x.lines, why: "these lines are not found in this order in the timed lyrics (within 27 s)" });
          continue;
        }
        const cut = planCut(c.lines, at, c.downbeats, c.beats, c.songMs);
        const dest = `${CLIP_DIR}/${slug}-${clipHash(x.lines)}.mp3`;
        const field: ClipField = { src: "/" + dest.replace(/^public\//, ""), from: Math.round(cut.fromMs / 10) / 100, at: Math.round(cut.t0 / 10) / 100, to: Math.round(cut.toMs / 10) / 100 };
        const old = x.clip as ClipField | undefined;
        if (old && old.src === field.src && old.from === field.from && old.at === field.at && old.to === field.to && onSite.has(dest)) {
          rep.same++;
          continue;
        }
        if (!o.dryRun) {
          const out = path.join(tmp, path.basename(dest));
          await render(c.songFile, cut, out);
          const b = await gh.call<{ sha: string }>("POST", "/git/blobs", { content: readFileSync(out).toString("base64"), encoding: "base64" });
          tree.push({ path: dest, mode: "100644", type: "blob", sha: b.sha });
        }
        x.clip = field;
        rep.made.push({ lines: x.lines, clip: field, at: Math.round(cut.t0 / 10) / 100 });
        changed = true;
      }
      if (changed && !o.dryRun) {
        const text = `${JSON.stringify(page, null, 2)}\n`;
        const b = await gh.call<{ sha: string }>("POST", "/git/blobs", { content: Buffer.from(text, "utf8").toString("base64"), encoding: "base64" });
        tree.push({ path: file, mode: "100644", type: "blob", sha: b.sha });
        pageClips.set(file, new Map(opts.filter((x) => x.clip && typeof x.lines === "string").map((x) => [x.lines as string, x.clip as ClipField])));
      }
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  const made = reports.reduce((n, r) => n + r.made.length, 0);
  const skipped = reports.reduce((n, r) => n + r.skipped.length, 0);
  const summary = `${made} clip${made === 1 ? "" : "s"} made${skipped ? `, ${skipped} line${skipped === 1 ? "" : "s"} skipped` : ""} (${reports.length} song${reports.length === 1 ? "" : "s"}).`;
  if (!tree.length || o.dryRun) return { branch, songs: reports, commitUrl: null, summary };
  // One commit. When someone pushed to the branch meanwhile (the song pages are edited there too), the clips go on
  // top of the new head: each page is read again and only its options' clip fields are set (the clips are the same).
  let at = { head, base, tree };
  for (let attempt = 0; ; attempt++) {
    const t = await gh.call<{ sha: string }>("POST", "/git/trees", { base_tree: at.base, tree: at.tree });
    const commit = await gh.call<{ sha: string; html_url?: string }>("POST", "/git/commits", { message: `Lyric Studio: bouquet clips, ${summary}`, tree: t.sha, parents: [at.head] });
    try {
      await gh.call("PATCH", `/git/refs/heads/${encodeURIComponent(branch)}`, { sha: commit.sha, force: false });
      return { branch, songs: reports, commitUrl: commit.html_url ?? `https://github.com/${cfg.repo}/commit/${commit.sha}`, summary };
    } catch (e) {
      if ((e as { status?: number }).status !== 422 || attempt >= 4) throw e;
    }
    const fresh = githubSite(cfg.token, cfg.repo, branch, deps.fetch);
    const now = await fresh.tree();
    const next = tree.filter((e) => !pageClips.has(e.path));
    for (const [file, clips] of pageClips) {
      const buf = await fresh.read(file);
      if (!buf) continue;
      const page = JSON.parse(buf.toString("utf8")) as { lyricOptions?: Record<string, unknown>[] };
      for (const x of page.lyricOptions ?? []) if (typeof x?.lines === "string" && clips.has(x.lines)) x.clip = clips.get(x.lines);
      const b = await gh.call<{ sha: string }>("POST", "/git/blobs", { content: Buffer.from(`${JSON.stringify(page, null, 2)}\n`, "utf8").toString("base64"), encoding: "base64" });
      next.push({ path: file, mode: "100644", type: "blob", sha: b.sha });
    }
    at = { head: now.head, base: now.base, tree: next };
  }
}
