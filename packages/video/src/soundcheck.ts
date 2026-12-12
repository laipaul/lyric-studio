// Sound Check (12 Dec 2026): the rules that turn measurements, reviews and streaming numbers into the four
// indicators of a song (artistic quality, production quality, audience response, commercial exposure).
// Pure logic (no files): node/soundcheck.ts reads and writes. Agreed with Paul and Jen (ChatGPT), 12 Dec 2026:
// 100 points = reviewer 75 (artistic 60, arrangement 5, mix 5, AI artefacts 5) + Claude 15 (technical mastering 10,
// AI artefacts 5, provisional until a listen confirms) + Paul 10 (artistic satisfaction: does it deliver the intention).
// Measured facts, estimates and opinions are never mixed: each indicator says what it is built from.

export const SCORE_PARTS = [
  { id: "melody", label: "Melody and memorability", max: 10, group: "artistic" },
  { id: "emotion", label: "Emotional authenticity", max: 10, group: "artistic" },
  { id: "vocal", label: "Vocal interpretation", max: 10, group: "artistic" },
  { id: "lyrics", label: "Lyrics and storytelling", max: 10, group: "artistic" },
  { id: "identity", label: "Artistic identity", max: 10, group: "artistic" },
  { id: "listenerAppeal", label: "Listener appeal", max: 10, group: "artistic" },
  { id: "arrangement", label: "Arrangement and instrumentation", max: 5, group: "production" },
  { id: "mix", label: "Perceived mix quality", max: 5, group: "production" },
  { id: "aiArtefacts", label: "AI artefacts (by ear)", max: 5, group: "production" },
] as const;
export type ScoreId = (typeof SCORE_PARTS)[number]["id"];
export type Scores = Partial<Record<ScoreId, number | null>>;

// Names other reviewers use for the same parts (Gemini's snake_case JSON, Jen's table words).
const ALIASES: Record<string, ScoreId> = {
  melody: "melody", melody_memorability: "melody", melody_and_memorability: "melody", memorability: "melody",
  emotion: "emotion", emotional_authenticity: "emotion", emotionalauthenticity: "emotion",
  vocal: "vocal", vocals: "vocal", vocal_interpretation: "vocal",
  lyrics: "lyrics", lyrics_storytelling: "lyrics", lyrics_and_storytelling: "lyrics", storytelling: "lyrics",
  identity: "identity", artistic_identity: "identity",
  listenerappeal: "listenerAppeal", listener_appeal: "listenerAppeal", appeal: "listenerAppeal",
  arrangement: "arrangement", arrangement_instrumentation: "arrangement", arrangement_and_instrumentation: "arrangement",
  mix: "mix", perceived_mix_quality: "mix", mix_quality: "mix",
  aiartefacts: "aiArtefacts", ai_artefacts: "aiArtefacts", ai_artifacts: "aiArtefacts", ai_artefacts_perceptual: "aiArtefacts", ai_artifacts_perceptual: "aiArtefacts",
};

export type Observation = { at: string; section?: string; note: string };
export type Review = {
  id: string; // r-<date>-<n>
  song: string; // the song folder's title, as given
  reviewer: string; // "Jen (ChatGPT)", "Gemini (perceptual)", "Paul"...
  blind: boolean; // reviewed without Claude's numbers or the streaming data
  basis: "listened" | "measurements" | "lyrics" | "unknown"; // what the reviewer actually had
  date: string; // YYYY-MM-DD
  scores: Scores;
  summary?: string;
  observations: Observation[];
  actions: string[];
  notes?: string; // added on import (e.g. "saw Jen's numbers first")
  warnings?: string[]; // what the import changed (a score above its maximum...)
};

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() && Number.isFinite(Number(v)) ? Number(v) : null);
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const key = (s: string) => s.toLowerCase().replace(/[^a-z_]/g, "");

export function normaliseScores(raw: unknown, warnings: string[] = []): Scores {
  const out: Scores = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const id = ALIASES[key(k)] ?? ALIASES[key(k).replace(/_/g, "")];
    if (!id) continue;
    const n = num(v);
    if (n === null) continue;
    const max = SCORE_PARTS.find((p) => p.id === id)!.max;
    if (n < 0 || n > max) warnings.push(`${id}: ${n} is outside 0-${max}, kept as ${Math.min(max, Math.max(0, n))}`);
    out[id] = Math.min(max, Math.max(0, n));
  }
  return out;
}

// One review from any of the shapes we receive: ours, Gemini's (track_title, scores{melody_memorability...},
// timestamped_observations[{timestamp, section, observation}], action_items) or a loose one.
export function normaliseReview(raw: unknown, defaults: { reviewer?: string; blind?: boolean; basis?: Review["basis"]; date?: string; notes?: string } = {}): Review {
  const r = (raw ?? {}) as Record<string, unknown>;
  const warnings: string[] = [];
  const song = str(r.song) || str(r.title) || str(r.track_title) || str(r.track);
  if (!song) throw new Error("A review has no song title (song, title or track_title)");
  const obsRaw = (r.observations ?? r.timestamped_observations ?? r.timestamps ?? []) as unknown[];
  const observations: Observation[] = Array.isArray(obsRaw)
    ? obsRaw.map((o) => {
        const x = (o ?? {}) as Record<string, unknown>;
        return { at: str(x.at) || str(x.timestamp) || str(x.time), ...(str(x.section) ? { section: str(x.section) } : {}), note: str(x.note) || str(x.observation) || str(x.text) };
      }).filter((o) => o.note)
    : [];
  const actionsRaw = (r.actions ?? r.action_items ?? []) as unknown[];
  const blindRaw = r.blind ?? r.blind_review;
  const basisRaw = str(r.basis);
  const date = str(r.date).slice(0, 10) || defaults.date || new Date().toISOString().slice(0, 10);
  return {
    id: "",
    song,
    reviewer: defaults.reviewer || str(r.reviewer) || "Reviewer",
    blind: defaults.blind ?? (typeof blindRaw === "boolean" ? blindRaw : false),
    basis: defaults.basis ?? (["listened", "measurements", "lyrics", "unknown"].includes(basisRaw) ? (basisRaw as Review["basis"]) : "unknown"),
    date,
    scores: normaliseScores(r.scores ?? r, warnings),
    ...(str(r.summary) || str(r.status) ? { summary: str(r.summary) || str(r.status) } : {}),
    observations,
    actions: Array.isArray(actionsRaw) ? actionsRaw.map(str).filter(Boolean) : [],
    ...(defaults.notes ? { notes: defaults.notes } : {}),
    ...(warnings.length ? { warnings } : {}),
  };
}

// A JSON paste: one review, a list, or { reviews: [...] }.
export function parseReviews(text: string, defaults: Parameters<typeof normaliseReview>[1] = {}): Review[] {
  let data: unknown;
  try {
    data = JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    // Pasted with words around it: take the outermost {...}.
    const a = text.indexOf("{");
    const b = text.lastIndexOf("}");
    if (a < 0 || b <= a) throw new Error("No JSON found in what was pasted");
    data = JSON.parse(text.slice(a, b + 1));
  }
  const d = data as Record<string, unknown>;
  const list = Array.isArray(data) ? data : Array.isArray(d.reviews) ? (d.reviews as unknown[]) : [data];
  const top = Array.isArray(data) ? {} : d;
  return list.map((r) => normaliseReview({ reviewer: top.reviewer, blind: top.blind, basis: top.basis, ...(r as object) }, defaults));
}

// "2:42-2:57", "0:00–0:38", "3:45", "1:02:03" -> seconds [start, end].
export function parseRange(at: string): [number, number] | null {
  const t = (s: string) => {
    const p = s.trim().split(":").map(Number);
    if (!p.length || p.some((x) => !Number.isFinite(x))) return null;
    return p.reduce((acc, x) => acc * 60 + x, 0);
  };
  const parts = at.split(/\s*[-–—]\s*|\s+to\s+/);
  const a = t(parts[0] ?? "");
  if (a === null) return null;
  const b = parts[1] ? t(parts[1]) : null;
  return [a, b === null ? a + 3 : Math.max(a, b)];
}

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// ---- moments in the loudness curve (1 value per second, LUFS) -------------------------------------------

export type Moment = { kind: "peak" | "withdrawal" | "final-surge"; start: number; end: number; from?: number; to?: number; says: string };

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);

export function moments(curve: number[], integrated: number): Moment[] {
  const n = curve.length;
  if (n < 10) return [];
  const m3 = curve.map((_, i) => mean(curve.slice(i, Math.min(n, i + 3)).map((v) => Math.max(v, -70))));
  const out: Moment[] = [];
  // Sustained peak: the longest stretch whose 3-s loudness stays within 1.5 LU of the loudest 3 s.
  const top = Math.max(...m3);
  let best: [number, number] = [0, 0];
  let s = -1;
  for (let i = 0; i <= n; i++) {
    const hot = i < n && m3[i] >= Math.max(top - 2.5, integrated + 1);
    if (hot && s < 0) s = i;
    if (!hot && s >= 0) {
      if (i - s > best[1] - best[0]) best = [s, i];
      s = -1;
    }
  }
  if (best[1] - best[0] >= 6) out.push({ kind: "peak", start: best[0], end: best[1] + 2, says: `Sustained peak, about ${Math.round(mean(m3.slice(best[0], best[1])))} LUFS` });
  // Biggest withdrawal: the deepest fall within 15 s from a loud moment.
  let drop = { i: 0, j: 0, d: 0 };
  for (let i = n - 4; i >= 0; i--) { // from the end: on a tie the loud moment nearest the fall wins
    if (m3[i] < integrated - 1) continue;
    for (let j = i + 3; j <= Math.min(n - 3, i + 15); j++) if (m3[i] - m3[j] > drop.d) drop = { i, j, d: m3[i] - m3[j] };
  }
  if (drop.d >= 8) out.push({ kind: "withdrawal", start: drop.i, end: drop.j + 3, from: Math.round(m3[drop.i]), to: Math.round(m3[drop.j]), says: `Strongest withdrawal: ${Math.round(m3[drop.i])} to ${Math.round(m3[drop.j])} LUFS in ${drop.j - drop.i} s` });
  // Final surge: a loud moment in the last 30 s after quieter music.
  const tail = Math.max(0, n - 30);
  let k = tail;
  for (let i = tail; i < n - 2; i++) if (m3[i] > m3[k]) k = i;
  if (m3[k] >= integrated + 1 && mean(m3.slice(Math.max(0, k - 15), Math.max(1, k - 3))) < m3[k] - 5) out.push({ kind: "final-surge", start: Math.max(0, k - 2), end: Math.min(n, k + 6), says: `Final surge, about ${Math.round(m3[k])} LUFS` });
  return out;
}

// ---- the four indicators -----------------------------------------------------------------------------

export type Level = "High" | "Medium" | "Low" | "Unknown";
export type Indicator = { level: Level; percent: number | null; from: string };
export type Audience = { title: string; key?: string | null; streams: number | null; listeners: number | null; saves: number | null; playlistAdds?: number | null; released?: string | null };
export type ClaudeScore = { technicalMastering: number; aiArtefacts: number };

const level = (p: number | null): Level => (p === null ? "Unknown" : p >= 80 ? "High" : p >= 60 ? "Medium" : "Low");

// The reviewer's average per part over the reviews that count (all reviews with that part scored).
export function averageScores(reviews: Review[]): Scores {
  const out: Scores = {};
  for (const p of SCORE_PARTS) {
    const v = reviews.map((r) => r.scores[p.id]).filter((x): x is number => typeof x === "number");
    if (v.length) out[p.id] = Math.round(mean(v) * 10) / 10;
  }
  return out;
}

export function artisticQuality(scores: Scores, paul: number | null, reviewers: string): Indicator {
  let got = 0;
  let of = 0;
  for (const p of SCORE_PARTS.filter((x) => x.group === "artistic")) {
    const v = scores[p.id];
    if (typeof v === "number") (got += v), (of += p.max);
  }
  if (typeof paul === "number") (got += paul), (of += 10);
  if (!of) return { level: "Unknown", percent: null, from: "no review yet" };
  const pct = Math.round((got / of) * 100);
  return { level: level(pct), percent: pct, from: [reviewers && `${reviewers}`, typeof paul === "number" ? "Paul" : ""].filter(Boolean).join(" + ") + ` (${Math.round(got * 10) / 10} of ${of} points)` };
}

export function productionQuality(scores: Scores, claude: ClaudeScore | null): Indicator {
  let got = 0;
  let of = 0;
  const from: string[] = [];
  if (claude) (got += claude.technicalMastering + claude.aiArtefacts), (of += 15), from.push("Claude's measurements");
  for (const p of SCORE_PARTS.filter((x) => x.group === "production")) {
    const v = scores[p.id];
    if (typeof v === "number") (got += v), (of += p.max);
  }
  if (of > 15 || (!claude && of)) from.push("review by ear");
  if (!of) return { level: "Unknown", percent: null, from: "not measured yet" };
  const pct = Math.round((got / of) * 100);
  return { level: level(pct), percent: pct, from: `${from.join(" + ")} (${Math.round(got * 10) / 10} of ${of} points)` };
}

// Percentile rank (0..1) of v among values.
const rank = (values: number[], v: number) => (values.length ? values.filter((x) => x < v).length / values.length : 0.5);
const third = (r: number): Level => (r >= 2 / 3 ? "High" : r >= 1 / 3 ? "Medium" : "Low");
export const MIN_LISTENERS = 100; // below this the ratios say little

export function audienceIndicators(all: Audience[], one: Audience | null): { response: Indicator; exposure: Indicator } {
  const none = { level: "Unknown" as Level, percent: null, from: "no Spotify for Artists numbers yet" };
  if (!one || (one.listeners === null && one.streams === null)) return { response: none, exposure: none };
  if (one.listeners === null) {
    // An export with streams only (no listeners or saves): exposure from streams, response needs listeners.
    const er = rank(all.map((a) => a.streams ?? 0), one.streams ?? 0);
    return {
      response: { level: "Unknown", percent: null, from: "this export has streams only: listeners and saves are needed to judge the response" },
      exposure: { level: third(er), percent: Math.round(er * 100), from: `${(one.streams ?? 0).toLocaleString("en")} streams (more than ${Math.round(er * 100)} % of your songs)` },
    };
  }
  const reach = all.map((a) => a.listeners ?? 0);
  const er = rank(reach, one.listeners);
  const exposure: Indicator = { level: third(er), percent: Math.round(er * 100), from: `${one.listeners.toLocaleString("en")} listeners (more than ${Math.round(er * 100)} % of your songs)` };
  if (one.listeners < MIN_LISTENERS) return { response: { level: "Unknown", percent: null, from: `only ${one.listeners} listeners: too few to judge` }, exposure };
  const ok = all.filter((a) => (a.listeners ?? 0) >= MIN_LISTENERS);
  const spl = (a: Audience) => (a.streams ?? 0) / (a.listeners || 1);
  const save = (a: Audience) => (a.saves ?? 0) / (a.listeners || 1);
  const r = (rank(ok.map(spl), spl(one)) + rank(ok.map(save), save(one))) / 2;
  return {
    response: { level: third(r), percent: Math.round(r * 100), from: `${spl(one).toFixed(1)} streams per listener, ${Math.round(save(one) * 100)} % of listeners saved it` },
    exposure,
  };
}

// Jen's table (12 Dec 2026): what to do with a song, from the four indicators.
export function recommendation(artistic: Level, production: Level, response: Level, exposure: Level): string | null {
  const quality = artistic === "Unknown" ? production : artistic;
  if (quality === "High" && response === "High" && exposure === "High") return "Reference song";
  if (quality === "High" && response === "High" && exposure === "Low") return "Promote aggressively";
  if (quality === "High" && response === "Low" && exposure === "High") return "Investigate audience fit";
  if (quality === "High" && (response === "Unknown" || response === "Medium") && exposure === "Low") return "Rediscover: hidden gem";
  if (production === "Low" && response === "High") return "Consider remastering";
  if (quality === "Low" && response === "Low" && exposure === "High") return "Learn and move on";
  return null;
}

// ---- Spotify for Artists CSV (Music > Songs, "Download" next to the table) --------------------------------

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') (cur += '"'), i++;
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === "," || c === ";" || c === "\t") out.push(cur), (cur = "");
    else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

const count = (s: string | undefined) => {
  if (s === undefined || s.trim() === "" || s.trim() === "-") return null;
  const n = Number(s.replace(/[\s,]/g, ""));
  return Number.isFinite(n) ? n : null;
};

// Tolerant: finds the columns by their names (song/title/track, listeners, streams, saves, playlist adds, release date).
export function parseAudienceCsv(text: string): Audience[] {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) throw new Error("The file has no rows");
  const head = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const col = (re: RegExp) => head.findIndex((h) => re.test(h));
  const ti = col(/^(song|title|track|name)/);
  const li = col(/listener/);
  const si = col(/^streams?$|stream/);
  const sv = col(/save/);
  const pa = col(/playlist/);
  const rd = col(/release/);
  if (ti < 0 || (li < 0 && si < 0)) throw new Error(`This does not look like the Songs table of Spotify for Artists (columns: ${head.join(", ")})`);
  const rows: Audience[] = lines.slice(1).map((l) => {
    const c = splitCsvLine(l);
    return {
      title: c[ti] ?? "",
      listeners: li >= 0 ? count(c[li]) : null,
      streams: si >= 0 ? count(c[si]) : null,
      saves: sv >= 0 ? count(c[sv]) : null,
      ...(pa >= 0 ? { playlistAdds: count(c[pa]) } : {}),
      ...(rd >= 0 ? { released: c[rd] || null } : {}),
    };
  }).filter((a) => a.title);
  // Some exports carry a listeners or saves column that is 0 on every row: that means "not given", not "nobody".
  for (const k of ["listeners", "saves"] as const) if (rows.every((a) => !a[k])) for (const a of rows) a[k] = null;
  return rows;
}

// Song titles match across folders, Spotify and reviews when their words match ("If love is all" = "If Love Is All").
export const titleKey = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/['\u2019`]/g, "").replace(/&/g, " and ").replace(/\(.*?\)|\[.*?\]|-\s*(life lyrics|remaster(ed)?|single|radio edit).*$/g, "").replace(/[^a-z0-9]+/g, " ").trim();

// Which master folder each Spotify title belongs to: same words first, then the same letters without spaces
// ("TaVieEstPoeme"), then one title that starts with the other ("She doesnt speak to me anymore"), when only one fits
// and no other title already took that folder. Returns the folder's key, or null.
export function matchTitles(titles: string[], folders: { key: string; folder: string }[]): (string | null)[] {
  const tight = (s: string) => titleKey(s).replace(/ /g, "");
  const exact = new Map(folders.map((f) => [titleKey(f.folder), f.key]));
  const close = new Map(folders.map((f) => [tight(f.folder), f.key]));
  const out = titles.map((t) => exact.get(titleKey(t)) ?? close.get(tight(t)) ?? null);
  const taken = new Set(out.filter(Boolean));
  return out.map((k, i) => {
    if (k) return k;
    const t = tight(titles[i]);
    if (t.length < 6) return null;
    const fits = folders.filter((f) => { const ft = tight(f.folder); return ft.length >= 6 && (t.startsWith(ft) || ft.startsWith(t)); });
    return fits.length === 1 && !taken.has(fits[0].key) ? fits[0].key : null;
  });
}
