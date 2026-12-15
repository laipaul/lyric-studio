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
export type ClipField = { src: string; from: number; to: number };

const norm = (s: string) => s.replace(/^\s*\*\s*/, "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
// The sung words of an option: its lines without {name} (and the comma beside it).
export const sungLines = (lines: string) =>
  lines.replace(/\r/g, "").split("\n").map((l) => l.replace(/,?\s*\{name\}\s*$/g, "").replace(/\{name\}\s*,?\s*/g, "").trim()).filter(Boolean);
export const clipHash = (lines: string) => createHash("sha1").update(lines, "utf8").digest("hex").slice(0, 8);

// Where the option is sung: its lines as consecutive lines of the song (the first place they all match).
export function findLines(song: readonly ClipLine[], option: readonly string[]): { first: number; last: number } | null {
  const want = option.map(norm);
  for (let i = 0; i + want.length <= song.length; i++) {
    if (want.every((w, k) => norm(song[i + k].text) === w)) return { first: i, last: i + want.length - 1 };
  }
  return null;
}

// The cut (all in ms of the song). downbeats: bar starts; beats: every beat (for the fallback start).
export function planCut(song: readonly ClipLine[], at: { first: number; last: number }, downbeats: readonly number[], beats: readonly number[], songMs: number): ClipCut {
  const first = song[at.first];
  const last = song[at.last];
  const t0 = first.startMs;
  const nextStart = song[at.last + 1]?.startMs ?? songMs;
  const t1 = last.sungEndMs !== undefined ? Math.min(last.sungEndMs, nextStart) : Math.min(nextStart, last.startMs + 6000);
  // The previous line's last sung moment: nobody may be singing at the start.
  const prev = song[at.first - 1];
  const prevEnd = prev ? (prev.sungEndMs ?? Math.max(prev.startMs, ...(prev.words ?? []).map((w) => w.startMs)) + 700) : 0;
  const bars = [...downbeats].sort((a, b) => a - b);
  const bar = (() => {
    const gaps = bars.slice(1).map((d, i) => d - bars[i]).filter((g) => g > 800 && g < 6000).sort((a, b) => a - b);
    return gaps[Math.floor(gaps.length / 2)] ?? 2000;
  })();
  const target = t0 - 3500;
  const okFrom = bars.filter((d) => d >= Math.max(0, t0 - 6000) && d <= t0 - 400 && d >= prevEnd);
  let fromMs: number;
  if (okFrom.length) fromMs = okFrom.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a));
  else {
    const beat = [...beats].sort((a, b) => a - b).find((b) => b >= prevEnd && b <= t0 - 200);
    fromMs = beat ?? Math.max(0, Math.min(prevEnd, t0 - 200));
  }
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
        if (typeof x?.lines !== "string" || !x.lines.trim()) continue;
        const at = findLines(c.lines, sungLines(x.lines));
        if (!at) {
          rep.skipped.push({ lines: x.lines, why: "these lines are not found, in this order, in the timed lyrics" });
          continue;
        }
        const cut = planCut(c.lines, at, c.downbeats, c.beats, c.songMs);
        const dest = `${CLIP_DIR}/${slug}-${clipHash(x.lines)}.mp3`;
        const field: ClipField = { src: "/" + dest.replace(/^public\//, ""), from: Math.round(cut.fromMs / 10) / 100, to: Math.round(cut.toMs / 10) / 100 };
        const old = x.clip as ClipField | undefined;
        if (old && old.src === field.src && old.from === field.from && old.to === field.to && onSite.has(dest)) {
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
      }
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  const made = reports.reduce((n, r) => n + r.made.length, 0);
  const skipped = reports.reduce((n, r) => n + r.skipped.length, 0);
  const summary = `${made} clip${made === 1 ? "" : "s"} made${skipped ? `, ${skipped} line${skipped === 1 ? "" : "s"} skipped` : ""} (${reports.length} song${reports.length === 1 ? "" : "s"}).`;
  if (!tree.length || o.dryRun) return { branch, songs: reports, commitUrl: null, summary };
  const t = await gh.call<{ sha: string }>("POST", "/git/trees", { base_tree: base, tree });
  const commit = await gh.call<{ sha: string; html_url?: string }>("POST", "/git/commits", { message: `Lyric Studio: bouquet clips, ${summary}`, tree: t.sha, parents: [head] });
  await gh.call("PATCH", `/git/refs/heads/${encodeURIComponent(branch)}`, { sha: commit.sha, force: false });
  return { branch, songs: reports, commitUrl: commit.html_url ?? `https://github.com/${cfg.repo}/commit/${commit.sha}`, summary };
}
