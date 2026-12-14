// pnpm lyrics:check-sung ["<song folder name>" ...] [--model <faster-whisper model>]
//   e.g. pnpm lyrics:check-sung "Wedding Day" "Here With Me"
// The speech model is large-v3-turbo (14 Dec 2026, Paul: "yes download the bigger speech model"; ~1.6 GB, downloaded
// once into services\audio\models\faster-whisper): far fewer mishearings than "small" (the app's vocal-start check).
// --model small (or any faster-whisper name) uses another one; the recognised words are cached per model.
// (14 Dec 2026, Paul: "if I add the vocal stem can you do a mass check of the lyrics vs vocal stem?")
// For every Life Lyrics song with a vocal stem (or the songs named): speech recognition (faster-whisper, the
// first_words pass of the vocal-start check) on the stem, lined up on the song, in each lyric line's own time
// (from the stored Lyrics Sync timing), compared word by word with the line as written (src/sung-words.ts).
// Lines the aligner was unsure of are listed too. One report for all songs:
// workspace\lyrics-check\sung-words-<date>.md and .csv.
// Read only: the lyrics, the timing files (aligned-*.lrc, hints.lrc) and the stems are never changed. The
// recognised words are cached per song, stem and line times in .studio\lyrics\heard-<key>.json.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import { openWorkspace, project as projectTable, resolveWorkspaceDir, type Workspace } from "@lyric/db";

import { DEMUCS, ensureAlignment, isRemovedSong, matchReport, resolveVoiceSource, runFirstWordsCommand, songPathsById, songProjectById, stemArgument, storedLanguage, voiceKey, type AlignRunner, type Alignment, type VoiceSource } from "../src/node";
import { checkSungLine } from "../src/sung-words";

const ARTIST = "Life Lyrics";
const MAX_WINDOW_MS = 30_000;
const PAD_MS = 400; // around each line: the singing may start a little early or end late
const DEFAULT_MODEL = "large-v3-turbo";

type Row = { song: string; line: number; time: string; lyric: string; heard: string; likely: boolean; reason: string };
type SongResult = { song: string; lines: number; flagged: number; seconds: number; note?: string };

const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;
const noAligning: AlignRunner = async () => {
  throw new Error("no Lyrics Sync timing yet");
};

// The stored timing for the lyrics as they are: on the stem first, else on the app's own separation (never aligns).
async function storedTiming(ws: Workspace, id: string, voice: VoiceSource): Promise<Alignment | null> {
  const sp = songProjectById(ws, id);
  const paths = songPathsById(ws, id);
  const hint = paths.hints && existsSync(paths.hints) ? paths.hints : undefined;
  for (const v of voice.kind === "stem" ? [voice, DEMUCS] : [DEMUCS]) {
    try {
      return await ensureAlignment(ws, sp, { lyricsTxt: paths.lyricsTxt, hint, lang: storedLanguage(paths.store), durationMs: sp.project.duration_ms ?? 600_000, align: noAligning, voice: v });
    } catch {
      // not timed on this voice: the next one
    }
  }
  return null;
}

async function checkSong(ws: Workspace, id: string, rows: Row[]): Promise<SongResult> {
  const t0 = Date.now();
  const sp = songProjectById(ws, id);
  const paths = songPathsById(ws, id);
  const name = path.basename(paths.root);
  const done = (lines: number, flagged: number, note?: string): SongResult => ({ song: name, lines, flagged, seconds: Math.round((Date.now() - t0) / 1000), note });
  if (paths.instrumental) return done(0, 0, "instrumental");
  const voice = await resolveVoiceSource(ws, sp);
  if (voice.kind !== "stem") return done(0, 0, voice.message ?? "no vocal stem");
  const alignment = await storedTiming(ws, id, voice);
  if (!alignment) return done(0, 0, "no Lyrics Sync timing yet: open Prepare → Lyrics Sync (or run pnpm make) once");
  const lines = alignment.lines;
  const windows: [number, number, number][] = lines.map((l, i) => {
    const from = Math.max(0, l.start_ms - PAD_MS);
    return [i + 1, from, Math.min(from + MAX_WINDOW_MS, Math.max(l.end_ms, l.start_ms + 1500) + PAD_MS)];
  });
  const lang = alignment.report?.lang ?? "en";
  const model = process.env.FIRST_WORDS_MODEL ?? DEFAULT_MODEL;
  const key = createHash("sha256").update(`heard|v1|${sp.songHash}|${voiceKey(voice)}|${JSON.stringify(windows)}|${lang}|${model}`).digest("hex").slice(0, 12);
  const file = path.join(paths.store, `heard-${key}.json`);
  if (!existsSync(file)) {
    mkdirSync(paths.store, { recursive: true });
    const tmp = path.join(paths.store, `.heard-${key}.${process.pid}.part`);
    try {
      await runFirstWordsCommand({ song: sp.songFile, windows, lang, out: tmp, stem: stemArgument(voice) });
      renameSync(tmp, file);
    } catch (error) {
      rmSync(tmp, { force: true });
      return done(lines.length, 0, `speech recognition failed: ${(error as Error).message.split("\n").pop()}`);
    }
  }
  const heard = new Map<number, string>();
  for (const w of (JSON.parse(readFileSync(file, "utf8")) as { windows: { line: number; words: { text: string }[] }[] }).windows) heard.set(w.line, w.words.map((x) => x.text).join(" "));
  const reports = matchReport(lines, alignment.report);
  const low = alignment.report?.low_confidence ?? 0.5;
  let flagged = 0;
  lines.forEach((l, i) => {
    const h = heard.get(i + 1) ?? "";
    const c = checkSungLine(l.text, h);
    const conf = reports[i]?.confidence;
    // A line the aligner was unsure of, unless every word was heard in its time (then the timing is right).
    const unsure = conf !== undefined && conf < low && !reports[i]?.checked_by_ear && c.missing.length > 0;
    if (!c.flag && !unsure) return;
    flagged++;
    rows.push({ song: name, line: i + 1, time: clock(l.start_ms), lyric: l.text, heard: h, likely: c.likely, reason: [c.flag ? c.reason : "", unsure ? `low timing confidence (${conf!.toFixed(2)})` : ""].filter(Boolean).join("; ") });
  });
  return done(lines.length, flagged);
}

async function main() {
  const args = process.argv.slice(2);
  const m = args.indexOf("--model");
  // first_words.py reads FIRST_WORDS_MODEL; the script runs it with this process's environment
  process.env.FIRST_WORDS_MODEL = m >= 0 && args[m + 1] ? args[m + 1] : (process.env.FIRST_WORDS_MODEL ?? DEFAULT_MODEL);
  const named = args.filter((a, i) => a !== "--model" && (m < 0 || i !== m + 1)).map((a) => a.toLowerCase());
  const ws = openWorkspace(resolveWorkspaceDir());
  try {
    const songs = ws.db
      .select()
      .from(projectTable)
      .all()
      .filter((p) => p.artist === ARTIST && !isRemovedSong(p.folder))
      .map((p) => ({ id: p.id, paths: songPathsById(ws, p.id) }))
      .filter(({ paths }) => !paths.legacy && (named.length ? named.includes(path.basename(paths.root).toLowerCase()) : !!paths.vocals && existsSync(paths.vocals)))
      .sort((a, b) => path.basename(a.paths.root).localeCompare(path.basename(b.paths.root)));
    if (!songs.length) {
      console.error(named.length ? "None of those song folders was found under songs\\Life Lyrics." : "No Life Lyrics song has a vocal stem yet.");
      process.exit(1);
    }
    const rows: Row[] = [];
    const results: SongResult[] = [];
    for (const s of songs) {
      process.stdout.write(`${path.basename(s.paths.root)} … `);
      const r = await checkSong(ws, s.id, rows).catch((error: Error) => ({ song: path.basename(s.paths.root), lines: 0, flagged: 0, seconds: 0, note: error.message }));
      results.push(r);
      console.log(r.note ? `skipped (${r.note})` : `${r.flagged} of ${r.lines} lines to listen to (${r.seconds} s)`);
    }
    const date = new Date().toISOString().slice(0, 10);
    const dir = path.join(ws.dir, "lyrics-check");
    mkdirSync(dir, { recursive: true });
    const csvCell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    writeFileSync(path.join(dir, `sung-words-${date}.csv`), "﻿" + [["Song", "Line", "Time", "Lyric as written", "Heard", "Likely different", "Reason"], ...rows.map((r) => [r.song, r.line, r.time, r.lyric, r.heard, r.likely ? "yes" : "", r.reason])].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n");
    const md: string[] = [`# Lyrics vs vocal stem — ${date}`, "", "Each line's words as written, next to what speech recognition heard on the vocal stem in that line's time. A flag means: listen to this line. Speech recognition mishears sung words too, so not every flag is a mistake in the lyrics: start with the lines marked likely different (two or more words not heard).", "", "| Song | Lines | To listen to | Note |", "|---|---|---|---|"];
    for (const r of results) md.push(`| ${r.song} | ${r.lines || "–"} | ${r.note ? "–" : r.flagged} | ${r.note ?? `${r.seconds} s`} |`);
    for (const r of results.filter((x) => x.flagged)) {
      md.push("", `## ${r.song}`, "", "| Line | Time | As written | Heard | Why |", "|---|---|---|---|---|");
      for (const x of rows.filter((y) => y.song === r.song)) md.push(`| ${x.line} | ${x.time} | ${x.lyric.replace(/\|/g, "/")} | ${x.heard.replace(/\|/g, "/") || "—"} | ${x.likely ? "**likely different** · " : ""}${x.reason} |`);
    }
    writeFileSync(path.join(dir, `sung-words-${date}.md`), md.join("\n") + "\n");
    console.log(`\nReport: ${path.join(dir, `sung-words-${date}.md`)} (and .csv)`);
  } finally {
    ws.close();
  }
}

void main();
