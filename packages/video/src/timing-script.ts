// The timing script (6 Dec 2026, from the TopView tutorial Paul shared: "AI cannot hear the music, so hand it the
// timing"). A video model gets the voice (singing takes) or nothing at all (Animate), so it guesses when words land and
// where the music lifts. The app already knows: each line's sung start and end, the bar lines (downbeats) and the
// music's big moments (music-cues.ts: build, drop, breakdown …). A take keeps those cues in song time (TimingCues); the
// words sent are written per request window, in seconds from that request's first frame, so a take sent in parts or
// with extra voice before it (the MV Generator's handles) still gets times that match what it hears.
// Pure: no files, no network.

export type TimingEventType = "build" | "drop" | "breakdown" | "silence" | "drums in" | "drums out" | "brighter" | "darker";
export type TimingCues = {
  lines: { fromMs: number; toMs: number; text: string; holdFromMs?: number }[]; // sung start .. sung end (a held last note included), song ms; holdFromMs: where the aligned words end and the hold begins
  downbeats: number[]; // song ms
  events: { type: TimingEventType; at_ms: number; to_ms?: number }[]; // song ms
};

export const TIMING_MAX = 480; // characters: the script never crowds out the cue, the script and the Film look
const MAX_BEATS = 8;
const MAX_EVENTS = 3;
const BREATH_MIN_MS = 300; // a gap between sung lines this long or more is said as a breath
const WAIT_MIN_MS = 500; // silence before the first sung line this long or more is said
const TEXT_MAX = 48;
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

// The cues of a song stretch (what a take keeps): only what falls inside fromMs .. toMs.
export function timingCuesFor(
  range: { fromMs: number; toMs: number },
  lines: readonly { startMs: number | null; endMs: number | null; text: string }[],
  downbeats: readonly number[],
  events: readonly { type: string; at_ms: number; to_ms?: number }[],
): TimingCues {
  const inside = (ms: number) => ms >= range.fromMs && ms < range.toMs;
  return {
    lines: lines
      .filter((l) => l.startMs !== null && l.endMs !== null && l.endMs! > range.fromMs && l.startMs! < range.toMs && l.text.trim())
      .map((l) => ({ fromMs: Math.max(range.fromMs, l.startMs!), toMs: Math.min(range.toMs, l.endMs!), text: l.text.trim() }))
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
    return end - l.toMs >= HOLD_MIN_MS ? { ...l, toMs: end, holdFromMs: l.toMs } : l;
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
  const lines = c.lines.filter((l) => l.toMs > fromMs && l.fromMs < toMs).map((l) => ({ fromMs: Math.max(fromMs, l.fromMs), toMs: Math.min(toMs, l.toMs), text: l.text, holdFromMs: l.holdFromMs !== undefined && l.holdFromMs > fromMs && l.holdFromMs < Math.min(toMs, l.toMs) ? l.holdFromMs : undefined }));
  if (!lines.length && !c.downbeats.some((b) => b >= fromMs && b < toMs)) return "";
  return fit((nb, ne, nt) => {
    const cut = (t: string) => (t.length > nt ? `${t.slice(0, nt - 1).trimEnd()}…` : t);
    const parts: string[] = [];
    if (lines.length && lines[0].fromMs - fromMs >= WAIT_MIN_MS) parts.push(`0.0–${s(lines[0].fromMs - fromMs)} waits, mouth closed`);
    lines.forEach((l, i) => {
      const word = l.holdFromMs !== undefined && nt >= 24 ? lastWord(l.text) : "";
      const hold = word ? `, holding the last word "${word}" from ${s(l.holdFromMs! - fromMs)}, mouth open on its vowel, until ${s(l.toMs - fromMs)}, then closes` : "";
      parts.push(`${s(l.fromMs - fromMs)}–${s(l.toMs - fromMs)} sings ${quote(cut(l.text))}${hold}`);
      const next = lines[i + 1];
      if (next && next.fromMs - l.toMs >= BREATH_MIN_MS) parts.push(`${s(l.toMs - fromMs)}–${s(next.fromMs - fromMs)} a breath, mouth closed`);
    });
    const beats = beatsIn(c, fromMs, toMs, nb);
    if (beats.length) parts.push(`bar lines at ${beats.join(", ")}`);
    parts.push(...eventsText(c, fromMs, toMs, ne));
    return `Timing, in seconds from the first frame: ${parts.join("; ")}`;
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
