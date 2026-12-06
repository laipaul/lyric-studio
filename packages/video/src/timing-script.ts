// The timing script (6 Dec 2026, from the TopView tutorial Paul shared: "AI cannot hear the music, so hand it the
// timing"). A video model gets the voice (singing takes) or nothing at all (Animate), so it guesses when words land and
// where the music lifts. The app already knows: each line's sung start and end, the bar lines (downbeats) and the
// music's big moments (music-cues.ts: build, drop, breakdown …). A take keeps those cues in song time (TimingCues); the
// words sent are written per request window, in seconds from that request's first frame, so a take sent in parts or
// with extra voice before it (the MV Generator's handles) still gets times that match what it hears.
// Pure: no files, no network.

export type TimingEventType = "build" | "drop" | "breakdown" | "silence" | "drums in" | "drums out" | "brighter" | "darker";
export type CueWord = { text: string; fromMs: number; toMs: number }; // one sung word, song ms: it ends where the next begins
export type TimingCues = {
  lines: { fromMs: number; toMs: number; text: string; holdFromMs?: number; words?: CueWord[] }[]; // sung start .. sung end (a held last note included), song ms; holdFromMs: where the aligned words end and the hold begins
  downbeats: number[]; // song ms
  events: { type: TimingEventType; at_ms: number; to_ms?: number }[]; // song ms
};

export const TIMING_MAX = 480; // characters: the script never crowds out the cue, the script and the Film look
const MAX_BEATS = 8;
const MAX_EVENTS = 3;
const BREATH_MIN_MS = 300; // a gap between sung lines this long or more is said as a breath
const WAIT_MIN_MS = 500; // silence before the first sung line this long or more is said
const TEXT_MAX = 48;
export const HELD_WORD_MS = 1200; // a word sung this long or longer is a held note and is told on its own
export const HOLD_MIN_MS = 400; // a line's voice that runs this much past its aligned end is a held note

const s = (ms: number) => (Math.max(0, ms) / 1000).toFixed(1);
const quote = (t: string) => {
  const one = t.replace(/\s+/g, " ").replace(/"/g, "'").trim();
  return `"${one.length > TEXT_MAX ? `${one.slice(0, TEXT_MAX - 1).trimEnd()}…` : one}"`;
};
const EVENT_WORDS: Record<TimingEventType, (at: string, to?: string) => string> = {
  build: (at, to) => (to ? `the music builds from ${at} to ${to}` : `the music builds from ${at}`),
  drop: (at) => `the music lifts at ${at}`,
  breakdown: (at) => `the music falls quiet at ${at}`,
  silence: (at) => `silence at ${at}`,
  "drums in": (at) => `the drums come in at ${at}`,
  "drums out": (at) => `the drums stop at ${at}`,
  brighter: (at) => `the sound opens up at ${at}`,
  darker: (at) => `the sound turns darker at ${at}`,
};

// Each word runs to the next word's start, the last to the line's end; clamped to the line's (possibly moved) start and
// clipped to fromMs .. toMs. undefined when no word is left.
function wordSpans(words: readonly { text: string; startMs: number }[] | undefined, lineStartMs: number, lineEndMs: number, fromMs: number, toMs: number): CueWord[] | undefined {
  if (!words?.length) return undefined;
  const sorted = words.filter((w) => w.text.trim()).map((w) => ({ text: w.text.trim(), startMs: Math.max(lineStartMs, w.startMs) })).sort((a, b) => a.startMs - b.startMs);
  const out = sorted
    .map((w, i) => ({ text: w.text, fromMs: Math.max(fromMs, w.startMs), toMs: Math.min(toMs, sorted[i + 1]?.startMs ?? lineEndMs) }))
    .filter((w) => w.toMs > w.fromMs);
  return out.length ? out : undefined;
}

// The cues of a song stretch (what a take keeps): only what falls inside fromMs .. toMs.
export function timingCuesFor(
  range: { fromMs: number; toMs: number },
  lines: readonly { startMs: number | null; endMs: number | null; text: string; words?: readonly { text: string; startMs: number }[] }[],
  downbeats: readonly number[],
  events: readonly { type: string; at_ms: number; to_ms?: number }[],
): TimingCues {
  const inside = (ms: number) => ms >= range.fromMs && ms < range.toMs;
  return {
    lines: lines
      .filter((l) => l.startMs !== null && l.endMs !== null && l.endMs! > range.fromMs && l.startMs! < range.toMs && l.text.trim())
      .map((l) => {
        const fromMs = Math.max(range.fromMs, l.startMs!);
        const toMs = Math.min(range.toMs, l.endMs!);
        const words = wordSpans(l.words, l.startMs!, l.endMs!, fromMs, toMs);
        return { fromMs, toMs, text: l.text.trim(), ...(words ? { words } : {}) };
      })
      .sort((a, b) => a.fromMs - b.fromMs),
    downbeats: downbeats.filter(inside).sort((a, b) => a - b),
    events: events.filter((e) => inside(e.at_ms) && e.type in EVENT_WORDS).map((e) => ({ type: e.type as TimingEventType, at_ms: e.at_ms, ...(e.to_ms !== undefined ? { to_ms: e.to_ms } : {}) })).sort((a, b) => a.at_ms - b.at_ms),
  };
}

// A held last note (6 Dec 2026): the lyric timing ends a line at its aligned word end, but the voice may hold the last
// vowel well past it. `rests` are the measured pauses of the vocal (song ms): the voice really stops at the first rest that
// ends after the line's end (or at rangeToMs when none does), never past the next line's start. A line extended by
// HOLD_MIN_MS or more keeps its aligned end as holdFromMs.
export function holdLineEnds(c: TimingCues, rests: readonly { fromMs: number; toMs: number }[], rangeToMs: number): TimingCues {
  const lines = c.lines.map((l, i) => {
    const rest = rests.find((r) => r.toMs > l.toMs);
    let end = rest ? Math.max(l.toMs, rest.fromMs) : rangeToMs;
    const next = c.lines[i + 1];
    if (next) end = Math.min(end, next.fromMs);
    end = Math.min(end, rangeToMs);
    if (end - l.toMs < HOLD_MIN_MS) return l;
    const words = l.words?.map((w, k, all) => (k === all.length - 1 ? { ...w, toMs: end } : w));
    return { ...l, toMs: end, holdFromMs: l.toMs, ...(words ? { words } : {}) };
  });
  return { ...c, lines };
}
const lastWord = (t: string) => {
  const w = t.replace(/\s+/g, " ").trim().split(" ").pop() ?? "";
  return w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").replace(/"/g, "'");
};

function eventsText(c: TimingCues, fromMs: number, toMs: number, n = MAX_EVENTS): string[] {
  return c.events
    .filter((e) => e.at_ms >= fromMs && e.at_ms < toMs)
    .slice(0, n)
    .map((e) => EVENT_WORDS[e.type](s(e.at_ms - fromMs), e.to_ms !== undefined ? s(Math.min(e.to_ms, toMs) - fromMs) : undefined));
}
const beatsIn = (c: TimingCues, fromMs: number, toMs: number, n = MAX_BEATS) =>
  c.downbeats
    .filter((b) => b >= fromMs && b < toMs)
    .slice(0, n)
    .map((b) => s(b - fromMs));

// Shortens to TIMING_MAX: fewer beats first, then fewer events, then the line texts cut shorter.
function fit(build: (beats: number, events: number, text: number) => string): string {
  for (const [b, e, t] of [[MAX_BEATS, MAX_EVENTS, TEXT_MAX], [4, MAX_EVENTS, TEXT_MAX], [4, 1, TEXT_MAX], [0, 1, 32], [0, 0, 24], [0, 0, 12]] as const) {
    const out = build(b, e, t);
    if (out.length <= TIMING_MAX) return out;
  }
  return build(0, 0, 12).slice(0, TIMING_MAX - 1).trimEnd() + "…";
}

// For a singing request (the voice is sent with it): when each line is sung, the breaths between them, the bar lines and
// the music's big moments, in seconds from the request's first frame. "" when the window holds nothing to say.
export function singTimingText(c: TimingCues, fromMs: number, toMs: number): string {
  const lines = c.lines.filter((l) => l.toMs > fromMs && l.fromMs < toMs).map((l) => ({ fromMs: Math.max(fromMs, l.fromMs), toMs: Math.min(toMs, l.toMs), text: l.text, words: l.words?.map((w) => ({ ...w, fromMs: Math.max(fromMs, w.fromMs), toMs: Math.min(toMs, w.toMs) })).filter((w) => w.toMs > w.fromMs), holdFromMs: l.holdFromMs !== undefined && l.holdFromMs > fromMs && l.holdFromMs < Math.min(toMs, l.toMs) ? l.holdFromMs : undefined }));
  if (!lines.length && !c.downbeats.some((b) => b >= fromMs && b < toMs)) return "";
  return fit((nb, ne, nt) => {
    const cut = (t: string) => (t.length > nt ? `${t.slice(0, nt - 1).trimEnd()}…` : t);
    const parts: string[] = [];
    if (lines.length && lines[0].fromMs - fromMs >= WAIT_MIN_MS) parts.push(`0.0–${s(lines[0].fromMs - fromMs)} waits, mouth closed`);
    let held = false;
    lines.forEach((l, i) => {
      if (l.words?.some((w) => w.toMs - w.fromMs >= HELD_WORD_MS)) {
        // Words told one by one (6 Dec 2026, Wedding Day "yours" held 7.6 s): runs of short words sung, each held word held.
        held = true;
        let run: CueWord[] = [];
        const flush = () => {
          if (run.length) parts.push(`${s(run[0].fromMs - fromMs)}–${s(run[run.length - 1].toMs - fromMs)} sings ${quote(cut(run.map((w) => w.text).join(" ")))}`);
          run = [];
        };
        for (const w of l.words) {
          if (w.toMs - w.fromMs >= HELD_WORD_MS) {
            flush();
            parts.push(`${s(w.fromMs - fromMs)}–${s(w.toMs - fromMs)} holds ${quote(w.text)}`);
          } else run.push(w);
        }
        flush();
      } else if (l.holdFromMs !== undefined) {
        held = true;
        parts.push(`${s(l.fromMs - fromMs)}–${s(l.holdFromMs - fromMs)} sings ${quote(cut(l.text))}`, `${s(l.holdFromMs - fromMs)}–${s(l.toMs - fromMs)} holds ${quote(lastWord(l.text))}`);
      } else parts.push(`${s(l.fromMs - fromMs)}–${s(l.toMs - fromMs)} sings ${quote(cut(l.text))}`);
      const next = lines[i + 1];
      if (next && next.fromMs - l.toMs >= BREATH_MIN_MS) parts.push(`${s(l.toMs - fromMs)}–${s(next.fromMs - fromMs)} a breath, mouth closed`);
    });
    const beats = beatsIn(c, fromMs, toMs, nb);
    if (beats.length) parts.push(`bar lines at ${beats.join(", ")}`);
    parts.push(...eventsText(c, fromMs, toMs, ne));
    return `Timing, in seconds from the first frame: ${parts.join("; ")}${held ? ". On every held word the mouth stays open on its vowel, without new words, until the hold ends" : ""}`;
  });
}

// For an Animate request (no sound is sent): the bar lines as movement cues and the music's big moments; no words (B-roll
// never sings). "" when the window holds no beat and no moment.
export function moveTimingText(c: TimingCues, fromMs: number, toMs: number): string {
  if (!c.downbeats.some((b) => b >= fromMs && b < toMs) && !c.events.some((e) => e.at_ms >= fromMs && e.at_ms < toMs)) return "";
  return fit((nb, ne) => {
    const parts: string[] = [];
    const beats = beatsIn(c, fromMs, toMs, nb || 4);
    if (beats.length) parts.push(`strong beats at ${beats.join(", ")}: let the main movements land on them`);
    parts.push(...eventsText(c, fromMs, toMs, ne));
    return parts.length ? `Timing, in seconds from the first frame: ${parts.join("; ")}` : "";
  });
}
