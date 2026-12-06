// The Lyrics tab (Step 5c.2): every lyric line with its time stamp (the stored alignment), where it
// starts now (after the vocal-start check and hand-set times), what the viewer sees (when it fades in,
// is readable and leaves, by the same code as the render), confidence, the vocal-start check's
// verdict, and lines of lyrics.txt that look like labels, titles or credits. Saving nudges writes
// hand-set lines into hints.lrc (the stored alignment is kept); editing the text keeps the old
// lyrics.txt in .studio\replaced\ (words changed = aligned again on the next make).
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

import { absPath, beat as beatTable, probeMedia, project as projectTable, type Workspace } from "@lyric/db";
import { eq } from "drizzle-orm";

import { clockText } from "../section";
import { anchorProblems, checkAnchors, type AnchorSpec, type GapOrder } from "../anchors";
import { applyDownbeatOffset } from "../beats";
import { lyricFrames, rawLyric, type RenderBase } from "../compose";
import { VIDEO } from "../config";
import { applyHandTimes, parseHandTimes, resolveHandTimes, withHandTimes } from "../hand-times";
import { HOOK_MARKER, normalizeLyric, retextLrcLine, type TimedLine } from "../lrc";
import { STRETCHED_WORD_MS, applyGuard, flagReason, likelyStart, type GuardMove } from "../vocal-guard";
import { CHECKED_BY_EAR_FILE, checkedByEar, type EarCheck } from "../checked-by-ear";
import { loadBrand } from "./brand";
import { loadFontCatalog } from "./font-catalog";
import { songAssets } from "./assets";
import type { AssetLabels } from "../labels";
import { songLabels } from "./story-line";
import { syncCollection } from "./collection";
import { keepReplaced, rememberedCollection } from "./project-settings";
import { setClipOmit } from "./clip-edits";
import { readRecipe, writeRecipe } from "./recipe";
import { songPathsById } from "./song-folder";
import { itemLabel, readPictures, songFolder } from "./animate";
import { dismissHandReset, noteHandTimesSaved, readHandRecord, resetAllHandTimes, resetHandTimesMadeBeforeStem, undoHandReset, type HandReset } from "./hand-reset";
import { DEMUCS, resolveVoiceSource, voiceKey } from "./voice-source";
import { readTextboard, writeTextboard } from "./textboard";
import { alignKey, applyHandSet, ensureAlignment, matchReport, wordsOfLyrics, type AlignRunner, type Alignment, type VocalGuard } from "./song-project";

export type LyricsLine = {
  number: number;
  text: string;
  isHook: boolean;
  alignedMs: number; // the stored alignment's stamp
  startMs: number; // where it starts now
  source: "alignment" | "vocal-start check" | "hand";
  confidence: number | null;
  lowConfidence: boolean;
  check: VocalGuard["check"]["lines"][number] | null; // the vocal-start check of the last pnpm make (if it checked this line)
  flagged: string | null; // why it is flagged for review (technical, for a tooltip)
  flagReason: string | null; // the same in plain words
  likelyStartMs: number | null; // a flagged line's likely start (two signals within ~1 s agree; the earlier one): the one-click "Use ..."
  screen: { fadeInMs: number | null; readableMs: number; leaveMs: number }; // what the viewer sees (song time)
  sungEndMs: number | null;
  checkedByEar: string | null; // when the user checked it by ear (still the same alignment, words and start)
  checkLapsed: boolean; // checked by ear before, but the alignment, words or start changed since
  handPushed: { fromMs: number; because: number } | null; // not set by hand, but moved behind the hand-set line `because`
  handSkipped: { ms: number; why: string } | null; // a start set by hand for this line that is NOT used, and why (plain words)
};

export type LabelFlag = { line: number; text: string; why: string }; // a line of lyrics.txt (1-based)

export type LyricsView = {
  title: string;
  lyricsText: string;
  labels: LabelFlag[];
  lines: LyricsLine[] | null; // null: no stored alignment yet
  why: string | null; // why there are no lines
  checkRan: boolean; // the vocal-start check's record exists for this alignment
  song: string | null; // workspace-relative song file (for the audio preview)
  vocals: boolean;
  leadMs: number;
  gap: { hideMs: number; leadInMs: number };
  hintsFile: string | null; // workspace-relative
  replaced: { file: string; at: string; lines: number }[]; // earlier lyrics.txt versions (newest first)
  instrumental: boolean; // the text is the story.txt of an instrumental (timed by the app, never aligned)
  anchors: AnchorsView;
  assetLabels: AssetLabels; // the song's labels (labels.ts): S1, S2… on the singing lines, a B-roll anchor its Storyboard number
  voice: "stem" | "demucs" | null; // what the timing listens to (null: no stored alignment)
  handReset: HandReset | null; // hand-set starts just reset (notice with Undo)
};

const LOW = 0.5;
const SECTION = /^(intro|outro|verse|chorus|pre[- ]?chorus|post[- ]?chorus|bridge|hook|refrain|couplet|pont|instrumental|solo|interlude|break|drop|breakdown|ad[- ]?libs?)\b[\s\d:.#-]*$/i;

// Lines of lyrics.txt that are probably not sung: section labels, repeat marks, credits, the title at the top.
export function labelLines(lyricsText: string, title: string, artist: string): LabelFlag[] {
  const lines = lyricsText.replace(/^﻿/, "").split(/\r?\n/);
  const out: LabelFlag[] = [];
  const firstText = lines.findIndex((l) => l.trim());
  const key = (s: string) => normalizeLyric(s);
  const titleKey = key(title);
  lines.forEach((raw, i) => {
    const t = raw.trim().replace(HOOK_MARKER, "").trim();
    if (!t) return;
    let why: string | null = null;
    if (/^[[(].*[\])]$/.test(t)) why = "a label in brackets (e.g. [Chorus])";
    else if (SECTION.test(t.replace(/:$/, ""))) why = "a section label (verse, chorus, bridge, ...)";
    else if (/^\(?x\s?\d+\)?$/i.test(t) || /^\d+\s?x$/i.test(t)) why = "a repeat mark";
    else if (/\b(written|lyrics|words|music|produced|composed|mixed|mastered|arranged)\s+by\b/i.test(t) || /©|\bcopyright\b|all rights reserved/i.test(t)) why = "a credit line";
    else if (i === firstText && titleKey && (key(t) === titleKey || key(t) === key(`${title} ${artist}`) || key(t) === key(`${artist} ${title}`))) {
      const elsewhere = lines.some((o, k) => k !== i && key(o.replace(HOOK_MARKER, "")) === key(t));
      if (!elsewhere) why = "the song title at the top";
    }
    if (why) out.push({ line: i + 1, text: t, why });
  });
  return out;
}

const refuse: AlignRunner = async () => {
  throw new Error("no stored alignment");
};

// The song's stored alignment for its current lyrics.txt and hints (en, else fr); never aligns.
async function storedAlignment(ws: Workspace, projectId: string): Promise<{ alignment: Alignment; hints: string | null; lang: string } | null> {
  const p = ws.db.select().from(projectTable).where(eq(projectTable.id, projectId)).get();
  if (!p?.audio_path || !p.audio_hash) return null;
  const paths = songPathsById(ws, projectId);
  if (!existsSync(paths.lyricsTxt)) return null;
  const hints = paths.hints && existsSync(paths.hints) ? paths.hints : null;
  const sp = { project: p, songFile: absPath(ws, p.audio_path), songHash: p.audio_hash, created: false };
  // The vocal stem's alignment when there is one; until it is made (a new vocals.wav is being aligned),
  // the one on the vocals the app separated.
  const voice = await resolveVoiceSource(ws, sp);
  for (const v of voice.kind === "stem" ? [voice, DEMUCS] : [voice]) {
    for (const lang of ["en", "fr"]) {
      try {
        const alignment = await ensureAlignment(ws, sp, { lyricsTxt: paths.lyricsTxt, hint: hints ?? undefined, lang, durationMs: p.duration_ms ?? 600_000, align: refuse, voice: v });
        return { alignment, hints, lang };
      } catch {
        // not aligned in this language
      }
    }
  }
  return null;
}

// The stored alignment's lines with their word starts (song ms), for the timing script; null when there is none. Never throws.
export async function storedLineWords(ws: Workspace, projectId: string): Promise<{ text: string; startMs: number; words: { text: string; startMs: number }[]; sungEndMs?: number }[] | null> {
  try {
    const stored = await storedAlignment(ws, projectId);
    if (!stored) return null;
    return stored.alignment.lines.map((l) => ({
      text: l.text,
      startMs: l.start_ms,
      words: (l.words ?? []).map((w) => ({ text: w.text, startMs: w.start_ms })),
      ...(l.sung_end_ms !== undefined ? { sungEndMs: l.sung_end_ms } : {}),
    }));
  } catch {
    return null;
  }
}

// Story anchors in the Lyrics tab: the song.json list, the clips it can choose from (the song's own and
// its collections, with thumbnails) and what will clash, per line.
// from: "song" (the song's own clips), "creation" (Creation's Animate takes, as takes), "singing" (singing takes: named on
// their lines, never offered as a plain clip: out of their lines their lips are out of time) or the collection.
// take: a Creation take ("studio-sweater · Take 6"); with sent null it is not in the Storyboard yet and `name` is
// "creation:<picture>#<n>" (choosing it sends it first). video: its file (workspace-relative) when there is no thumbnail.
export type AnchorClip = { name: string; label?: string | null; thumb: string | null; kind: "video" | "photo"; durationMs: number; orientation: string; from: string; take?: { picture: string; n: number; sent: string | null }; video?: string | null };
export const CREATION_CLIP = /^creation:(.+)#(\d+)$/;
export type AnchorsView = { list: AnchorSpec[]; gapOrder: GapOrder | null; clips: AnchorClip[]; problems: { line: number; problem: string }[]; collections: string[] };

export async function anchorClips(ws: Workspace, projectId: string): Promise<{ clips: AnchorClip[]; collections: string[] }> {
  const paths = songPathsById(ws, projectId);
  const recipe = readRecipe(paths.recipe);
  const remembered = rememberedCollection(ws, projectId);
  const collections = recipe.collections ?? (remembered ? [remembered.name] : []);
  const own = await songAssets(ws, projectId);
  // Creation's takes (Paul, 21 Nov 2026: "I want to show the take, not the clip"): an Animate take is offered as a take of
  // its picture, sent or not; a singing take is named but not offered. The song's other clips stay "song".
  const { dir: pictures } = songFolder(ws, projectId);
  const board = existsSync(pictures) ? readPictures(pictures).pictures : {};
  const fromTake = new Map<string, { picture: string; n: number; singing: boolean; label: string }>();
  const unsent: AnchorClip[] = [];
  for (const [picture, rec] of Object.entries(board)) {
    for (const t of rec.takes) {
      const label = `${rec.label ?? path.parse(picture).name} · ${t.label ?? `Take ${t.n}`}`;
      // A sent clip that is no longer in the song's clips (removed) counts as not sent (an Animate take only).
      const sentName = t.sent ?? t.clip;
      const sent = sentName && (t.kind === "lipsync" || own.clips.some((c) => c.name.toLowerCase() === sentName.toLowerCase())) ? sentName : undefined;
      if (sent) fromTake.set(sent.toLowerCase(), { picture, n: t.n, singing: t.kind === "lipsync", label: t.kind === "lipsync" ? (itemLabel(rec, t.n) ?? label) : label });
      else if (t.kind !== "lipsync" && t.status === "done" && t.file && existsSync(path.join(pictures, t.file))) {
        const info = await probeMedia(path.join(pictures, t.file)).catch(() => null);
        const w = info?.width ?? 9;
        const h = info?.height ?? 16;
        unsent.push({ name: `creation:${picture}#${t.n}`, label, thumb: null, video: path.relative(ws.dir, path.join(pictures, t.file)).split(path.sep).join("/"), kind: "video", durationMs: info?.durationMs ?? (t.seconds ?? 5) * 1000, orientation: Math.abs(w - h) <= Math.max(w, h) * 0.02 ? "square" : h > w ? "vertical" : "horizontal", from: "creation", take: { picture, n: t.n, sent: null } });
      }
    }
  }
  const clips: AnchorClip[] = own.clips.filter((c) => !c.duplicateOf).map((c) => {
    const t = fromTake.get(c.name.toLowerCase());
    const base: AnchorClip = { name: c.name, label: c.label ?? null, thumb: c.thumb, kind: c.kind, durationMs: c.durationMs, orientation: c.orientation, from: "song", video: c.kind === "video" ? c.file : null };
    if (!t) return base;
    return t.singing ? { ...base, label: c.label ?? t.label, from: "singing" } : { ...base, label: t.label, from: "creation", take: { picture: t.picture, n: t.n, sent: c.name } };
  });
  clips.push(...unsent);
  for (const name of collections) {
    try {
      const sync = await syncCollection(ws, { name, prepare: false, ...(remembered?.name === name && remembered.folder ? { folder: remembered.folder } : {}) });
      for (const src of sync.sources) {
        if (clips.some((c) => c.name.toLowerCase() === src.name.toLowerCase())) continue;
        const photo = /\.(jpe?g|png|webp)$/i.test(src.name);
        const w = src.clip.width;
        const h = src.clip.height;
        clips.push({ name: src.name, thumb: src.clip.thumb_path, kind: photo ? "photo" : "video", durationMs: photo ? 0 : src.clip.duration_ms, orientation: Math.abs(w - h) <= Math.max(w, h) * 0.02 ? "square" : h > w ? "vertical" : "horizontal", from: name });
      }
    } catch {
      // A collection folder that is gone: its clips are not offered (make says so when it runs).
    }
  }
  return { clips, collections };
}

// Saves the anchors (and the gap order) in song.json; every other setting stays as it is.
export function saveAnchors(ws: Workspace, projectId: string, anchors: unknown, gapOrder?: GapOrder | null): AnchorSpec[] {
  const checked = checkAnchors(anchors);
  if (checked.problems.length) throw new Error(checked.problems.join("; "));
  const paths = songPathsById(ws, projectId);
  if (!paths.recipe) throw new Error("This song has no song folder yet (migrate it first).");
  const recipe = readRecipe(paths.recipe);
  const byLine = new Map(checked.anchors.map((a) => [a.line, a])); // one anchor per line (the last one given)
  const list = [...byLine.values()].sort((a, b) => a.line - b.line);
  const next = { ...recipe, anchors: list.length ? list : undefined };
  if (gapOrder !== undefined) next.gapOrder = gapOrder ?? undefined;
  writeRecipe(paths.recipe, next);
  // A singing clip taken off its line (removed, or replaced by another) is set to Omit: out of its line its lips would
  // be out of time. It stays in the Storyboard and Creation (Use brings it back).
  const stillSinging = new Set(list.filter((a) => a.sync !== undefined).map((a) => a.clip.toLowerCase()));
  for (const old of recipe.anchors ?? []) {
    if (old.sync === undefined || stillSinging.has(old.clip.toLowerCase())) continue;
    try {
      setClipOmit(paths.root, old.clip, true);
    } catch {
      // not a song clip any more
    }
  }
  return list;
}

export async function lyricsView(ws: Workspace, projectId: string): Promise<LyricsView> {
  const p = ws.db.select().from(projectTable).where(eq(projectTable.id, projectId)).get();
  if (!p) throw new Error("Song not found.");
  const paths = songPathsById(ws, projectId);
  const lyricsText = existsSync(paths.lyricsTxt) ? readFileSync(paths.lyricsTxt, "utf8") : "";
  const brand = loadBrand(ws.dir, loadFontCatalog(ws.dir), p.artist).brand;
  const gap = { hideMs: Math.round(brand.motion.gapHideS * 1000), leadInMs: Math.round(brand.motion.gapLeadInS * 1000) };
  const leadMs = 250;
  const replacedDir = path.join(paths.root, ".studio", "replaced");
  const replaced = existsSync(replacedDir)
    ? readdirSync(replacedDir)
        .filter((f) => (paths.instrumental ? /-story\.txt$/.test(f) : EARLIER_LYRICS.test(f) && !/-story\.txt$/.test(f))) // the lyrics under any name
        .sort()
        .reverse()
        .map((f) => ({ file: f, at: statSync(path.join(replacedDir, f)).mtime.toISOString(), lines: readFileSync(path.join(replacedDir, f), "utf8").split(/\r?\n/).filter((l) => l.trim()).length }))
    : [];
  const base = {
    title: p.title,
    lyricsText,
    labels: paths.instrumental ? [] : labelLines(lyricsText, p.title, p.artist),
    instrumental: paths.instrumental,
    song: p.audio_path ?? null,
    vocals: false,
    leadMs,
    gap,
    hintsFile: paths.hints ? path.relative(ws.dir, paths.hints).split(path.sep).join("/") : null,
    replaced,
    assetLabels: songLabels(ws, projectId),
    voice: null as LyricsView["voice"],
    handReset: null as HandReset | null,
  };
  const recipe = readRecipe(paths.recipe);
  const choice = await anchorClips(ws, projectId);
  const anchors: AnchorsView = { list: recipe.anchors ?? [], gapOrder: recipe.gapOrder ?? null, clips: choice.clips, collections: choice.collections, problems: [] };
  const current = await currentLines(ws, projectId);
  if (!current) return { ...base, anchors, lines: null, why: "This song has no stored alignment for its current lyrics.txt yet: Time the lyrics again (above) or make a video, then its lines appear here.", checkRan: false };
  const { alignment, hand, guard, moves, lines, ear } = current;
  base.voice = alignment.voice?.kind ?? "demucs";
  base.handReset = paths.hints ? (readHandRecord(paths.hints)?.reset ?? null) : null;
  const valid = checkedByEar(ear, alignment.lrcHash, lines);
  const reports = matchReport(alignment.lines, alignment.report);
  const frames = lyricFrames({ plan: { start_frame: 0 }, lyrics: lines.map((l) => rawLyric(l)) } as unknown as RenderBase, leadMs, p.lyrics_offset_ms, true, gap);
  const ms = (f: number) => Math.round((f * 1000) / VIDEO.fps);
  const out: LyricsLine[] = lines.map((l, i) => {
      const check = guard?.check?.lines.find((c) => c.number === i + 1) ?? null;
      const flagged = !hand.skip.has(i) && check?.result === "flagged for review" ? check.why : null;
      const flaggedCheck = flagged !== null && check ? { stampMs: check.stamp_ms, voiceMs: check.voice_ms, wordsMs: check.words_ms, durationMs: check.duration_ms } : null;
      const pushedHere = hand.pushed.find((k) => k.index === i);
      const skippedHere = hand.skipped.find((k) => k.line === i + 1);
      const heldNote = !!check && check.first_word_ms !== null && check.first_word_ms >= STRETCHED_WORD_MS && (l.isHook || i === lines.length - 1);
      const likely = flaggedCheck ? likelyStart(flaggedCheck) : null;
      const confidence = reports[i]?.confidence ?? null;
      return {
        number: i + 1,
        text: l.text,
        isHook: l.isHook,
        alignedMs: alignment.lines[i].start_ms,
        startMs: l.start_ms,
        source: hand.skip.has(i) ? "hand" : moves.some((m) => m.index === i) ? "vocal-start check" : "alignment",
        confidence,
        lowConfidence: confidence !== null && confidence < LOW,
        check,
        flagged,
        flagReason: flaggedCheck ? flagReason(flaggedCheck, heldNote) : null,
        likelyStartMs: likely !== null && (i + 1 >= lines.length || likely < lines[i + 1].start_ms) ? likely : null, // never past the next line
        screen: { fadeInMs: frames[i].enterFrame !== undefined ? ms(frames[i].enterFrame!) : null, readableMs: ms(frames[i].startFrame), leaveMs: ms(frames[i].endFrame) },
        sungEndMs: l.sung_end_ms ?? null,
        checkedByEar: valid.has(i) ? (ear.find((c) => c.number === i + 1)?.at ?? null) : null,
        checkLapsed: !valid.has(i) && ear.some((c) => c.number === i + 1),
        handPushed: pushedHere ? { fromMs: pushedHere.fromMs, because: pushedHere.because } : null,
        handSkipped: skippedHere ? { ms: skippedHere.ms, why: skippedHere.why } : null,
      };
    });
  // What the anchors will clash on (the same rules as pnpm make; per platform more can follow).
  const beats = applyDownbeatOffset(
    ws.db.select().from(beatTable).where(eq(beatTable.project_id, projectId)).all().sort((a, b) => a.time_ms - b.time_ms).map((b) => ({ time_ms: b.time_ms, strength: b.strength, is_downbeat: b.is_downbeat })),
    p.downbeat_offset ?? 0,
  );
  anchors.problems = anchorProblems(
    anchors.list,
    new Map(out.map((l) => [l.number, { text: l.text, shownMs: l.screen.readableMs, sungEndMs: l.sungEndMs ?? l.screen.leaveMs }])),
    new Map(anchors.clips.map((c) => [c.name.toLowerCase(), c.kind === "photo" ? null : c.durationMs])),
    beats.filter((b) => b.is_downbeat).map((b) => b.time_ms),
  );
  return { ...base, anchors, why: null, checkRan: !!guard?.check, lines: out };
}

// The lines as the next video has them: the stored alignment, the hand-set starts (hints.lrc) and the
// vocal-start check's moves of the last make (hand-set lines are left alone); the "checked by ear" marks.
async function currentLines(ws: Workspace, projectId: string) {
  const stored = await storedAlignment(ws, projectId);
  if (!stored) return null;
  const { alignment, hints } = stored;
  const hand = applyHandSet(alignment, hints ?? undefined);
  const dir = path.dirname(alignment.lrcFile);
  const record = path.join(dir, `guard-${alignment.lrcHash.slice(0, 12)}.json`);
  const guard = existsSync(record) ? (JSON.parse(readFileSync(record, "utf8")) as { moves: VocalGuard["moves"]; check?: VocalGuard["check"] }) : null;
  const moves: GuardMove[] = (guard?.moves ?? [])
    .filter((m) => !hand.skip.has(m.number - 1))
    .map((m) => ({ index: m.number - 1, fromMs: m.from_ms, toMs: m.to_ms, ...(m.shortens_previous ? { shortensPrevious: true } : {}) }));
  const lines: TimedLine[] = applyGuard(hand.alignment.lines, moves);
  const earFile = path.join(dir, CHECKED_BY_EAR_FILE);
  const ear = existsSync(earFile) ? (JSON.parse(readFileSync(earFile, "utf8")) as EarCheck[]) : [];
  return { alignment, hand, guard, moves, lines, ear, earFile };
}

// "Checked by ear" on a line (or off again): kept with the song for this alignment, words and start.
export async function setCheckedByEar(ws: Workspace, projectId: string, number: number, checked: boolean, now = new Date()): Promise<void> {
  const current = await currentLines(ws, projectId);
  if (!current) throw new Error("This song has no stored alignment yet: make a video first.");
  const line = current.lines[number - 1];
  if (!line) throw new Error(`There is no line ${number}.`);
  const others = current.ear.filter((c) => c.number !== number);
  const next = checked ? [...others, { number, text: line.text, lrc: current.alignment.lrcHash, start_ms: line.start_ms, at: now.toISOString() }] : others;
  writeFileSync(current.earFile, `${JSON.stringify(next.sort((a, b) => a.number - b.number), null, 2)}\n`);
}

// The Lyrics tab's Save: hand-set starts for these lines (null = back to the alignment / check) in hints.lrc.
// The old hints.lrc is kept in .studio\replaced\. Returns how many lines are set by hand now.
export async function saveHandTimes(ws: Workspace, projectId: string, changes: readonly { number: number; ms: number | null }[]): Promise<number> {
  return (await saveHandTimesChecked(ws, projectId, changes)).handSet;
}

// The same, and what the Lyrics tab says after a Save: the hand-set starts that are not used (which line and why,
// in plain words) and the old entries of lines that are gone. Old entries are kept by their line's text when the
// numbers shifted (a line was removed or added in the lyrics), entries of lines that no longer exist go, and an
// entry of an older numbering never overrides the current one.
export async function saveHandTimesChecked(
  ws: Workspace,
  projectId: string,
  changes: readonly { number: number; ms: number | null }[],
): Promise<{ handSet: number; skipped: { line: number; text: string; why: string }[]; dropped: string[] }> {
  const paths = songPathsById(ws, projectId);
  if (paths.legacy || !paths.hints) throw new Error("This song has no folder yet: run the migration first (pnpm songs:migrate).");
  const stored = await storedAlignment(ws, projectId);
  if (!stored) throw new Error("This song has no stored alignment yet: make a video first.");
  resetHandTimesMadeBeforeStem(paths.hints, stored.alignment.voice);
  const current = existsSync(paths.hints) ? readFileSync(paths.hints, "utf8") : "";
  const lines = stored.alignment.lines;
  const old = resolveHandTimes(lines, parseHandTimes(current));
  const dropped = [...old.problems.map((p) => p.replace(/^hand-set /, "The hand-set start of ").replace(/; ignored.*$/, "") + " was removed"), ...old.stale.map((t) => `An older hand-set start of "${t.text}" (line ${t.number}) was replaced by the current one`)];
  const times = new Map(old.resolved.map((t) => [t.number, { number: t.number, ms: t.ms, text: lines[t.index].text }]));
  for (const c of changes) {
    const line = lines[c.number - 1];
    if (!line) throw new Error(`There is no line ${c.number}.`);
    if (c.ms === null) times.delete(c.number);
    else {
      if (!Number.isFinite(c.ms) || c.ms < 0) throw new Error(`Line ${c.number}: not a time.`);
      times.set(c.number, { number: c.number, ms: Math.round(c.ms), text: line.text });
    }
  }
  const next = withHandTimes(current, [...times.values()]);
  const check = applyHandTimes(lines, [...times.values()]);
  const touched = new Set(changes.filter((c) => c.ms !== null).map((c) => c.number));
  for (const k of check.skipped) {
    if (k.with === undefined || (!touched.has(k.line) && !touched.has(k.with))) continue;
    const [first, second] = k.with > k.line ? [k.line, k.with] : [k.with, k.line];
    const at = (n: number) => times.get(n)?.ms ?? 0;
    throw new Error(`Line ${first} "${lines[first - 1].text}" (${clockText(at(first))}) and line ${second} "${lines[second - 1].text}" (${clockText(at(second))}) are both set by hand and out of order: line ${first} must start before line ${second}. Move one of them.`);
  }
  const skipped = check.skipped.map((k) => ({ line: k.line, text: k.text, why: k.why }));
  if (next === current) return { handSet: times.size, skipped, dropped: [] };
  if (existsSync(paths.hints)) keepReplaced(paths.root, paths.hints, true);
  writeFileSync(paths.hints, next);
  noteHandTimesSaved(paths.hints, stored.alignment.voice); // made on this voice (the stem's starts stay)
  return { handSet: times.size, skipped, dropped };
}

// "Reset all lines to the vocal stem's timing" (or the app's timing without a stem): every hand-set start
// goes; the old hints.lrc is kept in .studio\replaced\ and Undo brings them back.
export async function resetHandTimes(ws: Workspace, projectId: string, action: "all" | "undo" | "dismiss"): Promise<number> {
  const paths = songPathsById(ws, projectId);
  if (paths.legacy || !paths.hints) throw new Error("This song has no folder yet: run the migration first (pnpm songs:migrate).");
  if (action === "dismiss") {
    dismissHandReset(paths.hints);
    return 0;
  }
  const stored = await storedAlignment(ws, projectId);
  if (!stored) throw new Error("This song has no stored alignment yet: make a video first.");
  return action === "all" ? resetAllHandTimes(paths.hints, stored.alignment.voice) : undoHandReset(paths.hints, stored.alignment.voice);
}

// The Lyrics tab's text editor: a new lyrics.txt (the old one kept in .studio\replaced\). realign: the
// words changed, so the next make aligns again (hook markers and blank lines alone do not).
export function saveLyricsText(ws: Workspace, projectId: string, text: string): { changed: boolean; realign: boolean } {
  const paths = songPathsById(ws, projectId);
  if (paths.legacy) throw new Error("This song has no folder yet: run the migration first (pnpm songs:migrate).");
  if (!text.trim()) throw new Error("The lyrics are empty.");
  const normalised = text.replace(/\r\n/g, "\n").replace(/\n*$/, "\n");
  const old = existsSync(paths.lyricsTxt) ? readFileSync(paths.lyricsTxt, "utf8") : "";
  if (old.replace(/\r\n/g, "\n") === normalised) return { changed: false, realign: false };
  if (old) keepReplaced(paths.root, paths.lyricsTxt, true);
  writeFileSync(paths.lyricsTxt, normalised);
  return { changed: true, realign: wordsOfLyrics(old) !== wordsOfLyrics(normalised) };
}

// One lyric line's words fixed where it is shown (Shape → a line's card): lyrics.txt gets the new words
// (the old file kept in .studio\replaced\, Restore in the Lyrics tab), and the stored timing is carried
// over to the new words, so nothing is aligned again and the line keeps its start and end (respelled words
// keep their own times; more or fewer words share the line's sung span). Its hand-set start and its
// Textboard card follow the new words. Every platform and the captions use the new words.
export async function fixLyricLine(ws: Workspace, projectId: string, number: number, text: string): Promise<{ changed: boolean; timingKept: boolean }> {
  const paths = songPathsById(ws, projectId);
  if (paths.legacy) throw new Error("This song has no folder yet: run the migration first (pnpm songs:migrate).");
  const words = text.replace(/\s+/g, " ").trim();
  if (!words) throw new Error("The line can't be empty: remove it in the Lyrics tab instead.");
  if (!existsSync(paths.lyricsTxt)) throw new Error("This song has no lyrics yet.");
  const old = readFileSync(paths.lyricsTxt, "utf8");
  const rows = old.replace(/\r\n/g, "\n").split("\n");
  const sung = rows.flatMap((r, i) => (r.trim() ? [i] : []));
  const at = sung[number - 1];
  if (at === undefined) throw new Error(`There is no line ${number}.`);
  const hook = HOOK_MARKER.test(rows[at].trim());
  if (rows[at].trim().replace(HOOK_MARKER, "") === words) return { changed: false, timingKept: true };
  const stored = await storedAlignment(ws, projectId); // before lyrics.txt changes: the timing of the old words
  rows[at] = `${hook ? "* " : ""}${words}`;
  saveLyricsText(ws, projectId, rows.join("\n"));
  const textNow = readFileSync(paths.lyricsTxt, "utf8");
  let timingKept = false;
  if (stored && stored.alignment.source !== "given" && stored.alignment.source !== "story" && stored.alignment.lines[number - 1]) {
    const a = stored.alignment;
    const dir = path.dirname(a.lrcFile);
    const key = alignKey(wordsOfLyrics(textNow), a.hint?.hash ?? "", stored.lang, voiceKey(a.voice));
    const name = path.basename(a.lrcFile).replace(`aligned-${a.key}-`, `aligned-${key}-`);
    if (key !== a.key && name !== path.basename(a.lrcFile)) {
      const lrc = retextLrcLine(readFileSync(a.lrcFile, "utf8"), number, words);
      if (a.report) {
        const entry = matchReport(a.lines, a.report)[number - 1];
        const report = { ...a.report, lines: a.report.lines.map((r) => (r === entry ? { ...r, text: words } : r)) };
        writeFileSync(path.join(dir, name.replace(/\.lrc$/, ".report.json")), `${JSON.stringify(report, null, 2)}\n`);
      }
      writeFileSync(path.join(dir, name), lrc);
      // The vocal-start check's moves are per line number: they still hold.
      const guard = path.join(dir, `guard-${a.lrcHash.slice(0, 12)}.json`);
      if (existsSync(guard)) writeFileSync(path.join(dir, `guard-${createHash("sha256").update(lrc).digest("hex").slice(0, 12)}.json`), readFileSync(guard));
      timingKept = true;
    }
  }
  // The line's hand-set start follows its words.
  if (paths.hints && existsSync(paths.hints)) {
    const current = readFileSync(paths.hints, "utf8");
    const times = parseHandTimes(current);
    if (times.some((t) => t.number === number)) {
      const next = withHandTimes(current, times.map((t) => (t.number === number ? { ...t, text: words } : t)));
      if (next !== current) {
        keepReplaced(paths.root, paths.hints, true);
        writeFileSync(paths.hints, next);
      }
    }
  }
  // Its Textboard card (place, size, effect…) stays with it.
  const board = readTextboard(paths.root);
  if (board?.cards.some((c) => c.id === `line-${number}`)) writeTextboard(paths.root, { ...board, cards: board.cards.map((c) => (c.id === `line-${number}` ? { ...c, text: words } : c)) });
  return { changed: true, timingKept };
}

// An earlier version of the lyrics in .studio\replaced\: "<time>-<its own name>.txt".
const EARLIER_LYRICS = /^[\dT-]+(\.\d+)?-.+\.txt$/;

// Undo: an earlier lyrics.txt from .studio\replaced\ back (the current one is kept there too).
export function restoreLyrics(ws: Workspace, projectId: string, file: string): { realign: boolean } {
  const paths = songPathsById(ws, projectId);
  if (!EARLIER_LYRICS.test(file) || path.basename(file) !== file) throw new Error("Not an earlier version of the lyrics.");
  const source = path.join(paths.root, ".studio", "replaced", file);
  if (!existsSync(source)) throw new Error("That earlier version is not there any more.");
  return saveLyricsText(ws, projectId, readFileSync(source, "utf8"));
}
