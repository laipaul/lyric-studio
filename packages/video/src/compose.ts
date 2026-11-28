// Turns a prepared render "base" (cuts, clips, lyrics, audio, fonts, pins) plus the choices that
// change often (seed, order, style, lyric timing) into LyricVideo props. Pure: the /preview page runs
// it in the browser and "pnpm render:test" runs it in Node, so the same choices give identical props.
import { planAnchors, type AnchorUse, type ResolvedAnchor } from "./anchors";
import type { Beat } from "./beats";
import { VIDEO } from "./config";
import type { CutPlan } from "./cuts";
import type { FontFileRef } from "./font-files";
import { kenBurns } from "./photo";
import { planInserts, type ResolvedInsert } from "./inserts";
import { pinsToShots, type ResolvedPin } from "./pins";
import { DEFAULT_FORMAT, DEFAULT_SAFE_ZONE, lyricArea, type Format, type SafeZone } from "./platform";
import { areaForLayout, type TextLayout } from "./text-layout";
import { mulberry32 } from "./prng";
import type { LyricEffectsProps, LyricLineProps, LyricVideoProps, StyleProps } from "./props";
import type { PictureProps } from "./picture";
import { assignClips, BEST_WINDOW_MS, type ClipOrder } from "./shots";
import { applyCutMoves, slipFor, type TimelineEdits } from "./timeline-edits";
import { withCard, type CardStyle } from "./textboard";
import { fitHandles, SOFT_ENTRY_FRAMES, SOFT_EXIT_FRAMES } from "./handles";
import { planTransitions, type TransitionKind, type TransitionStyle } from "./transitions";
import type { Feel } from "./pace";

export type StyleChoice = "simple" | "bold";

export type PreparedClip = {
  id: string;
  name: string;
  duration_ms: number;
  path: string;
  durationFrames: number;
  kind?: "video" | "photo";
  fit?: "cover" | "fill"; // fill: shown whole over a blurred copy (a source that does not suit the format)
  // The clip editor (clips.json) and the analysis: story rank, usable part, speed, best moment (ms).
  rank?: number;
  in_ms?: number;
  out_ms?: number;
  speed?: number;
  best_ms?: number;
  best_from?: "clip editor" | "auto";
  lineOnly?: boolean; // clips.json lineOnly: only for a Lyrics Sync line or a hidden-moment cover, never gap fill
};

// Size and safe zones of the platform (default: 1080x1920 "standard").
export type PlatformLayout = {
  format: Format;
  safeZone: SafeZone;
  lyricsAt: number;
  textScale: number;
  loopEnding?: boolean;
  lyricSafeZone?: SafeZone; // where the lyrics may go, if narrower than the safe zone (YouTube cover layout)
  textLayout?: TextLayout; // the theme's text layout (src/text-layout.ts); not with lyricSafeZone (YouTube's own placement)
};
export type RawLyric = {
  text: string;
  start_ms: number;
  end_ms: number;
  isHook: boolean;
  words?: { text: string; start_ms: number; end_ms: number }[]; // aligned word times (song time)
  sung_end_ms?: number; // the last word ends here
};
export type StyleEntry = {
  style: StyleProps;
  textSize: number;
  hookFont: { font: string; weight: number } | null;
  fonts: FontFileRef[];
};

export type RenderBase = {
  plan: CutPlan;
  // A Mini film (node/film-plan.ts): the clip of every shot, in order (the plan's cuts are the film's shots). Each take
  // plays once on its own shot; no variation changes the cuts and nothing fills a shot with another clip.
  filmShots?: string[];
  // B-roll inserts (inserts.ts; clips.json "inserts", Shape's "B-roll here" → Insert at playhead): a clip over a stretch.
  inserts?: ResolvedInsert[];
  clips: PreparedClip[];
  audio: LyricVideoProps["audio"];
  durationInFrames: number;
  lyrics: RawLyric[]; // as tapped (song time)
  styles: Record<StyleChoice, StyleEntry>;
  colour: string;
  cinematicBars: boolean;
  pins: ResolvedPin[];
  platform?: PlatformLayout;
  // Story anchors (song.json): `lyric` indexes `lyrics`; placed on `beats` (downbeat offset applied).
  anchors?: ResolvedAnchor[];
  beats?: Beat[];
  // The Shape timeline's roll and slip edits (clips.json "cuts" / "slips", song time; src/timeline-edits.ts).
  timeline?: TimelineEdits;
  // The textboard (src/textboard.ts): each lyric line's card (same order as `lyrics`), with the look it
  // sets (position, size, hold, effect) and its font resolved to a file the props load.
  cards?: ({ id: string; style: CardStyle; font?: { family: string; weight: number; italic?: boolean } } | null)[];
  // Automatic transitions (src/transitions.ts): the style, the song's feel, the hooks and sung stretches
  // (song time) and each clip's own choice (clips.json "transition", by clip id). Without it: hard cuts.
  // Loop platforms: blend the last frames into the first shot's opening (frames) when the last shot does
  // not continue into the first one.
  loopInto?: number;
  endDim?: { frames: number }; // a fade or ring-out ending: the picture dims to black with the music (src/ending.ts)
  lyricBacking?: boolean; // readability "strong": a soft dark band behind the lyrics
  picture?: PictureProps; // the theme's grade, vignette, behind the words, background without a clip
  transitions?: {
    style: TransitionStyle;
    feel: Feel;
    hooks: { start_ms: number; end_ms: number }[];
    sung: { start_ms: number; end_ms: number }[];
    byClip?: Record<string, "cut" | "dissolve">;
  };
};

// What the anchors did in one video (QA "Story anchors", the manifest, the Videos tab).
export type AnchorReport = { uses: AnchorUse[]; conflicts: string[]; notes: string[] };
// Variations of a story: the anchors' own transitions, or all cut / all dissolve.
export type AnchorTransitions = "as-set" | "cut" | "dissolve";

// Lines appear this much before their stamp (pro lyric-video convention).
export const DEFAULT_LEAD_MS = 250;

export type ComposeChoices = {
  seed: number;
  style: StyleChoice;
  order?: ClipOrder; // default "story"
  leadMs?: number; // default DEFAULT_LEAD_MS
  lyricsOffsetMs?: number; // default 0; positive = later
  textSize?: number;
  colour?: string;
  cinematicBars?: boolean;
  // Lyric effects (Step 5j). With them, lines also carry their word times, and a line followed by a
  // pause leaves the screen 1 s after its last word (instead of staying until the next line).
  effects?: LyricEffectsProps;
  plan?: CutPlan; // this variation's own cut plan (another cut rate); default base.plan
  transitions?: AnchorTransitions; // default "as-set"
  moment?: number; // "Make another": this take plays other parts of the clips (see AssignOptions.moment)
};

// Before a pause the last line fades out this long after its last word ends (then 0.4 s fade).
export const GAP_CLEAR_MS = 1000;
export const GAP_FADE_MS = 400;
const NEXT_ENTER_MS = 900; // room for the next line to come in after the screen is clear

// Every lyric line with its on-screen frames relative to the section start (not clipped). With `gap`
// (brand motion.gapHideS / gapLeadInS): during an instrumental gap longer than hideMs (from the last
// sung word, or the section start, to the next first word) nothing is on screen, not even the waiting
// next line; the line after it fades in leadInMs before its first sung word.
export function lyricFrames(base: RenderBase, leadMs = DEFAULT_LEAD_MS, offsetMs = 0, withEffects = false, gap?: LyricEffectsProps["gap"]): LyricLineProps[] {
  const toFrame = (ms: number) => Math.round(((ms - leadMs + offsetMs) * VIDEO.fps) / 1000) - base.plan.start_frame;
  if (!withEffects) return base.lyrics.map((l) => ({ text: l.text, startFrame: toFrame(l.start_ms), endFrame: toFrame(l.end_ms), isHook: l.isHook }));
  const sung = (ms: number) => toFrame(ms + leadMs); // when it is heard (no lead)
  const sungEndOf = (l: RawLyric) => l.sung_end_ms ?? l.words?.at(-1)?.end_ms;
  const firstWord = (l: RawLyric) => l.words?.[0]?.start_ms ?? l.start_ms;
  const sectionStartMs = (base.plan.start_frame * 1000) / VIDEO.fps - offsetMs;
  // A long instrumental gap before line k (only with sung end times).
  const longGapBefore = (k: number) => {
    if (!gap) return false;
    const prevEnd = k > 0 ? sungEndOf(base.lyrics[k - 1]) : sectionStartMs;
    if (prevEnd === undefined) return false;
    return firstWord(base.lyrics[k]) - Math.max(prevEnd, sectionStartMs) > gap.hideMs;
  };
  return base.lyrics.map((l, k) => {
    const sungEnd = sungEndOf(l);
    // A pause follows: clear the screen 1 s after the last word (if the next line is far enough away).
    const clearMs = sungEnd !== undefined ? sungEnd + GAP_CLEAR_MS + GAP_FADE_MS + leadMs : null;
    let endMs = clearMs !== null && clearMs + NEXT_ENTER_MS <= l.end_ms ? clearMs : l.end_ms;
    const next = base.lyrics[k + 1];
    if (gap && clearMs !== null && next && longGapBefore(k + 1)) {
      // A long gap follows: always cleared, and gone before the next line starts to fade in.
      endMs = Math.min(clearMs, firstWord(next) - gap.leadInMs + leadMs, l.end_ms);
    }
    const enter = gap && longGapBefore(k) ? sung(firstWord(l) - gap.leadInMs) : undefined;
    return {
      text: l.text,
      startFrame: toFrame(l.start_ms),
      endFrame: toFrame(endMs),
      isHook: l.isHook,
      stampFrame: sung(l.start_ms),
      ...(sungEnd !== undefined ? { sungEndFrame: sung(sungEnd) } : {}),
      ...(l.words?.length ? { words: l.words.map((w) => ({ text: w.text, startFrame: sung(w.start_ms), endFrame: sung(w.end_ms) })) } : {}),
      ...(enter !== undefined && enter < toFrame(l.start_ms) ? { enterFrame: enter } : {}),
    };
  });
}

// Song lines (from the LRC) -> RawLyric with word end times (a word lasts until the next one starts;
// the last one until the line's sung end).
export function rawLyric(l: { text: string; start_ms: number; end_ms: number; isHook: boolean; words?: { text: string; start_ms: number }[]; sung_end_ms?: number }): RawLyric {
  const sungEnd = l.sung_end_ms;
  return {
    text: l.text,
    start_ms: l.start_ms,
    end_ms: l.end_ms,
    isHook: l.isHook,
    ...(l.words?.length ? { words: l.words.map((w, k) => ({ text: w.text, start_ms: w.start_ms, end_ms: l.words![k + 1]?.start_ms ?? sungEnd ?? l.end_ms })) } : {}),
    ...(sungEnd !== undefined ? { sung_end_ms: sungEnd } : {}),
  };
}

// A singing clip's footage in frames: what shots.ts can really play (its own floor of the clip's length), never more.
const singerFootage = (c: { durationFrames: number; duration_ms: number } | undefined) => (c ? Math.min(c.durationFrames, Math.floor((c.duration_ms * VIDEO.fps) / 1000)) : undefined);

type Composed = { props: Omit<LyricVideoProps, "mediaBaseUrl">; warnings: string[]; anchors: AnchorReport | null; transitions: { text: string; kinds: TransitionKind[] } | null };
const clockOf = (frame: number) => { const ms = Math.round((frame * 1000) / VIDEO.fps); return `${Math.floor(ms / 60_000)}:${((ms % 60_000) / 1000).toFixed(1).padStart(4, "0")}`; };
// A joined shot that cannot be played (the clip has no footage to enter earlier than its cut): it plays slowed below this, or holds.
const JOIN_MIN_RATE = 0.8;
// A story anchor that starts earlier to cover the time a singing clip frees (anchors.ts) plays at its own speed only (Paul, 28 Nov
// 2026: "the dissolve from Canva never alters the speed"; no slow motion the user did not choose): when it is too short, the old fill
// stays and a note names the creative choices.
const ANCHOR_JOIN_MIN_RATE = 1;

export function composeProps(base: RenderBase, choices: ComposeChoices): Composed {
  // A singing shot that ends at its footage end frees time up to the next regular cut. The B-roll shot that follows covers it by
  // starting at the footage end itself (same clip, so every later story clip stays on its line); where that clip cannot (no footage),
  // the shot is kept apart and composeOnce fills it (the B-roll before the singer again, else the next story clip, with a note).
  const keep = new Set<number>();
  for (let round = 0; ; round++) {
    const r = composeOnce(base, choices, keep);
    if ("failedJoins" in r && round < 8) {
      for (const f of r.failedJoins) keep.add(f);
      continue;
    }
    return r as Composed;
  }
}

function composeOnce(base: RenderBase, choices: ComposeChoices, keepFoot: ReadonlySet<number>): Composed | { failedJoins: number[] } {
  let plan = base.filmShots ? base.plan : (choices.plan ?? base.plan);
  const platform = base.platform ?? { format: DEFAULT_FORMAT, safeZone: DEFAULT_SAFE_ZONE, lyricsAt: 0.45, textScale: 1 };
  const bars = choices.cinematicBars ?? base.cinematicBars;
  const layoutOf = platform.lyricSafeZone ? undefined : platform.textLayout;
  const area = areaForLayout(lyricArea(platform.format, platform.lyricSafeZone ?? platform.safeZone, platform.lyricsAt, bars), layoutOf, platform.lyricsAt, platform.format.height);
  const timed = lyricFrames(base, choices.leadMs ?? DEFAULT_LEAD_MS, choices.lyricsOffsetMs ?? 0, !!choices.effects, choices.effects?.gap);
  // Each line with its textboard card (the card's look; without a textboard: unchanged).
  const allLines = base.cards
    ? timed.map((l, k) => (base.cards![k] ? withCard(l, base.cards![k]!, { area, nextStartFrame: timed[k + 1]?.startFrame ?? null, durationInFrames: base.durationInFrames }) : l))
    : timed;
  const lyrics = allLines
    .map((l) => ({ ...l, startFrame: Math.max(0, l.startFrame), endFrame: Math.min(base.durationInFrames, l.endFrame) }))
    .filter((l) => l.endFrame > l.startFrame);

  // Story anchors: their cuts go into the plan (they win over the regular cut rate).
  // (With the lines' sung ends: an anchor holds until its line is sung, also without lyric effects.)
  // The soft entry into a singing clip (the V2 → V1 change, tracks.ts): off with the cut variation, the crisp style, or the
  // clip's own "comes in with: cut", which win; then the singer's cut stays on its beat.
  const hardCuts = choices.transitions === "cut" || base.transitions?.style === "crisp";
  const noFade = new Set((base.anchors ?? []).filter((a) => base.transitions?.byClip?.[a.clipId] === "cut").map((a) => a.clipId));
  let anchorPlan =
    base.anchors?.length && base.beats && base.clips.length
      ? planAnchors(plan, base.beats, base.anchors.map((a) => (a.syncMs != null && a.footageFrames === undefined ? { ...a, footageFrames: singerFootage(base.clips.find((c) => c.id === a.clipId)) } : a)), lyricFrames(base, choices.leadMs ?? DEFAULT_LEAD_MS, choices.lyricsOffsetMs ?? 0, true, choices.effects?.gap), { singerFade: !hardCuts, noFade, keepFoot })
      : null;
  if (anchorPlan) plan = anchorPlan.plan;
  // The user's rolls last: a cut moved by hand is final, also an anchor's (the cuts the user saw are matched).
  if (base.timeline?.cuts.length && base.beats?.length) plan = applyCutMoves(plan, base.beats, base.timeline.cuts).plan;
  // B-roll inserts last (27 Nov 2026): over the edit as it stands, never over a singing shot; the anchors' shots keep
  // their clips by time.
  let insertShots = new Map<number, ResolvedInsert>();
  const insertNotes: string[] = [];
  if (base.inserts?.length && base.beats?.length && base.clips.length) {
    const b0 = [plan.start_frame, ...plan.cuts.map((c) => c.frame)];
    const shotsBefore = [...(anchorPlan?.shots ?? [])];
    const protect = shotsBefore.filter(([, a]) => a.syncMs != null).map(([i]) => ({ from: b0[i], to: b0[i + 1] ?? plan.end_frame }));
    const r = planInserts(plan, base.beats, base.inserts, protect);
    plan = r.plan;
    insertShots = r.shots;
    insertNotes.push(...r.notes);
    if (anchorPlan) {
      const b1 = [plan.start_frame, ...plan.cuts.map((c) => c.frame)];
      const at = (i: number | null) => (i === null ? null : b1.indexOf(b0[i]) >= 0 ? b1.indexOf(b0[i]) : null);
      anchorPlan = {
        ...anchorPlan,
        plan,
        shots: new Map(shotsBefore.flatMap(([i, a]) => (at(i) === null ? [] : [[at(i)!, a] as [number, ResolvedAnchor]]))),
        uses: anchorPlan.uses.map((u) => (u.shot === null ? u : { ...u, shot: at(u.shot) })),
      };
    }
  }
  const bounds = [0, ...plan.cuts.map((c) => c.frame - plan.start_frame), base.durationInFrames];
  const { byShot, warnings } = pinsToShots(base.pins, allLines, bounds);
  warnings.push(...insertNotes);
  if (base.filmShots) {
    // Each shot shows the film shot playing at its start (by time: a singing clip on its lines, an anchor, splits the
    // film's shots and plays over them, in time with the song; 27 Nov 2026).
    byShot.clear();
    const film = [0, ...base.plan.cuts.map((c) => c.frame - base.plan.start_frame), base.durationInFrames];
    for (let i = 0; i < bounds.length - 1; i++) {
      let j = 0;
      while (j + 1 < film.length - 1 && film[j + 1] <= bounds[i]) j++;
      if (base.filmShots[j] !== undefined) byShot.set(i, base.filmShots[j]);
    }
  }
  const notes: string[] = [];
  const clipStarts = new Map<number, number>();
  const exact = new Set<number>(); // singing clips' shots (lip sync): normal speed from the frame that matches the song
  const anchorOnly = new Set([...(base.anchors ?? []).filter((a) => a.syncMs != null).map((a) => a.clipId), ...base.clips.filter((c) => c.lineOnly).map((c) => c.id)]);
  for (const [shot, a] of anchorPlan?.shots ?? []) {
    // The anchor wins over a pin on the same shot.
    const pinned = byShot.get(shot);
    const pin = pinned && pinned !== a.clipId ? base.pins.find((p) => p.clipId === pinned) : undefined;
    if (pin) notes.push(`pins.txt line ${pin.lineNumber} "${pin.text}" (${pin.clipName}) gives way to the anchor on line ${a.line} (${a.clipName})`);
    byShot.set(shot, a.clipId);
    // Its clipIn, else the window around the clip's best moment (the clip editor's, else the strongest 2 s).
    const clip = base.clips.find((c) => c.id === a.clipId);
    const length = bounds[shot + 1] - bounds[shot];
    let inMs = a.clipInMs ?? clip?.in_ms ?? 0;
    if (a.clipInMs === null && clip?.best_ms !== undefined) {
      const needMs = (length * 1000 * (clip.speed ?? 1)) / VIDEO.fps;
      const from = clip.in_ms ?? 0;
      inMs = Math.max(from, Math.min(clip.best_ms + BEST_WINDOW_MS / 2 - needMs / 2, (clip.out_ms ?? clip.duration_ms) - needMs));
    }
    clipStarts.set(shot, Math.round((inMs * VIDEO.fps) / 1000));
    if (a.syncMs != null) {
      // Lip sync: the clip frame that belongs to this moment of the song (song frames: the plan's own).
      clipStarts.set(shot, Math.max(0, plan.start_frame + bounds[shot] - Math.round((a.syncMs * VIDEO.fps) / 1000)));
      exact.add(shot);
    }
  }

  const insertIdx = new Set<number>();
  for (const [frame, ins] of insertShots) {
    const i = bounds.indexOf(frame - plan.start_frame);
    if (i < 0) continue;
    byShot.set(i, ins.clipId);
    insertIdx.add(i);
  }

  // The user's slips: that shot plays another part of its clip. The story order decides which clip plays
  // in a shot, so a slip counts only while the order still puts the slip's clip there (the order changed in
  // Prepare or Shape: the slip is left aside). On an anchored shot only with the anchor's own clip.
  const slips: { shot: number; clipId: string; inMs: number }[] = [];
  if (base.timeline?.slips.length) {
    for (const [i, start] of bounds.slice(0, -1).entries()) {
      const slip = slipFor(base.timeline.slips, ((plan.start_frame + start) * 1000) / VIDEO.fps);
      const clip = slip && base.clips.find((c) => c.name.toLowerCase() === slip.clip.toLowerCase() && c.kind !== "photo");
      if (!slip || !clip) continue;
      if (anchorPlan?.shots.has(i) && (anchorPlan.shots.get(i)!.clipId !== clip.id || exact.has(i))) continue; // a singing clip stays in time
      slips.push({ shot: i, clipId: clip.id, inMs: slip.in * 1000 });
    }
  }

  const byId = new Map(base.clips.map((c) => [c.id, c]));
  const byIdOf = (id: string) => byId.get(id);
  // No clips (YouTube cover / stills layouts): no shots; the background comes from other props.
  const assignWith = (pins: typeof byShot, starts: typeof clipStarts) => assignClips(
    plan,
    base.clips.map((c) => ({
      id: c.id, name: c.name, duration_ms: c.duration_ms, still: c.kind === "photo",
      ...(c.rank !== undefined ? { rank: c.rank } : {}), ...(c.in_ms !== undefined ? { in_ms: c.in_ms } : {}), ...(c.out_ms !== undefined ? { out_ms: c.out_ms } : {}),
      ...(c.speed !== undefined ? { speed: c.speed } : {}), ...(c.best_ms !== undefined ? { best_ms: c.best_ms } : {}), ...(c.best_from === "clip editor" ? { best_user: true } : {}),
    })),
    choices.seed,
    { order: choices.order ?? "story", pins, loopEnding: platform.loopEnding, clipStarts: starts, ...(choices.moment ? { moment: choices.moment } : {}), anchored: new Set([...(anchorPlan?.shots.keys() ?? []), ...insertIdx]), exact, anchorOnly, covers: new Set([...(anchorPlan?.shots ?? [])].filter(([, a]) => a.cover).map(([i]) => i)) },
  );
  let assigned = !base.clips.length ? [] : assignWith(byShot, clipStarts);
  // The time a singing shot frees (it ends at its footage end, anchors.ts): the next B-roll shot covers it by starting there; when
  // that clip has no footage for it, the shot stays apart and is filled below.
  if (anchorPlan?.joined?.length && assigned.length) {
    const isStoryAnchor = (idx: number) => !!anchorPlan!.shots.get(idx) && anchorPlan!.shots.get(idx)!.syncMs == null;
    const failedJoins = anchorPlan.joined.filter((f) => {
      const idx = bounds.indexOf(f - plan.start_frame);
      const s = assigned[idx];
      const clip = s ? byIdOf(s.clip_id) : undefined;
      return !!s && !!clip && clip.kind !== "photo" && (s.hold_last_frame || s.playback_rate < (isStoryAnchor(idx) ? ANCHOR_JOIN_MIN_RATE : JOIN_MIN_RATE));
    });
    if (failedJoins.length) return { failedJoins };
    for (const f of anchorPlan.joined) {
      const idx = bounds.indexOf(f - plan.start_frame);
      const s = assigned[idx];
      const a = anchorPlan.shots.get(idx);
      if (!s || !a || a.syncMs != null || s.playback_rate >= JOIN_MIN_RATE) continue;
      const singer = anchorPlan.shots.get(idx - 1);
      notes.push(`line ${a.line}: ${a.clipName.replace(/\.[^.]+$/, "")} starts at ${clockOf(plan.start_frame + bounds[idx])}${singer ? `, where line ${singer.line}'s singing clip ends,` : ""} so no other clip of your story moves against the lyrics; to last that long it plays in slow motion (${s.playback_rate.toFixed(2)}x). A clip of ${(s.duration_frames / VIDEO.fps).toFixed(1)} s would play at normal speed`);
    }
  }
  const freedNotes: string[] = [];
  if (anchorPlan?.footCuts?.length && assigned.length) {
    let covered = false;
    for (const f of anchorPlan.footCuts) {
      if (anchorPlan.joined?.includes(f)) continue;
      const i = bounds.indexOf(f - plan.start_frame);
      const singer = anchorPlan.shots.get(i - 1);
      if (i < 2 || !singer || singer.syncMs == null || !assigned[i] || exact.has(i) || insertIdx.has(i) || byShot.has(i)) continue;
      // The B-roll before the singer comes back after it, playing on from where it stopped (a cut-away's return): no story clip moves.
      const before = assigned[i - 2];
      const clip = before ? byIdOf(before.clip_id) : undefined;
      const ok = !!before && !!clip && !exact.has(i - 2) && !anchorPlan.shots.has(i - 2) && !insertIdx.has(i - 2) && assigned[i + 1]?.clip_id !== before.clip_id;
      if (ok && clip) {
        const photo = clip.kind === "photo";
        const from = before.clip_start_frame + Math.round(before.duration_frames * before.playback_rate);
        const speed = Math.min(1, Math.max(0.5, clip.speed ?? 1));
        const outF = Math.min(clip.durationFrames, Math.floor(((clip.out_ms ?? clip.duration_ms) * VIDEO.fps) / 1000));
        if (photo || from + Math.ceil(assigned[i].duration_frames * speed) <= outF) {
          byShot.set(i, before.clip_id);
          clipStarts.set(i, photo ? 0 : from);
          covered = true;
          continue;
        }
      }
      // No silent decision (Paul, 28 Nov 2026): the time is filled the old way (the next clip of his story), and the creative choices that
      // would keep every clip on its line are named.
      const next = assigned[i + 1];
      const nextName = next && !exact.has(i + 1) ? byIdOf(next.clip_id)?.name?.replace(/\.[^.]+$/, "") : undefined;
      const secs = (assigned[i].duration_frames / VIDEO.fps).toFixed(1);
      freedNotes.push(`line ${singer.line}: ${secs} s to fill after the singing clip: ${nextName ? `let ${nextName} start earlier (its footage is too short to enter ${secs} s sooner), or ` : ""}add a longer singing take. Until then the next clip of your story fills it, so the clips after it come one place earlier against the lyrics`);
    }
    if (covered) assigned = assignWith(byShot, clipStarts);
  }
  // After a B-roll insert the shot it interrupted plays on, as if the insert were laid over it (a pro's cut-away).
  const playOn = () => {
    for (const k of insertIdx) {
      const before = assigned[k - 1];
      const after = assigned[k + 1];
      const insert = assigned[k];
      if (!before || !after || !insert || before.clip_id !== after.clip_id || exact.has(k + 1)) continue;
      const clip = byIdOf(after.clip_id);
      if (!clip || clip.kind === "photo") continue;
      const from = before.clip_start_frame + Math.round((before.duration_frames + insert.duration_frames) * before.playback_rate);
      if (from + after.duration_frames * after.playback_rate <= clip.durationFrames) assigned[k + 1] = { ...after, clip_start_frame: from };
    }
  };
  if (slips.length && assigned.length) {
    const kept = slips.filter((x) => assigned[x.shot]?.clip_id === x.clipId);
    if (kept.length) {
      const pins = new Map(byShot);
      const starts = new Map(clipStarts);
      for (const x of kept) {
        pins.set(x.shot, x.clipId);
        starts.set(x.shot, Math.round((x.inMs * VIDEO.fps) / 1000));
      }
      assigned = assignWith(pins, starts);
    }
  }
  playOn();
  // Photo moves are seeded per shot, so they do not depend on the other clips.
  const motionFor = (index: number) => kenBurns(mulberry32((choices.seed * 7919 + index * 104_729 + 17) >>> 0));
  const shots = assigned.map((s, index) => {
    const clip = byId.get(s.clip_id)!;
    const photo = clip.kind === "photo";
    let motion = photo ? motionFor(index) : undefined;
    if (photo && s.loop) {
      // The last photo shot ends exactly where the first one's move starts (seamless loop).
      const first = motionFor(0);
      motion = { ...motion!, toZoom: first.fromZoom, toX: first.fromX, toY: first.fromY };
    }
    return {
      start: s.start_frame - plan.start_frame,
      duration: s.duration_frames,
      src: clip.path,
      clipStartFrame: s.clip_start_frame,
      clipDurationFrames: photo ? s.duration_frames : clip.durationFrames,
      playbackRate: s.playback_rate,
      holdLastFrame: s.hold_last_frame,
      ...(photo ? { kind: "photo" as const, motion } : {}),
      ...(clip.fit === "fill" ? { fit: "fill" as const } : {}),
    } as LyricVideoProps["shots"][number];
  });

  // Dissolves: into anchored shots about a bar (centred on the cut), automatic ones about 1.5 s in whole beats; dips to black
  // into a chorus; cuts. First what each cut wants, then fitHandles (src/handles.ts) fits every dissolve to the
  // frames the clips really have: it slides a clip inside the part the user kept, slows it a little, or shortens
  // the dissolve, so no frame is ever frozen.
  const bar = barFrames(base.beats ?? []);
  const wanted = new Map<number, number>();
  // The soft entry into and exit out of a singing take (28 Nov 2026, Paul: "the transition into singing clips is harsh again").
  // A singing clip stays locked to the song at 1.00x: never moved, slowed, frozen or faded, whatever made it (an InfiniteTalk
  // take, an MV Generator take, a shot of a music video, the singer coming back after a hidden moment, a singing clip over a
  // Mini film): all of them are anchors with a sync time, so they all come here. The softness comes from the B-roll beside it:
  //   in:  the shot BEFORE the singing clip plays on past the cut and dissolves OUT over the singer's first 0.4 s (the singer
  //        is full underneath from its cut frame; the cut sits 0.4 s before a beat, so the dissolve ENDS on the beat);
  //   out: the shot AFTER it starts early and dissolves IN over the singer's release (0.3 s after the line's sung end).
  // (One rule for every source, defined once: tracks.ts V2_V1_CHANGE; the cut is placed in anchors.ts.)
  // Where the B-roll has no footage to give, fitHandles (src/handles.ts) shortens that or leaves a hard cut with a note; it
  // never freezes a frame. Not when the variation, the crisp style or the clip's own "comes in with: cut" says cut, and not
  // between two singing clips (nothing of either may be faded).
  const singingShots = new Set<number>([...(anchorPlan?.shots ?? [])].filter(([, a]) => a.syncMs != null).map(([i]) => i));
  const softIn = new Set<number>(); // singing shots entered softly
  const softOut = new Set<number>(); // B-roll shots after a singing shot, coming in early over its end
  const comesInCut = (i: number) => base.transitions?.byClip?.[assigned[i].clip_id] === "cut";
  for (const i of [...singingShots].sort((x, y) => x - y)) {
    if (hardCuts) break;
    if (i > 0 && shots[i - 1] && !singingShots.has(i - 1) && !comesInCut(i)) softIn.add(i);
    if (shots[i + 1] && !singingShots.has(i + 1) && !comesInCut(i + 1)) softOut.add(i + 1);
  }
  for (const [index, a] of [...(anchorPlan?.shots ?? [])].sort((x, y) => x[0] - y[0])) {
    if (a.syncMs != null) continue;
    const transition = choices.transitions === "cut" || choices.transitions === "dissolve" ? choices.transitions : a.transition;
    if (transition === "dissolve" && index > 0 && shots[index] && shots[index - 1]) wanted.set(index, bar);
  }
  let transitionPlan: { text: string; kinds: TransitionKind[] } | null = null;
  const dips: { frame: number; frames: number }[] = [];
  if (base.transitions && shots.length > 1) {
    const t = base.transitions;
    const anchored = new Set(anchorPlan?.shots.keys() ?? []);
    const cuts = shots.flatMap((sh, index) =>
      index === 0 || anchored.has(index)
        ? []
        : [{ shot: index, songMs: Math.round(((plan.start_frame + sh.start) * 1000) / VIDEO.fps), ...(t.byClip?.[assigned[index].clip_id] ? { fixed: t.byClip[assigned[index].clip_id] } : {}) }],
    );
    const planned = planTransitions({ style: t.style, feel: t.feel, cuts, hooks: t.hooks, sung: t.sung, barMs: (bar * 1000) / VIDEO.fps });
    for (const [index, kind] of planned.kinds) {
      if (kind === "dip") dips.push({ frame: shots[index].start, frames: Math.min(18, Math.max(8, Math.round(bar / 2))) });
      if (kind === "dissolve") wanted.set(index, autoDissolveFrames(bar));
    }
    transitionPlan = { text: planned.text, kinds: [] };
  }
  // (After the automatic transitions, which must not override them; a dip to black into a shot is as soft as it needs to be.)
  for (const i of softIn) wanted.set(i, SOFT_ENTRY_FRAMES);
  for (const i of [...softOut]) {
    if (dips.some((d) => d.frame === shots[i].start)) softOut.delete(i);
    else wanted.set(i, SOFT_EXIT_FRAMES);
  }
  if (wanted.size) {
    const loops = assigned.some((s) => s.loop) || !!base.loopInto;
    const toFrames = (ms: number) => Math.floor((ms * VIDEO.fps) / 1000);
    const fitted = fitHandles(
      shots.map((sh, i) => {
        const clip = byId.get(assigned[i].clip_id);
        const total = Math.min(sh.clipDurationFrames, clip ? toFrames(clip.duration_ms) || sh.clipDurationFrames : sh.clipDurationFrames);
        const lo = Math.min(sh.clipStartFrame, Math.max(0, toFrames(clip?.in_ms ?? 0)));
        const hi = Math.min(total, clip?.out_ms !== undefined ? Math.max(lo + 1, toFrames(clip.out_ms)) : total);
        return {
          video: sh.kind !== "photo",
          duration: sh.duration,
          clipStartFrame: sh.clipStartFrame,
          playbackRate: sh.playbackRate,
          holdLastFrame: sh.holdLastFrame,
          lo,
          hi,
          fixed: exact.has(i) || !!assigned[i].loop || (loops && i === 0),
          ...(softIn.has(i) ? { singingIn: true } : {}),
          ...(softOut.has(i) ? { fadeInBeforeCut: true } : {}),
        };
      }),
      wanted,
      VIDEO.fps,
    );
    fitted.shots.forEach((f, i) => {
      const { dissolve: _d, tail: _t, tailOver: _o, ...rest } = shots[i];
      shots[i] = { ...rest, clipStartFrame: f.clipStartFrame, playbackRate: f.playbackRate, ...(f.dissolve ? { dissolve: f.dissolve } : {}), ...(f.tail ? { tail: f.tail } : {}), ...(f.tailOver ? { tailOver: true } : {}) };
    });
    for (const n of fitted.notes) shots[n.shot] = { ...shots[n.shot], fitNotes: [...(shots[n.shot].fitNotes ?? []), n.text] };
  }
  if (transitionPlan) transitionPlan.kinds = shots.map((s, i) => (i === 0 ? "cut" : dips.some((d) => d.frame === s.start) ? "dip" : s.dissolve || shots[i - 1]?.tailOver ? "dissolve" : "cut"));
  const anchors: AnchorReport | null = anchorPlan
    ? {
        uses: anchorPlan.uses.map((u) => {
          const s = u.shot !== null ? assigned[u.shot] : undefined;
          const transition = u.lipsync ? (u.shot !== null && !!shots[u.shot - 1]?.tailOver ? "dissolve" : "cut") : choices.transitions === "cut" || choices.transitions === "dissolve" ? choices.transitions : u.transition;
          return { ...u, transition, ...(s && s.playback_rate < 1 ? { playback_rate: s.playback_rate } : {}) };
        }),
        conflicts: anchorPlan.conflicts,
        notes: [...anchorPlan.notes, ...freedNotes, ...notes],
      }
    : null;

  const entry = base.styles[choices.style];
  return {
    props: {
      audio: base.audio,
      durationInFrames: base.durationInFrames,
      cutFrames: plan.cuts.map((c) => c.frame - plan.start_frame),
      shots,
      lyrics,
      style: entry.style,
      hookFont: entry.hookFont,
      fonts: entry.fonts,
      textSize: Math.round((choices.textSize ?? entry.textSize) * platform.textScale),
      colour: choices.colour ?? base.colour,
      cinematicBars: bars,
      format: platform.format,
      safeZone: platform.safeZone,
      lyricArea: area,
      lyricsAt: platform.lyricsAt,
      ...(layoutOf ? { textLayout: layoutOf } : {}),
      ...(choices.effects ? { lyricEffects: choices.effects } : {}),
      ...(dips.length ? { dips } : {}),
      ...(base.lyricBacking ? { lyricBacking: true } : {}),
      ...(base.endDim ? { endDim: base.endDim } : {}),
      ...(base.picture ? { picture: base.picture } : {}),
      ...(base.loopInto && shots.length > 1 && !assigned.at(-1)?.loop ? { loopInto: { frames: Math.max(4, Math.min(base.loopInto, Math.floor(shots.at(-1)!.duration / 2))) } } : {}),
    },
    warnings,
    anchors,
    transitions: transitionPlan,
  };
}

// An automatic dissolve: about 1.5 s (Paul's own length in Canva, 22 Nov 2026), in whole beats so it stays in time.
export const AUTO_DISSOLVE_SECONDS = 1.5;
export function autoDissolveFrames(barFrames: number): number {
  const beat = barFrames / 4;
  return Math.round(Math.max(1, Math.round((AUTO_DISSOLVE_SECONDS * VIDEO.fps) / beat)) * beat);
}

// One bar in frames: the median gap between downbeats (2 s at 120 BPM without beats).
function barFrames(beats: readonly Beat[]): number {
  const downs = beats.filter((b) => b.is_downbeat).map((b) => b.time_ms);
  const gaps = downs.slice(1).map((t, i) => t - downs[i]).sort((a, b) => a - b);
  return Math.round(((gaps.length ? gaps[Math.floor(gaps.length / 2)] : 2000) * VIDEO.fps) / 1000);
}
