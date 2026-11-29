// The song page's Storyboard (stage 1, read-only): a video's cut plan without rendering it (a dry run
// of the planner: makeVideos with dryRun, the same code Generate renders with) or a past run's plan
// (its manifests). Adds the song's waveform (cached), the beats, the clips' thumbnails and best moments
// (the clip editor's, else the strongest 2 s by motion, colour and contrast, as the Spotify Canvas picks
// them; cached).
import { clipRoles } from "./clip-roles";
import type { AssetLabels } from "../labels";
import { songLabels } from "./story-line";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { absPath, clip as clipTable, REPO_ROOT, type Workspace } from "@lyric/db";
import { eq } from "drizzle-orm";

import type { AnchorUse } from "../anchors";
import { assessVideo, type Assessment } from "../assess";
import { VIDEO } from "../config";
import type { LoopResult, LoopSuggestion } from "../loop";
import { parsePresets, platformsForStyle } from "../platform";
import { isWholeStory } from "./song-style";
import type { LyricVideoProps } from "../props";
import { clockText } from "../section";
import { clipEdit, hookSections, peaks, storyLines, storyShots, storyTitleCards, type StoryClip, type StoryLine, type StoryShot } from "../storyboard";
import type { TimelineEdits } from "../timeline-edits";
import { cleanEnds } from "../section-window";
import { analyzeSong } from "./analysis";
import { readLoopAudio } from "./audio-check";
import { bestMoments } from "./best-moment";
import { editOf, readClipEdits } from "./clip-edits";
import { SHORT_LABELS, songRuns } from "./exports";
import { makeVideos, type MakeOptions, type PlatformPlan, type ShotPlanUsed, type VideoPlan } from "./make";
import type { Manifest } from "./manifest";
import { resolveMoved } from "./media";
import { readRecipe, resolveRecipe, studioCounts } from "./recipe";
import { SOURCE_FILE } from "./collection";
import { songCollections } from "./project-settings";
import { readMoves, sharedCollections, songPathsById } from "./song-folder";
import { recipeInputFor } from "./style";
import { peekShotPlan, previousFile, readStoryboard, saveStoryboardOfPlan, storyboardFile, storyboardOfPlan } from "./storyboard-file";
import { compileShotPlan, STORYBOARD_DIR, type SbTry } from "../storyboard-file";

export type StoryboardView = {
  source: "plan" | "run";
  run: string | null; // the past run's folder
  platform: { name: string; label: string };
  video: string; // "v1"
  videos: string[]; // the platform's videos in this plan / run
  settings: string; // "Simple, story, 1x, dissolve as set" etc.
  section: { mode: string; startMs: number; endMs: number; reason: string };
  songStartMs: number; // where the video's audio starts in the song: a moment in the video is this + its time
  timeline: TimelineEdits; // the song's rolls and slips (clips.json), song time: the Shape timeline marks them
  // The B-roll laid over the edit (27 Nov 2026, Shape's B-roll here), song seconds: inserts (clips.json) and the singing
  // takes' cut-aways (song.json anchors' hide, as song time).
  broll?: { inserts: { from: number; to: number; clip: string }[]; cutaways: { from: number; to: number; clip: string; line: number }[] };
  // The whole song as the soundtrack track, with this video as a window on it (plans only; null for a past run).
  song: SongOverview | null;
  durationMs: number;
  bpm: number;
  bars: number[]; // downbeats, in the video (ms)
  beats: number[];
  waveform: { bucketMs: number; peaks: number[] };
  hooks: { startMs: number; endMs: number }[];
  lines: StoryLine[];
  shots: StoryShot[];
  anchorsOutside: { line: number; text: string; clip: string }[];
  anchorWarnings: string[]; // conflicts and anchors not found that no shot carries
  notes: string[]; // what the planner said (warnings)
  // Loop platforms: does the wrap-around flow (the failing points, as QA "Loop flows" names them), and
  // target lengths with an end that loops well from this start (plans only).
  loop: { ok: boolean; problems: string[]; lengthS: number; ending: string | null } | null;
  decisions: string[]; // the app's technical choices in plain words (pacing, transitions)
  assessment: Assessment; // the pro assessment, predicted from the plan (before rendering) // ending: the automatic ending, in plain words
  loopSuggestions: { lengthS: number; end: string; line: string | null; fit: string }[];
  // Stage 2 (plans only): the clips in story order (clips.json, else file names) with their edits; a run
  // is read-only (editable false).
  editable: boolean;
  clips: StoryboardClip[];
  // The textboard: the title / byline / tagline cards on screen; the lyric cards are the lines.
  titleCards: { id: string; type: string; text: string; startMs: number; endMs: number }[];
  slots: { line: number; text: string; clip: string; why?: string }[]; // lines that need a clip (picture swap; why: e.g. its clip is of the other shape)
  picture: string | null; // the clip set planned ("city"; null: the recipe's)
  // The song's labels (labels.ts, 28 Nov 2026): a B-roll shot shows its Storyboard card number, a singing shot S1, S2…
  labels: AssetLabels;
  props: Omit<LyricVideoProps, "mediaBaseUrl">; // for the preview (served by the storyboard's media route)
};

// The whole song for the soundtrack window (src/section-window.ts): song times.
export type SongOverview = {
  durationMs: number;
  bucketMs: number;
  peaks: number[];
  downbeats: number[];
  lines: { number: number; text: string; isHook: boolean; startMs: number; sungEndMs: number | null }[];
  cleanEnds: number[]; // the first bar after each line is sung
  own: boolean; // this platform's section was chosen for the song (song.json), not the app's automatic one
  locked: boolean; // the section is locked in song.json
  automatic: { startMs: number; endMs: number } | null; // where the app would put it (only when own)
};

export type StoryboardClip = {
  name: string; // the clip's file name (clips.json and anchors use it)
  src: string; // the prepared file (the props' shot src: the clip editor plays it)
  thumb: string | null;
  durationMs: number;
  kind: "video" | "photo";
  role?: "story" | "singing" | "lineOnly"; // clip-roles.ts: the clip strip lists only "story" clips
  ranked: boolean; // placed by the story order in clips.json (else by its file name)
  omit: boolean; // set to Omit (Assets / Shape): keeps its place, never shown
  inS: number | null;
  outS: number | null;
  speed: number | null;
  transition: "cut" | "dissolve" | null; // how it comes in (clips.json), null: the app chooses
  canvas: { at: number | null } | null; // chosen for the Spotify Canvas (song.json "canvas"), at that moment
  bestS: number | null; // the best moment used (the clip editor's, else the automatic one)
  bestFrom: "clip editor" | "auto" | null;
  autoBestS: number | null; // the automatic one (the strongest 2 s)
  shots: number; // shots it gets in this video
  transitionNotes: string[]; // what the plan changed so a dissolve with this clip never freezes a frame (src/handles.ts), in plain words
  notIn: string | null; // not omitted, yet no shot in this video: why, in plain words, with what would bring it in
};

export type StoryboardChoices = {
  // plan: the recipe's platforms and video counts (Make's chips), then every other platform with a saved shot plan
  // (22 Nov 2026), marked notInMake: Shape still shows and edits it, Make does not make it until its chip is on.
  // needsClips (29 Nov 2026): the song has no clips at all and this platform needs them (YouTube is lyrics-only then).
  platforms: { name: string; label: string; videos: string[]; notInMake?: boolean; needsClips?: boolean }[];
  runs: { folder: string; time: string | null; platforms: { name: string; label: string; videos: string[] }[] }[];
  ready: boolean; // the song has lyrics and a song file
  why: string | null;
  // Picture swap: the clip sets the plan can use (the song's own clips and the shared collections),
  // and the recipe's own set.
  pictures: { songClips: boolean; collections: string[]; recipe: { songClips: boolean; collections: string[] } };
  // 2e-1: the Try other looks videos that have a shot plan (made, or being made): opened in Shape like a video.
  tries: { id: string; platform: string; video: string; label: string }[];
};

const WAVE_BUCKET_MS = 50;

function presets() {
  const file = path.join(REPO_ROOT, "presets", "platforms.json");
  return parsePresets(JSON.parse(readFileSync(file, "utf8")), file);
}

// What the storyboard can show: a plan per platform (the recipe's, else Reels and YouTube), or a past run.
export function storyboardChoices(ws: Workspace, projectId: string): StoryboardChoices {
  const paths = songPathsById(ws, projectId);
  const all = presets();
  const { input } = recipeInputFor(ws, projectId);
  const r = resolveRecipe(input).values;
  // The same platforms and counts as Make's chips (recipe.ts studioCounts): v1..vN of each (not the Canvas: its own loops).
  // A Mini film: only its two films (both when song.json names none of them); other songs never them.
  const film = isWholeStory(readRecipe(paths.recipe), false);
  const offered = platformsForStyle(Object.keys(all).filter((n) => all[n]?.available && all[n].layout !== "canvas" && n !== "standard"), film);
  const counts = film ? Object.fromEntries(platformsForStyle(r.platforms ?? [], true).map((n) => [n, Math.max(1, (r.variations as Record<string, number> | undefined)?.[n] ?? 1)])) : studioCounts(r, offered);
  const names = Object.keys(counts);
  const platforms: StoryboardChoices["platforms"] = names.map((n) => {
    const count = counts[n];
    return { name: n, label: SHORT_LABELS[n] ?? all[n].label, videos: Array.from({ length: count }, (_, i) => `v${i + 1}`) };
  });
  // A platform switched off in Make keeps showing in Shape while it has a saved shot plan (its videos as saved).
  for (const [n, count] of savedPlanCounts(paths.root)) {
    if (n in counts || !all[n]?.available || all[n].layout === "canvas" || !offered.includes(n)) continue;
    platforms.push({ name: n, label: SHORT_LABELS[n] ?? all[n].label, videos: Array.from({ length: count }, (_, i) => `v${i + 1}`), notInMake: true });
  }
  const runs = songRuns(ws, projectId).map((run) => ({
    folder: run.folder,
    time: run.time,
    platforms: run.platforms.filter((p) => p.name !== "canvas" && p.videos.length).map((p) => ({ name: p.name, label: p.label, videos: p.videos.map((v) => v.name) })),
  })).filter((run) => run.platforms.length);
  const ready = !!paths.audio && existsSync(paths.audio) && existsSync(paths.lyricsTxt);
  const hasOwn = !!paths.clips && existsSync(paths.clips) && readdirSync(paths.clips).some((f) => SOURCE_FILE.test(f));
  // No clips at all (29 Nov 2026): YouTube first (the only video that can be made: lyrics-only), the others wait for clips.
  if (!hasOwn && !songCollections(ws, projectId).length) {
    for (const p of platforms) if (all[p.name]?.layout !== "youtube") p.needsClips = true;
    platforms.sort((a, b) => Number(!!a.needsClips) - Number(!!b.needsClips));
  }
  return {
    platforms, runs, ready, why: ready ? null : "This song needs its song file and lyrics.txt first (Prepare → Assets).",
    pictures: { songClips: hasOwn, collections: sharedCollections(ws), recipe: { songClips: hasOwn, collections: songCollections(ws, projectId) } },
    tries: shotPlanTries(paths.root),
  };
}

// The saved shot plans of a song's own videos (storyboards\<platform>-<n>.json; not a Try other looks plan, not a
// .previous one): per platform, the highest video number saved.
export function savedPlanCounts(songRoot: string): Map<string, number> {
  const out = new Map<string, number>();
  let files: string[] = [];
  try {
    files = readdirSync(path.join(songRoot, STORYBOARD_DIR));
  } catch {
    return out;
  }
  for (const f of files) {
    const m = /^([a-z]+)-(\d+)\.json$/i.exec(f);
    if (!m) continue;
    const n = m[1].toLowerCase();
    out.set(n, Math.max(out.get(n) ?? 0, Number(m[2])));
  }
  return out;
}

// The Try other looks shot plans of a song (storyboards\<platform>-<n>~<kind>-<name>.json), newest first.
function shotPlanTries(songRoot: string): StoryboardChoices["tries"] {
  const dir = path.join(songRoot, STORYBOARD_DIR);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => /^[a-z]+-\d+~[a-z]+-[\w-]+\.json$/.test(f))
    .map((f) => ({ f, sb: readStoryboard(path.join(dir, f)), at: statSync(path.join(dir, f)).mtimeMs }))
    .filter((x): x is { f: string; sb: NonNullable<typeof x.sb>; at: number } => !!x.sb?.output.try)
    .sort((a, b) => b.at - a.at)
    .map(({ sb }) => {
      const [, n] = /^[a-z]+-(\d+)~/.exec(sb.id) ?? [];
      const t = sb.output.try!;
      return { id: sb.id, platform: sb.output.platform, video: `v${n ?? 1}`, label: `${t.kind === "theme" ? "theme" : t.kind === "fonts" ? "fonts" : "pictures"} ${t.label}` };
    });
}

// The plan of one video, without rendering: the same planner Generate uses (makeVideos, dry run).
// clipSet: the picture swap ("song+wedding", "city"): the same textboard over other clips, this plan only (not saved).
// tryId: a Try other looks video's shot plan ("reels-1~theme-night-drive"): planned with that try's theme, fonts or clips.
export async function storyboardPlan(ws: Workspace, projectId: string, platform: string, video = "v1", clipSet?: string, tryId?: string): Promise<StoryboardView> {
  const paths = songPathsById(ws, projectId);
  if (!paths.audio || !existsSync(paths.audio)) throw new Error("This song has no song file yet (Prepare → Assets).");
  const t = tryId ? tryOf(paths.root, tryId) : null;
  const result = await makeVideos({
    workspaceDir: ws.dir,
    song: paths.audio,
    lyrics: paths.lyricsTxt,
    ...(paths.hints && existsSync(paths.hints) ? { hint: paths.hints } : {}),
    platforms: platform,
    // As many videos as Make makes for it (the counts rule), so the plan's video list is the one Shape shows.
    // A platform switched off in Make (shown for its saved shot plans): as many videos as it has saved.
    variationsBy: { [platform]: studioCounts(resolveRecipe(recipeInputFor(ws, projectId).input).values, [platform])[platform] ?? Math.max(1, savedPlanCounts(paths.root).get(platform) ?? 0) },
    ...(clipSet && !t ? { clipSet } : {}),
    ...(t ? tryOptions(t) : {}),
    dryRun: true,
    frameCheck: false,
    log: () => {},
  });
  const p = result.platforms[0];
  if (p?.error) throw new Error(p.error);
  const plan = p?.plan;
  if (!plan) throw new Error(`No plan for ${platform}.`);
  const v = (t && t.kind !== "theme" ? plan.videos[0] : plan.videos.find((x) => x.spec.name === video)) ?? plan.videos[0];
  if (!v) throw new Error(`${p.label} has no video ${video}.`);
  const { shown, numbers } = await planView(ws, projectId, p, plan, v, (clipSet && !t ? clipSet : null) ?? (t?.clipSet ?? null));
  // Theme v2 step 2d / 2e-1: the plan of this video (with the song's own clips, or a try's) is settled as its shot plan
  // file and the viewer shows the props compiled from it, as Make makes them. A picture swap is this plan only.
  if ((clipSet && !t) || paths.legacy) return shown;
  return (await settledView(ws, projectId, p, plan, v, shown, numbers)).view;
}

// Make (2e-1): a video's shot plan settled before it is made, and its props compiled from it.
export async function shotPlanForMake(ws: Workspace, projectId: string, p: { name: string; label: string; warnings: string[] }, plan: PlatformPlan, v: VideoPlan): Promise<ShotPlanUsed | null> {
  const { shown, numbers } = await planView(ws, projectId, p, plan, v, v.try?.clipSet ?? null);
  const r = await settledView(ws, projectId, p, plan, v, shown, numbers);
  const id = r.saved.storyboard.id;
  const note =
    r.saved.status === "new" ? "no shot plan yet: saved before making it" :
    r.saved.status === "replanned" ? `shot plan saved again before making it: ${r.saved.changes.join("; ") || "it changed"} (the song, its clips or its settings changed since it was last planned; the old one is kept as ${path.basename(previousFile(r.saved.file))})${r.saved.lineChanges.length ? ` ${lineChangesNote(r.saved.lineChanges)}` : ""}` :
    r.saved.status === "kept" ? `made from its saved shot plan as it is; the app would now plan it differently (${r.saved.changes.join("; ")}), but nothing it is made from changed` :
    null;
  return { id, file: r.saved.file, status: r.saved.status, note, props: r.view.props, try: v.try };
}

// The props Make would render for this planned video (its shot plan as it would be settled, nothing saved): what a new
// video would be compared with the ones already made.
export async function propsMakeWouldRender(ws: Workspace, projectId: string, p: { name: string; label: string; warnings: string[] }, plan: PlatformPlan, v: VideoPlan): Promise<VideoPlan["props"]> {
  const { shown, numbers } = await planView(ws, projectId, p, plan, v, v.try?.clipSet ?? null);
  const { file, storyboard } = await storyboardOfPlan(ws, projectId, plan, p.name, v, shown, numbers);
  const use = peekShotPlan(file, storyboard);
  return compileShotPlan(use, v.props) ?? v.props;
}

async function settledView(ws: Workspace, projectId: string, p: { name: string; label: string; warnings: string[] }, plan: PlatformPlan, v: VideoPlan, shown: StoryboardView, numbers: (number | null)[]) {
  const saved = await saveStoryboardOfPlan(ws, projectId, plan, p.name, v, shown, numbers);
  const compiled = compileShotPlan(saved.storyboard, v.props);
  let out = shown;
  if (saved.status === "kept" && compiled) {
    // The saved plan differs from the app's plan now: the view shows the saved one (what Make makes).
    out = (await planView(ws, projectId, p, plan, { ...v, props: compiled }, v.try?.clipSet ?? null)).shown;
    out.notes = [...out.notes, `This is your saved shot plan: the app would now plan it differently (${saved.changes.join("; ")}). Make makes it as saved.`];
  } else if (compiled) out = { ...shown, props: compiled };
  if (saved.status === "replanned") out.notes = [...out.notes, `The shot plan changed since it was last saved: ${saved.changes.join("; ")}. The previous one is kept as ${path.basename(previousFile(saved.file))}.`];
  if (saved.status === "replanned" && saved.lineChanges.length) out.notes = [...out.notes, lineChangesNote(saved.lineChanges)];
  out.notes = [...out.notes, ...saved.unmatched];
  return { view: out, saved };
}

// Never silent (Paul, 28 Nov 2026): the story clips that start on another lyric line than in the plan he saw.
export const lineChangesNote = (changes: readonly string[]) => `Your clips moved against the lyrics since the plan you saw: ${changes.join("; ")}.`;

// A Try other looks video's settings, read from its shot plan file.
function tryOf(songRoot: string, tryId: string): SbTry {
  if (!/^[a-z]+-\d+~[a-z]+-[\w-]+$/.test(tryId)) throw new Error(`No try ${tryId}.`);
  const t = readStoryboard(storyboardFile(songRoot, tryId))?.output.try;
  if (!t) throw new Error(`The shot plan of ${tryId} is not there (any more).`);
  return t;
}
const tryOptions = (t: SbTry): Partial<MakeOptions> => (t.kind === "theme" && t.theme ? { theme: t.theme } : t.kind === "fonts" && t.pairing ? { pairings: t.pairing } : t.kind === "pictures" && t.clipSet ? { pictures: t.clipSet } : {});

// Why a clip (not omitted) gets no shot in a video (Paul, 21 Nov 2026: "the boat doesn't appear"): it is on a line
// outside this video's part of the song, or its turn in the story order comes after the part ends. Plain words, with what
// would bring it in.
// ending (Paul, 22 Nov 2026: "the boat never shows"): the video's last shot is a singing clip that plays to the end, so
// no story turn is left after the clip before it; the reason names the singing line, where it starts and the way in.
export function notInReason(name: string, anchors: readonly { line: number; clip: string; through?: number }[], ending?: { line: number; through?: number; fromMs: number; after: string | null } | null): string {
  const on = anchors.filter((a) => a.clip.toLowerCase() === name.toLowerCase());
  const lines = (a: { line: number; through?: number }) => (a.through && a.through > a.line ? `lines ${a.line}-${a.through}` : `line ${a.line}`);
  if (on.length) {
    const list = on.map((a) => (a.through && a.through > a.line ? `${a.line}-${a.through}` : String(a.line))).join(", ");
    return `not in this video: it is on line ${list}, outside this video's part of the song`;
  }
  if (ending) {
    const s = Math.round(ending.fromMs / 100) / 10;
    const at = `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
    return `not in this video: the singing on ${lines(ending)} plays from ${at} to the end of this video, so no turn is left for it${ending.after ? ` after ${ending.after}` : ""}. Move it earlier in Storyboard, or show it during the singing (Lyrics Sync → ${lines(ending)} → Hide a moment)`;
  }
  return "not in this video: this part of the song ends before its turn in the story order. Move it earlier in Storyboard, or put it on a line (Lyrics Sync → Show a clip)";
}

// Shape's view of one planned video: its shots, lines, notes, assessment (and the props it plays).
async function planView(ws: Workspace, projectId: string, p: { name: string; label: string; warnings: string[] }, plan: PlatformPlan, v: VideoPlan, picture: string | null): Promise<{ shown: StoryboardView; numbers: (number | null)[] }> {
  const paths = songPathsById(ws, projectId);
  if (!paths.audio) throw new Error("This song has no song file yet (Prepare → Assets).");
  const notes: string[] = [...p.warnings];
  // The best moments the planner used (the clip editor's, else the strongest 2 s).
  const clips = new Map<string, StoryClip>(plan.clips.map((c) => [c.path, { name: c.name, thumb: c.thumb, durationMs: c.durationMs, kind: c.kind, bestAtS: c.bestMs === null ? null : c.bestMs / 1000, bestFrom: c.bestFrom, edit: clipEdit(c.durationMs, { in: c.inMs === null ? null : c.inMs / 1000, out: c.outMs === null ? null : c.outMs / 1000, speed: c.speed }) }]));
  // A Mini film's stand-ins (shots without a take yet): named "Shot N · no take yet" on the timeline.
  for (const x of plan.standIns ?? []) clips.set(x.path, { name: x.name, thumb: null, durationMs: 0, kind: "photo", bestAtS: null, bestFrom: null });
  const startMs = v.props.audio ? frameMs(v.props.audio.startFrame) : plan.section.start_ms;
  // The props' lyric lines with their numbers (the Lyrics tab's), matched by text and time.
  const numbered = v.props.lyrics.map((l) => {
    const songStart = startMs + frameMs(l.startFrame) + 250;
    const same = plan.lines.filter((x) => x.text === l.text);
    const best = same.reduce<(typeof same)[number] | null>((a, x) => (!a || Math.abs(x.start_ms - songStart) < Math.abs(a.start_ms - songStart) ? x : a), null);
    return { number: best?.number ?? null, text: l.text, isHook: !!l.isHook };
  });
  const auto = await bestMoments(ws.dir, plan.clips.filter((c) => c.kind === "video").map((c) => absPath(ws, c.path)));
  const storyOrder = [...plan.clips].sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
  const recipe = paths.recipe && existsSync(paths.recipe) ? readRecipe(paths.recipe) : null;
  const canvasChoice = recipe?.canvas ?? null;
  // A singing clip as the video's last shot holds to the end: the story clips after the one before it get no turn.
  const shotsByStart = [...v.props.shots].sort((a, b) => a.start - b.start);
  const lastShot = shotsByStart[shotsByStart.length - 1];
  const nameOf = (src: string | undefined) => plan.clips.find((c) => c.path === src)?.name ?? null;
  const lastName = nameOf(lastShot?.src);
  const endAnchor = lastName ? (recipe?.anchors ?? []).find((a) => a.sync !== undefined && a.clip.toLowerCase() === lastName.toLowerCase()) : undefined;
  const before = [...shotsByStart].reverse().find((s) => s.src !== lastShot?.src);
  const ending = endAnchor && lastShot ? { line: endAnchor.line, ...(endAnchor.through ? { through: endAnchor.through } : {}), fromMs: startMs + frameMs(lastShot.start), after: (() => { const n = nameOf(before?.src); return n ? (editOf(readClipEdits(paths.root), n).label ?? n) : null; })() } : null;
  const notIn = (name: string) => notInReason(name, recipe?.anchors ?? [], ending);
  const roles = clipRoles(paths.root, paths.recipe, plan.clips.map((c) => c.name));
  const storyboardClips: StoryboardClip[] = storyOrder.map((c) => ({
    canvas: canvasChoice && canvasChoice.clip.toLowerCase() === c.name.toLowerCase() ? { at: canvasChoice.at ?? null } : null,
    name: c.name, src: c.path, thumb: c.thumb, durationMs: c.durationMs, kind: c.kind, role: roles.get(c.name) ?? "story", ranked: c.rank !== null, omit: c.omit === true,
    inS: c.inMs === null ? null : c.inMs / 1000, outS: c.outMs === null ? null : c.outMs / 1000, speed: c.speed, transition: c.transition,
    bestS: c.bestMs === null ? null : c.bestMs / 1000, bestFrom: c.bestFrom, autoBestS: c.kind === "video" ? (auto.get(absPath(ws, c.path)) ?? null) : null,
    shots: v.props.shots.filter((s) => s.src === c.path).length,
    transitionNotes: [...new Set(v.props.shots.filter((s) => s.src === c.path).flatMap((s) => s.fitNotes ?? []))],
    notIn: c.omit !== true && !v.props.shots.some((s) => s.src === c.path) ? notIn(c.name) : null,
  }));
  const overview = await songOverview(ws, projectId, p.name, paths.audio, plan.analysis, plan.lines);
  const shown = withTimeline(ws, projectId, await view(ws, {
    editable: !paths.legacy, storyboardClips, slots: plan.slots, picture, labels: songLabels(ws, projectId),
    source: "plan", run: null, platform: { name: p.name, label: p.label }, video: v.spec.name, videos: plan.videos.map((x) => x.spec.name),
    settings: settingsText(v.spec),
    section: { mode: plan.section.mode, startMs: plan.section.start_ms, endMs: plan.section.end_ms, reason: plan.section.reason },
    props: v.props, startMs, bpm: plan.analysis.bpm, beats: plan.analysis.beats, clips, numbered, anchors: v.anchors, anchorsOutside: plan.anchorsOutside, notes,
    loop: v.loop, loopSuggestions: plan.loopSuggestions ?? [], decisions: v.decisions,
    songFile: paths.audio,
  }), overview);
  return { shown, numbers: numbered.map((n) => n.number) };
}

// A past run's video: its manifest (exactly what was rendered).
export async function storyboardRun(ws: Workspace, projectId: string, folder: string, platform: string, video = "v1"): Promise<StoryboardView> {
  const paths = songPathsById(ws, projectId);
  if (!/^\d{4}-\d{2}-\d{2}_\d{4}(-\d+)?$/.test(folder)) throw new Error(`No run ${folder}.`);
  const dir = platform === "standard" ? path.join(paths.exports, folder) : path.join(paths.exports, folder, platform);
  // The picker lists the videos by the names the studio shows (the song-wide versions, "v3"); the files are named by the
  // run ("v1.mp4" in every run). An old link that names the file itself still works.
  const shown = songRuns(ws, projectId).find((r) => r.folder === folder)?.platforms.find((p) => p.name === platform)?.videos ?? [];
  const stem = shown.find((v) => v.name === video)?.file ?? video;
  const file = path.join(dir, `${stem}.manifest.json`);
  if (!existsSync(file)) throw new Error(`No ${video} for ${platform} in the run ${folder}.`);
  const m = JSON.parse(readFileSync(file, "utf8")) as Manifest;
  const moves = readMoves(ws.dir);
  const songFile = absPath(ws, resolveMoved(moves, m.song.file));
  const tempo = (m.settings.tempo as { set?: number } | null | undefined)?.set;
  const analysis = analyzeSong(existsSync(songFile) ? songFile : paths.audio!, { downbeatOffset: m.analysis.downbeat_offset, ...(tempo ? { bpm: tempo } : {}) });
  const thumbOf = (f: string) => ws.db.select({ thumb: clipTable.thumb_path }).from(clipTable).where(eq(clipTable.path, f)).get()?.thumb ?? null;
  const clips = await storyClips(
    ws,
    projectId,
    m.clips.map((c) => ({ src: c.normalised, name: c.name, thumb: thumbOf(c.file), durationMs: 0, kind: /\.(jpe?g|png|webp)$/i.test(c.name) ? ("photo" as const) : ("video" as const), file: absPath(ws, resolveMoved(moves, c.normalised)) })),
  );
  const startMs = m.props.audio ? frameMs(m.props.audio.startFrame) : m.section.start_ms;
  const videos = shown.filter((v) => existsSync(path.join(dir, `${v.file}.manifest.json`))).map((v) => v.name);
  const used = m.anchors?.used ?? [];
  return withTimeline(ws, projectId, await view(ws, {
    editable: false, storyboardClips: [], slots: [], picture: m.picture?.label ?? null, labels: songLabels(ws, projectId),
    source: "run", run: folder, platform: { name: platform, label: SHORT_LABELS[platform] ?? m.platform?.preset.label ?? platform }, video: shown.find((v) => v.file === stem)?.name ?? video, videos,
    settings: `${m.variation.style}, ${m.variation.order}${(m.settings.cut_rate as string) ? `, ${m.settings.cut_rate}` : ""}${m.settings.transitions ? `, ${m.settings.transitions}` : ""}`,
    section: { mode: m.section.mode, startMs: m.section.start_ms, endMs: m.section.end_ms, reason: m.section.reason },
    props: m.props, startMs, bpm: m.analysis.bpm, beats: analysis.beats, clips,
    // Older runs number lines by lyrics.txt row: anchors are matched by their text.
    numbered: m.props.lyrics.map((l) => ({ number: used.find((a) => a.used && a.text === l.text)?.line ?? null, text: l.text, isHook: !!l.isHook })),
    anchors: m.anchors ? { uses: used, conflicts: m.anchors.conflicts, notes: m.anchors.notes, missing: m.anchors.missing } : null,
    anchorsOutside: used.filter((u) => !u.used && u.why === "outside this section").map((u) => ({ line: u.line, text: u.text, clip: u.clip })),
    notes: m.warnings ?? [],
    loop: m.loop && m.loop.checked ? m.loop : null,
    loopSuggestions: [],
    decisions: [(m.settings.length as { text?: string } | null | undefined)?.text, (m.settings.pace as { text?: string } | null | undefined)?.text, (m.settings.transition_plan as { text?: string } | null | undefined)?.text].filter((x): x is string => !!x),
    songFile: existsSync(songFile) ? songFile : paths.audio!,
  }));
}

const frameMs = (f: number) => Math.round((f * 1000) / VIDEO.fps);

function settingsText(spec: { style: string; order: string; rate?: string; transitions?: string; pairing?: { name: string } }): string {
  return [spec.style === "simple" ? "Simple" : "Bold", spec.order, spec.rate, spec.transitions ? `anchors ${spec.transitions === "as-set" ? "as set" : `all ${spec.transitions}`}` : null, spec.pairing ? `fonts ${spec.pairing.name}` : null].filter(Boolean).join(", ");
}

// The song's rolls and slips with the view (they live on the song's timeline, in clips.json).
function withTimeline(ws: Workspace, projectId: string, v: Omit<StoryboardView, "timeline" | "song">, song: SongOverview | null = null): StoryboardView {
  const paths = songPathsById(ws, projectId);
  const edits = readClipEdits(paths.root);
  let cutaways: NonNullable<StoryboardView["broll"]>["cutaways"] = [];
  try {
    cutaways = (paths.recipe ? (readRecipe(paths.recipe).anchors ?? []) : []).flatMap((a) => (a.sync === undefined ? [] : (a.hide ?? []).map((h) => ({ from: Math.round((a.sync! + h.from) * 100) / 100, to: Math.round((a.sync! + h.to) * 100) / 100, clip: h.clip, line: a.line }))));
  } catch {
    // no recipe: no cut-aways
  }
  return { ...v, timeline: { cuts: edits.cuts ?? [], slips: edits.slips ?? [] }, broll: { inserts: edits.inserts ?? [], cutaways }, song };
}

// The whole song for the timeline's song track: its waveform, bars, lines and clean ends, and whose the section is.
async function songOverview(
  ws: Workspace,
  projectId: string,
  platform: string,
  songFile: string,
  analysis: { duration_ms: number; beats: { time_ms: number; is_downbeat: boolean }[] },
  lines: { number: number; text: string; isHook: boolean; start_ms: number; sung_end_ms: number | null }[],
): Promise<SongOverview> {
  const durationMs = analysis.duration_ms;
  const buckets = Math.max(1, Math.min(12_000, Math.round(durationMs / WAVE_BUCKET_MS))); // the timeline's resolution: the song track draws it at the timeline's zoom
  const wave = await songPeaks(ws, songFile);
  const downbeats = analysis.beats.filter((b) => b.is_downbeat).map((b) => b.time_ms);
  const songLines = lines.map((l) => ({ number: l.number, text: l.text, isHook: l.isHook, startMs: l.start_ms, sungEndMs: l.sung_end_ms }));
  const r = resolveRecipe(recipeInputFor(ws, projectId).input, platform);
  const source = r.sources.section ?? "library";
  const own = (source.startsWith("song") || source === "run") && r.values.section !== "auto";
  return {
    durationMs,
    bucketMs: durationMs / buckets,
    peaks: wave ? peaks(wave.samples, wave.rate, 0, durationMs, buckets) : [],
    downbeats,
    lines: songLines,
    cleanEnds: cleanEnds(songLines, downbeats),
    own,
    locked: r.locked.includes("section"),
    automatic: null,
  };
}

async function view(
  ws: Workspace,
  c: {
    source: "plan" | "run"; run: string | null; platform: { name: string; label: string }; video: string; videos: string[]; settings: string;
    section: StoryboardView["section"]; props: Omit<LyricVideoProps, "mediaBaseUrl">; startMs: number; bpm: number; beats: { time_ms: number; is_downbeat: boolean }[];
    clips: Map<string, StoryClip>; numbered: { number: number | null; text: string; isHook: boolean }[];
    anchors: { uses: AnchorUse[]; conflicts: string[]; notes: string[]; missing: string[] } | null; anchorsOutside: StoryboardView["anchorsOutside"]; notes: string[]; songFile: string;
    loop: LoopResult | null; loopSuggestions: LoopSuggestion[]; decisions: string[]; editable: boolean; storyboardClips: StoryboardClip[];
    slots: StoryboardView["slots"]; picture: string | null; labels: AssetLabels;
  },
): Promise<Omit<StoryboardView, "timeline" | "song">> {
  const durationMs = frameMs(c.props.durationInFrames);
  const inVideo = (t: number) => t - c.startMs;
  const beats = c.beats.filter((b) => inVideo(b.time_ms) >= 0 && inVideo(b.time_ms) <= durationMs);
  const shots = storyShots(c.props, c.clips, c.startMs, c.anchors);
  const lines = storyLines(c.props.lyrics, c.numbered, c.anchors?.uses ?? [], c.slots);
  const attached = new Set(shots.flatMap((s) => s.warnings));
  const wave = await songPeaks(ws, c.songFile);
  const buckets = Math.max(1, Math.round(durationMs / WAVE_BUCKET_MS));
  return {
    source: c.source, run: c.run, platform: c.platform, video: c.video, videos: c.videos, settings: c.settings, section: c.section,
    songStartMs: c.startMs,
    durationMs, bpm: c.bpm,
    bars: beats.filter((b) => b.is_downbeat).map((b) => inVideo(b.time_ms)),
    beats: beats.map((b) => inVideo(b.time_ms)),
    waveform: { bucketMs: WAVE_BUCKET_MS, peaks: wave ? peaks(wave.samples, wave.rate, c.startMs, c.startMs + durationMs, buckets) : [] },
    hooks: hookSections(lines),
    lines,
    shots,
    anchorsOutside: c.anchorsOutside,
    anchorWarnings: [...(c.anchors?.missing ?? []), ...(c.anchors?.conflicts ?? []).filter((x) => !attached.has(x))],
    notes: c.notes,
    assessment: predictAssessment(c.loop, c.anchors, shots, lines, c.notes, [...c.decisions, ...(c.loop?.ending?.text ? [c.loop.ending.text] : [])]),
    loop: c.loop ? { ok: c.loop.ok, problems: c.loop.points.filter((p) => !p.ok).map((p) => `${p.point}: ${p.detail}`), lengthS: c.loop.length_s, ending: c.loop.ending?.text ?? null } : null,
    decisions: c.decisions,
    loopSuggestions: c.loopSuggestions.map((x) => ({ lengthS: x.lengthS, end: clockText(x.endMs), line: x.line ? `line ${x.line.number} "${x.line.text}"` : null, fit: x.fit.text })),
    editable: c.editable,
    clips: c.storyboardClips,
    titleCards: storyTitleCards(c.props),
    slots: c.slots,
    picture: c.picture,
    labels: c.labels,
    props: c.props,
  };
}

// ---------------------------------------------------------------- caches

// The song decoded once (mono 16 kHz) for its waveform; kept in memory while the studio runs.
const decoded = new Map<string, Promise<{ rate: number; samples: Float32Array } | null>>();
async function songPeaks(_ws: Workspace, songFile: string) {
  const key = `${songFile}|${existsSync(songFile) ? statSync(songFile).mtimeMs : 0}`;
  if (!decoded.has(key)) {
    // The studio keeps one planner running: keep only the last few songs decoded (a song is about 15 MB here).
    while (decoded.size >= 3) decoded.delete(decoded.keys().next().value!);
    decoded.set(key, readLoopAudio(songFile));
  }
  return decoded.get(key)!;
}

// A past run's clips: their best moments now (the clip editor's in clips.json, else the strongest 2 s).
async function storyClips(
  ws: Workspace,
  projectId: string,
  clips: { src: string; name: string; thumb: string | null; durationMs: number; kind: "video" | "photo"; file: string }[],
): Promise<Map<string, StoryClip>> {
  const edits = readClipEdits(songPathsById(ws, projectId).root);
  const videos = clips.filter((c) => c.kind === "video");
  const auto = await bestMoments(ws.dir, videos.map((c) => c.file));
  return new Map(clips.map((c) => {
    const own = editOf(edits, c.name).best;
    const bestAtS = c.kind !== "video" ? null : (own ?? auto.get(c.file) ?? null);
    return [c.src, { name: c.name, thumb: c.thumb, durationMs: c.durationMs, kind: c.kind, bestAtS, bestFrom: bestAtS === null ? null : own !== undefined ? "clip editor" : "auto", edit: c.kind === "video" ? clipEdit(c.durationMs, editOf(edits, c.name)) : undefined }];
  }));
}

// The pro assessment of a plan, before rendering: what QA would warn about that the plan already shows
// (the loop, anchors, clips repeated close together, lines flagged for review, slow motion).
function predictAssessment(
  loop: LoopResult | null,
  anchors: { conflicts: string[]; missing: string[] } | null,
  shots: StoryShot[],
  lines: StoryLine[],
  notes: string[],
  decisions: string[],
): Assessment {
  const problems: { check: string; details: string[] }[] = [];
  if (loop && !loop.ok) problems.push({ check: "Loop flows", details: loop.points.filter((p) => !p.ok).map((p) => p.detail) });
  if (anchors && (anchors.conflicts.length || anchors.missing.length)) problems.push({ check: "Story anchors", details: [...anchors.missing, ...anchors.conflicts] });
  const repeats = shots.flatMap((s, i) => {
    const back = [1, 2, 3].find((k) => i - k >= 0 && shots[i - k].clip === s.clip);
    return back ? [`shot ${i + 1} (${clockText(s.startMs)}) repeats ${s.clip} from shot ${i - back + 1}`] : [];
  });
  if (repeats.length) problems.push({ check: "Clips repeated within 3 shots", details: repeats });
  const flagged = notes.flatMap((n) => {
    const m = /^Vocal-start check: line ([\d, ]+) flagged for review/.exec(n);
    return m ? m[1].split(/,\s*/).map(Number) : [];
  });
  const shown = flagged.map((n) => lines.find((l) => l.number === n)).filter((l): l is StoryLine => !!l);
  if (shown.length) problems.push({ check: "Line starts to review", details: shown.map((l) => `line ${l.number} "${l.text}": flagged for review`) });
  return assessVideo({
    problems,
    shots: shots.map((s) => ({ start_s: s.startMs / 1000, speed: s.speed, hold: s.hold, photo: s.kind === "photo" })),
    decisions,
    prediction: true,
  });
}
