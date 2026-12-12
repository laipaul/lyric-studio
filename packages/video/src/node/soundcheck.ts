// Sound Check (12 Dec 2026): files and outside calls. The audit itself is services/audio/app/soundcheck.py
// ("pnpm soundcheck"), which only READS the masters in D:\LifeLyrics\Master. Everything lives in
// workspace\soundcheck\:
//   catalog.json                         the song folders, which file is each master and why, measured or not
//   songs\<key>\facts.json               measurements (facts), estimates, possible-artefact hints, Claude's points
//   songs\<key>\history.json             production history read from disk (takes, Studio One, style prompts)
//   songs\<key>\waveform.png, spectrogram.png
//   songs\<key>\reviews.json             reviews (Gemini listening, Jen's notes, any pasted JSON), Paul's score,
//                                        what Paul heard for each hint, Paul's production-history answers
//   audience.json                        the last Spotify for Artists Songs table imported
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";

import { REPO_ROOT, openWorkspace, project as projectTable, type Workspace, envKey } from "@lyric/db";

import {
  SCORE_PARTS, artisticQuality, audienceIndicators, averageScores, clock, moments, parseAudienceCsv, parseRange, parseReviews,
  productionQuality, recommendation, matchTitles, titleKey, type Audience, type ClaudeScore, type Indicator, type Moment, type Review, type Scores,
} from "../soundcheck";
import { GEMINI_API } from "./characters/gemini";
import { songReleased } from "./project-settings";
import { projectLyricsTxt } from "./runs";
import { storedLineWords } from "./lyrics-view";

export const MASTERS_ROOT = process.env.SOUNDCHECK_ROOT?.trim() || "D:\\LifeLyrics\\Master";
export const scDir = (ws: Workspace) => path.join(ws.dir, "soundcheck");
const songDir = (ws: Workspace, key: string) => path.join(scDir(ws), "songs", key.replace(/[^a-z0-9-]/g, ""));

function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as T;
  } catch {
    return fallback;
  }
}
function writeJson(file: string, data: unknown) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(data, null, 1));
}

// ---- what the audit wrote --------------------------------------------------------------------------

export type CatalogRow = { key: string; folder: string; file: string | null; why: string; status: string; error?: string };
export type Hint = { id: string; weight: number; value: number; says: string; listen: string };
export type Facts = {
  version: number; measuredAt: string; source: string; sourceModified: string; seconds: number;
  facts: {
    file: { name: string; bytes: number; subtype: string; bitDepth: number | null; sampleRate: number; channels: number; durationS: number };
    loudness: { integratedLufs: number; rangeLu: number; maxShortTermLufs: number | null; maxMomentaryLufs: number };
    peaks: { samplePeakDbfs: number; truePeakDbtp: number; rmsDbfs: number; crestFactorDb: number; plrDb: number };
    clipping: { events: number; at: number[] };
    dcOffset: number[];
    edges: { leadingSilenceS: number; trailingSilenceS: number; lastSecondLufs: number; endsAbruptly: boolean };
    spectrum: { bandsDb: Record<string, number>; tiltDbPerOctave: number; centroidHz: number; topEndHz: number; brickWall: boolean };
    stereo: { channels: number; correlation: number; sideToMidDb: number | null; negativeSeconds: number; negativeAt?: number[]; wobble: number; bassSideToMidDb: number | null };
    dropouts: number[];
    curve: number[];
  };
  estimates: { bpm?: number; bpmAlternatives?: { half: number; double: number }; key?: string; confidence?: number; runnerUp?: string; ending?: string; error?: string };
  hints: Hint[];
  claude: ClaudeScore & { technicalOf: number; aiArtefactsOf: number; points: Record<string, number>; rules: Record<string, string>; aiArtefactsProvisional: boolean };
};
export type History = {
  folder: string;
  master: { file: string; modified: string; named44: boolean } | null;
  takes: { file: string; platform: string | null; modified: string; versionTag: string | null; remaster: boolean; remix: boolean; isMaster: boolean }[];
  platforms: string[];
  platformOfMaster: string[] | null;
  studioOne: { file: string; folder: string; studioOne?: string; saved?: string; tempo?: number | null; media?: string[]; effects?: string[]; error?: string }[];
  styles: { text: string; from: string }[];
  vocalsInPrompt: string[];
  firstFileDate: string | null;
};
// Paul's answers for what the disk cannot tell (12 Dec 2026: ask only for what can't be found).
export const HISTORY_QUESTIONS = [
  { id: "platform", label: "Made with", options: ["Suno", "Riffusion", "Udio", "Other"] },
  { id: "model", label: "Suno / platform model version", placeholder: "e.g. v4.5, v5" },
  { id: "generated", label: "Generated on", placeholder: "YYYY-MM-DD" },
  { id: "version", label: "This master is", options: ["Original", "Remaster", "Remix / cover"] },
  { id: "mastering", label: "Mastered by", options: ["Suno's own", "Studio One (me)", "External service", "Not mastered"] },
  { id: "studioOne", label: "Studio One processing", placeholder: "e.g. edits only, EQ + limiter" },
  { id: "vocal", label: "Vocal", options: ["Female", "Male", "Duet", "Instrumental"] },
  { id: "persona", label: "Vocal persona", placeholder: "e.g. Edith" },
  { id: "style", label: "Style prompt", placeholder: "as typed in Suno" },
] as const;
export type SongReviews = {
  reviews: Review[];
  paul?: { score: number | null; note?: string; date?: string };
  heard?: Record<string, "heard" | "not-heard">; // per hint id: Paul's listen (Claude's AI points use only what is not ruled out)
  history?: Record<string, string>;
  gemini?: { state: "running" | "failed"; started: string; error?: string };
  jen?: { state: "running" | "failed"; started: string; error?: string };
};

export function readCatalog(ws: Workspace): { rows: CatalogRow[]; updatedAt: string | null; root: string } {
  const c = readJson<{ songs?: CatalogRow[]; updatedAt?: string; root?: string }>(path.join(scDir(ws), "catalog.json"), {});
  return { rows: c.songs ?? [], updatedAt: c.updatedAt ?? null, root: c.root ?? MASTERS_ROOT };
}
export const readFacts = (ws: Workspace, key: string) => readJson<Facts | null>(path.join(songDir(ws, key), "facts.json"), null);
export const readHistory = (ws: Workspace, key: string) => readJson<History | null>(path.join(songDir(ws, key), "history.json"), null);
export const readSongReviews = (ws: Workspace, key: string) => readJson<SongReviews>(path.join(songDir(ws, key), "reviews.json"), { reviews: [] });
const writeSongReviews = (ws: Workspace, key: string, r: SongReviews) => writeJson(path.join(songDir(ws, key), "reviews.json"), r);
export const readAudience = (ws: Workspace) => readJson<{ importedAt?: string; file?: string; rows: Audience[] }>(path.join(scDir(ws), "audience.json"), { rows: [] });

// Claude's AI-artefact points after Paul's listening: a hint he did not hear no longer costs points.
export function claudeScore(f: Facts, heard: SongReviews["heard"] = {}): ClaudeScore {
  const lost = f.hints.filter((h) => heard[h.id] !== "not-heard").reduce((a, h) => a + h.weight, 0);
  return { technicalMastering: f.claude.technicalMastering, aiArtefacts: Math.max(0, Math.round((5 - lost) * 10) / 10) };
}

// Reviews that count in the scores: those made by listening (Gemini's, Paul's). Jen's notes as artistic director
// and measurement-only reviews are shown, never counted (Paul, 12 Dec 2026).
export const countsInScores = (r: Review) => r.basis === "listened";

// ---- Lyric Studio songs (for lyric lines and release dates) ----------------------------------------------

function studioSongs(ws: Workspace): Map<string, { id: string; title: string }> {
  const m = new Map<string, { id: string; title: string }>();
  for (const p of ws.db.select({ id: projectTable.id, title: projectTable.title, folder: projectTable.folder }).from(projectTable).all()) {
    if (p.folder && !existsSync(path.join(ws.dir, ...p.folder.split("/")))) continue; // a removed song
    m.set(titleKey(p.title), { id: p.id, title: p.title });
  }
  return m;
}

export type LyricLine = { text: string; start: number; end: number };
async function lyricLines(ws: Workspace, projectId: string): Promise<LyricLine[]> {
  const lines = (await storedLineWords(ws, projectId)) ?? [];
  const timed = lines.filter((l) => l.text.trim() && l.startMs >= 0);
  return timed.map((l, i) => {
    const lastWord = l.words.length ? l.words[l.words.length - 1].startMs + 600 : l.startMs + 2500;
    const next = timed[i + 1]?.startMs ?? Infinity;
    return { text: l.text.replace(/^[*!#\d\s]+(?=[A-Za-z'"])/, "").trim(), start: l.startMs / 1000, end: Math.min(next, l.sungEndMs ?? lastWord) / 1000 };
  });
}

// What is sung between a and b (seconds), or what the music is doing there.
export function sungBetween(lines: LyricLine[], a: number, b: number): string {
  const hit = lines.filter((l) => l.end > a && l.start < b);
  if (hit.length) return hit.map((l) => `"${l.text}" (${clock(l.start)})`).join(" / ");
  const before = [...lines].reverse().find((l) => l.end <= a);
  const after = lines.find((l) => l.start >= b);
  if (!lines.length) return "";
  if (!before) return `no singing yet (first line at ${after ? clock(after.start) : "?"})`;
  if (!after) return `no singing: after the last line "${before.text}" (ends ${clock(before.end)})`;
  return `no singing: between "${before.text}" and "${after.text}"`;
}

// ---- the list --------------------------------------------------------------------------------------

export type SoundCheckRow = {
  key: string; folder: string; status: string; why: string;
  lufs: number | null; truePeak: number | null; lra: number | null; bpm: number | null; key_: string | null;
  technical: number | null; ai: number | null; hints: number;
  released: string | null; platform: string | null; inStudio: boolean;
  reviews: number; paul: number | null;
  artistic: Indicator; production: Indicator; response: Indicator; exposure: Indicator; action: string | null;
};

export function soundCheckList(ws: Workspace): { rows: SoundCheckRow[]; updatedAt: string | null; root: string; audienceImportedAt: string | null; running: boolean } {
  const cat = readCatalog(ws);
  const studio = studioSongs(ws);
  const aud = readAudience(ws);
  const rows = cat.rows.map((r) => buildRow(ws, r, studio, aud));
  return { rows, updatedAt: cat.updatedAt, root: cat.root, audienceImportedAt: aud.importedAt ?? null, running: auditRunning() };
}

function buildRow(ws: Workspace, r: CatalogRow, studio: Map<string, { id: string; title: string }>, aud: ReturnType<typeof readAudience>): SoundCheckRow {
  {
    const f = r.status === "measured" ? readFacts(ws, r.key) : null;
    const h = readHistory(ws, r.key);
    const sr = readSongReviews(ws, r.key);
    const counted = sr.reviews.filter(countsInScores);
    const scores = averageScores(counted);
    const st = studio.get(titleKey(r.folder));
    const c = f ? claudeScore(f, sr.heard) : null;
    const a = audienceFor(aud.rows, r) ;
    const artistic = artisticQuality(scores, sr.paul?.score ?? null, [...new Set(counted.map((x) => x.reviewer))].join(", "));
    const production = productionQuality(scores, c);
    const { response, exposure } = audienceIndicators(aud.rows, a);
    return {
      key: r.key, folder: r.folder, status: r.status, why: r.why,
      lufs: f?.facts.loudness.integratedLufs ?? null, truePeak: f?.facts.peaks.truePeakDbtp ?? null, lra: f?.facts.loudness.rangeLu ?? null,
      bpm: f?.estimates.bpm ?? null, key_: f?.estimates.key ?? null,
      technical: c?.technicalMastering ?? null, ai: c?.aiArtefacts ?? null, hints: f?.hints.filter((x) => sr.heard?.[x.id] !== "not-heard").length ?? 0,
      released: (st ? songReleased(ws, st.id) : null) ?? a?.released ?? null,
      platform: sr.history?.platform || h?.platformOfMaster?.join(", ") || h?.platforms.join(", ") || null,
      inStudio: !!st, reviews: sr.reviews.length, paul: sr.paul?.score ?? null,
      artistic, production, response, exposure, action: recommendation(artistic.level, production.level, response.level, exposure.level),
    };
  }
}

// ---- one song --------------------------------------------------------------------------------------

export type SoundCheckSong = SoundCheckRow & {
  facts: Facts | null; history: History | null; data: SongReviews; file: string | null;
  scores: Scores; studioId: string | null;
  moments: (Moment & { sung: string })[];
  hintsSung: Record<string, string>;
  reviewChecks: Record<string, { at: string; sung: string; loudness: number | null }[]>;
  audience: Audience | null;
  hasPictures: { waveform: boolean; spectrogram: boolean };
  geminiReady: boolean;
};

export async function soundCheckSong(ws: Workspace, key: string): Promise<SoundCheckSong> {
  const cat = readCatalog(ws).rows.find((r) => r.key === key);
  if (!cat) throw new Error(`No song "${key}" in Sound Check`);
  const studio = studioSongs(ws);
  const row = buildRow(ws, cat, studio, readAudience(ws));
  const facts = readFacts(ws, key);
  const data = readSongReviews(ws, key);
  const st = studio.get(titleKey(row.folder)) ?? null;
  const lines = st ? await lyricLines(ws, st.id) : [];
  const curve = facts?.facts.curve ?? [];
  const avg = (a: number, b: number) => {
    const s = curve.slice(Math.floor(a), Math.max(Math.floor(a) + 1, Math.ceil(b)));
    return s.length ? Math.round((s.reduce((x, y) => x + y, 0) / s.length) * 10) / 10 : null;
  };
  const ms = facts ? moments(curve, facts.facts.loudness.integratedLufs).map((m) => ({ ...m, sung: sungBetween(lines, m.start, m.end) })) : [];
  const hintsSung: Record<string, string> = {};
  for (const h of facts?.hints ?? []) {
    const at = h.listen.split(",").map((s) => parseRange(s.trim())).filter((x): x is [number, number] => !!x);
    if (at.length) hintsSung[h.id] = at.slice(0, 3).map(([a]) => `${clock(a)} ${sungBetween(lines, a, a + 2)}`).join("; ");
  }
  const reviewChecks: SoundCheckSong["reviewChecks"] = {};
  for (const r of data.reviews) {
    reviewChecks[r.id] = r.observations.map((o) => {
      const rg = parseRange(o.at);
      return { at: o.at, sung: rg && lines.length ? sungBetween(lines, rg[0], rg[1]) : "", loudness: rg ? avg(rg[0], rg[1]) : null };
    });
  }
  const aud = readAudience(ws);
  const dir = songDir(ws, key);
  return {
    ...row, facts, history: readHistory(ws, key), data, file: readCatalog(ws).rows.find((r) => r.key === key)?.file ?? null,
    scores: averageScores(data.reviews.filter(countsInScores)), studioId: st?.id ?? null,
    moments: ms, hintsSung, reviewChecks,
    audience: audienceFor(aud.rows, row),
    hasPictures: { waveform: existsSync(path.join(dir, "waveform.png")), spectrogram: existsSync(path.join(dir, "spectrogram.png")) },
    geminiReady: !!geminiKey(),
  };
}

export function soundCheckPicture(ws: Workspace, key: string, name: string): string | null {
  if (!["waveform.png", "spectrogram.png"].includes(name)) return null;
  const f = path.join(songDir(ws, key), name);
  return existsSync(f) ? f : null;
}

// ---- changes from the page -------------------------------------------------------------------------

const today = () => new Date().toISOString().slice(0, 10);
function addReviews(ws: Workspace, list: Review[]): { added: { song: string; key: string }[]; unknown: string[] } {
  const cat = readCatalog(ws).rows;
  const byTitle = new Map(cat.map((r) => [titleKey(r.folder), r.key]));
  const added: { song: string; key: string }[] = [];
  const unknown: string[] = [];
  for (const r of list) {
    const key = byTitle.get(titleKey(r.song));
    if (!key) {
      unknown.push(r.song);
      continue;
    }
    const data = readSongReviews(ws, key);
    const n = data.reviews.filter((x) => x.id.startsWith(`r-${r.date}-`)).length + 1;
    data.reviews.push({ ...r, id: `r-${r.date}-${n}` });
    writeSongReviews(ws, key, data);
    added.push({ song: r.song, key });
  }
  return { added, unknown };
}

// A pasted review (any JSON shape). `as`: who it is from, which decides whether it counts in the scores.
export function importReviews(ws: Workspace, text: string, as: { reviewer?: string; blind?: boolean; basis?: Review["basis"]; notes?: string; song?: string } = {}) {
  const list = parseReviews(text, { reviewer: as.reviewer, blind: as.blind, basis: as.basis, notes: as.notes });
  return addReviews(ws, as.song ? list.map((r) => ({ ...r, song: as.song! })) : list);
}

// Plain notes (Jen as artistic director, 12 Dec 2026): kept as a review that never counts in the scores.
export function addNotes(ws: Workspace, key: string, reviewer: string, text: string) {
  const row = readCatalog(ws).rows.find((r) => r.key === key);
  if (!row) throw new Error(`No song "${key}"`);
  const t = text.trim();
  if (!t) throw new Error("Nothing was pasted");
  if (/^\s*[[{]/.test(t)) {
    try {
      return importReviews(ws, t, { reviewer, blind: false, basis: "lyrics", song: row.folder });
    } catch {
      /* not JSON after all: keep as notes */
    }
  }
  return addReviews(ws, [{ id: "", song: row.folder, reviewer, blind: false, basis: "lyrics", date: today(), scores: {}, summary: t, observations: [], actions: [] }]);
}

export function removeReview(ws: Workspace, key: string, id: string) {
  const data = readSongReviews(ws, key);
  const r = data.reviews.find((x) => x.id === id);
  if (!r) return;
  // Never deleted: kept under "removed" in the same file.
  const removed = readJson<Review[]>(path.join(songDir(ws, key), "reviews-removed.json"), []);
  writeJson(path.join(songDir(ws, key), "reviews-removed.json"), [...removed, { ...r, removedAt: new Date().toISOString() }]);
  writeSongReviews(ws, key, { ...data, reviews: data.reviews.filter((x) => x.id !== id) });
}

export function setPaul(ws: Workspace, key: string, score: number | null, note?: string) {
  if (score !== null && !(score >= 0 && score <= 10)) throw new Error("Your score is from 0 to 10");
  const data = readSongReviews(ws, key);
  writeSongReviews(ws, key, { ...data, paul: { score, ...(note?.trim() ? { note: note.trim() } : {}), date: today() } });
}

export function setHeard(ws: Workspace, key: string, hint: string, heard: "heard" | "not-heard" | null) {
  const data = readSongReviews(ws, key);
  const h = { ...(data.heard ?? {}) };
  if (heard) h[hint] = heard;
  else delete h[hint];
  writeSongReviews(ws, key, { ...data, heard: h });
}

export function setHistory(ws: Workspace, key: string, answers: Record<string, string>) {
  const data = readSongReviews(ws, key);
  const allowed = new Set<string>(HISTORY_QUESTIONS.map((q) => q.id));
  const h = { ...(data.history ?? {}) };
  for (const [k, v] of Object.entries(answers)) if (allowed.has(k)) (v.trim() ? (h[k] = v.trim().slice(0, 400)) : delete h[k]);
  writeSongReviews(ws, key, { ...data, history: h });
}

export function importAudience(ws: Workspace, csv: string, file?: string) {
  const rows = parseAudienceCsv(csv);
  const keys = matchTitles(rows.map((r) => r.title), readCatalog(ws).rows);
  rows.forEach((r, i) => (r.key = keys[i]));
  writeJson(path.join(scDir(ws), "audience.json"), { importedAt: new Date().toISOString(), file: file ?? null, rows });
  return { rows: rows.length, matched: rows.filter((r) => r.key).length, unmatched: rows.filter((r) => !r.key).map((r) => r.title).slice(0, 30) };
}

// A song's Spotify row: the one the import linked to its folder (older imports: the same title).
function audienceFor(rows: Audience[], r: { key: string; folder: string }): Audience | null {
  return rows.find((a) => a.key === r.key) ?? rows.find((a) => a.key === undefined && titleKey(a.title) === titleKey(r.folder)) ?? null;
}

// ---- for Jen (ChatGPT, artistic director): everything about one song in one text to paste ----------------

export async function jenPack(ws: Workspace, key: string): Promise<string> {
  const s = await soundCheckSong(ws, key);
  const lyricsFile = s.studioId ? projectLyricsTxt(ws, s.studioId) : null;
  const lyrics = lyricsFile && existsSync(lyricsFile) ? readFileSync(lyricsFile, "utf8").trim() : "(no lyrics file in Lyric Studio)";
  const f = s.facts?.facts;
  const out: string[] = [];
  out.push(`Jen, here is "${s.folder}" by Life Lyrics for your opinion as artistic director.`);
  out.push(`Please answer with your notes in plain words, and if you want to score, end with a JSON block like {"song": "${s.folder}", "reviewer": "Jen (artistic director)", "scores": {"melody": 0-10, "emotion": 0-10, "vocal": 0-10, "lyrics": 0-10, "identity": 0-10, "listenerAppeal": 0-10, "arrangement": 0-5, "mix": 0-5}, "observations": [{"at": "2:42-2:57", "note": "..."}], "actions": ["..."]}. Lyric Studio keeps your notes next to the listening review; your scores are shown but do not count, because you cannot hear the song.`);
  out.push(`\nLYRICS\n${lyrics}`);
  if (f) {
    out.push(`\nMEASURED (Claude, from the master WAV)\n- ${clock(f.file.durationS)} long, ${f.file.sampleRate / 1000} kHz / ${f.file.bitDepth ?? "?"}-bit, ${f.file.channels === 2 ? "stereo" : "mono"}\n- Loudness ${f.loudness.integratedLufs} LUFS, true peak ${f.peaks.truePeakDbtp} dBTP, loudness range ${f.loudness.rangeLu} LU, stereo correlation ${f.stereo.correlation}\n- Estimated: ${s.facts?.estimates.bpm ?? "?"} BPM, ${s.facts?.estimates.key ?? "?"} (low confidence), ending: ${s.facts?.estimates.ending ?? "?"}`);
    if (s.moments.length) out.push(`\nENERGY AND WHAT IS SUNG THERE\n${s.moments.map((m) => `- ${clock(m.start)}-${clock(m.end)}: ${m.says}. Sung: ${m.sung || "?"}`).join("\n")}`);
    const hs = s.facts!.hints.filter((h) => s.data.heard?.[h.id] !== "not-heard");
    if (hs.length) out.push(`\nPOSSIBLE AI ARTEFACTS (measured, not confirmed by ear)\n${hs.map((h) => `- ${h.says} Listen: ${h.listen}`).join("\n")}`);
  }
  for (const r of s.data.reviews.filter(countsInScores)) {
    out.push(`\nLISTENING REVIEW: ${r.reviewer}${r.blind ? " (blind)" : " (not blind)"}, ${r.date}\n${r.summary ?? ""}\n${SCORE_PARTS.filter((p) => typeof r.scores[p.id] === "number").map((p) => `- ${p.label}: ${r.scores[p.id]} / ${p.max}`).join("\n")}\n${r.observations.map((o) => `- ${o.at}: ${o.note}`).join("\n")}`);
  }
  const hist = s.history;
  const h = s.data.history ?? {};
  out.push(`\nPRODUCTION HISTORY\n- Made with: ${h.platform || hist?.platformOfMaster?.join(", ") || hist?.platforms.join(", ") || "unknown"}${h.model ? ` ${h.model}` : ""}\n- Style prompt: ${h.style || hist?.styles.map((x) => x.text).join(" | ") || "unknown"}\n- Released: ${s.released ?? "unknown"}`);
  if (s.audience) out.push(`\nSPOTIFY (for context only)\n- ${s.audience.listeners ?? "?"} listeners, ${s.audience.streams ?? "?"} streams, ${s.audience.saves ?? "?"} saves`);
  return out.join("\n");
}

// ---- Gemini listens (blind: the WAV alone, the same questions every time) ---------------------------------

export function geminiKey(): string | null {
  const own = process.env.GEMINI_API_KEY?.trim();
  if (own) return own;
  // The website folder's .env has Paul's key (with billing); read, never copied.
  for (const f of [path.join(REPO_ROOT, "life-lyrics-website", ".env"), path.join(REPO_ROOT, ".env")]) {
    try {
      const m = /^\s*GEMINI_API_KEY\s*=\s*"?([^"\r\n]+)"?/m.exec(readFileSync(f, "utf8"));
      if (m?.[1].trim()) return m[1].trim();
    } catch {
      /* not there */
    }
  }
  return null;
}

export const GEMINI_LISTEN_PROMPT = `You are an experienced music producer and A&R listener. Listen to the whole attached song, a finished master. You know nothing else about it: judge only what you hear.

Score it on this scale (decimals allowed):
- melody: melody and memorability, 0-10
- emotion: emotional authenticity, 0-10
- vocal: vocal interpretation, 0-10
- lyrics: lyrics and storytelling, 0-10 (from what you can make out)
- identity: a recognisable artistic identity, 0-10
- listenerAppeal: listener appeal, 0-10
- arrangement: arrangement and instrumentation, 0-5
- mix: perceived mix quality, 0-5
- aiArtefacts: freedom from AI artefacts (metallic shimmer, warbling or robotic vibrato, voice timbre changing between sections, smeared consonants, garbled words, phasey or swirling stereo), 0-5 where 5 = none heard

Be strict and specific; most good independent releases score 6-8. Every observation must give a timestamp (m:ss or m:ss-m:ss) and, when someone is singing there, quote the words you hear. Do not guess words you cannot hear clearly: say "unclear".

Answer ONLY with JSON:
{"summary": "two sentences", "scores": {"melody": 0, "emotion": 0, "vocal": 0, "lyrics": 0, "identity": 0, "listenerAppeal": 0, "arrangement": 0, "mix": 0, "aiArtefacts": 0}, "vocal": "female|male|duet|none", "genre": "...", "observations": [{"at": "m:ss-m:ss", "section": "verse|chorus|bridge|intro|outro|...", "note": "..."}], "artefacts": [{"at": "m:ss", "note": "what you hear"}], "actions": ["..."]}`;

async function pickModel(key: string, fetchImpl: typeof fetch): Promise<string> {
  const fixed = process.env.GEMINI_LISTEN_MODEL?.trim();
  if (fixed) return fixed;
  try {
    const r = await fetchImpl(`${GEMINI_API}/models?pageSize=200`, { headers: { "x-goog-api-key": key } });
    const d = (await r.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
    const names = (d.models ?? []).filter((m) => m.supportedGenerationMethods?.includes("generateContent")).map((m) => m.name.replace(/^models\//, ""));
    // The newest "pro" model (stable before preview); its version from the name, e.g. gemini-3.5-pro.
    const pro = names.filter((n) => /^gemini-\d+(\.\d+)?-pro(-preview)?(-[\d-]+)?$/.test(n));
    const ver = (n: string) => Number(/gemini-(\d+(?:\.\d+)?)/.exec(n)?.[1] ?? 0) - (n.includes("preview") ? 0.01 : 0);
    pro.sort((a, b) => ver(b) - ver(a) || a.length - b.length);
    if (pro[0]) return pro[0];
  } catch {
    /* fall back */
  }
  return "gemini-2.5-pro";
}

async function uploadToGemini(key: string, file: string, fetchImpl: typeof fetch): Promise<{ uri: string; mimeType: string }> {
  const bytes = readFileSync(file); // read only
  const mimeType = file.toLowerCase().endsWith(".mp3") ? "audio/mp3" : "audio/wav";
  const start = await fetchImpl(`https://generativelanguage.googleapis.com/upload/v1beta/files`, {
    method: "POST",
    headers: { "x-goog-api-key": key, "X-Goog-Upload-Protocol": "resumable", "X-Goog-Upload-Command": "start", "X-Goog-Upload-Header-Content-Length": String(bytes.length), "X-Goog-Upload-Header-Content-Type": mimeType, "Content-Type": "application/json" },
    body: JSON.stringify({ file: { display_name: "song" } }),
  });
  const url = start.headers.get("x-goog-upload-url");
  if (!start.ok || !url) throw new Error(`Gemini did not accept the upload (${start.status}): ${(await start.text()).slice(0, 200)}`);
  const up = await fetchImpl(url, { method: "POST", headers: { "Content-Length": String(bytes.length), "X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload, finalize" }, body: bytes });
  const d = (await up.json()) as { file?: { uri?: string; name?: string; state?: string }; error?: { message?: string } };
  if (!d.file?.uri) throw new Error(`Gemini upload failed: ${d.error?.message ?? up.status}`);
  // Wait until the file is ready (audio is processed in a few seconds).
  for (let i = 0; i < 30 && d.file.state && d.file.state !== "ACTIVE"; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const s = (await (await fetchImpl(`${GEMINI_API}/${d.file.name}`, { headers: { "x-goog-api-key": key } })).json()) as { state?: string };
    d.file.state = s.state;
    if (s.state === "FAILED") throw new Error("Gemini could not process the audio file");
  }
  return { uri: d.file.uri, mimeType };
}

export async function geminiListen(ws: Workspace, key: string, fetchImpl: typeof fetch = (...a) => globalThis.fetch(...a)): Promise<Review> {
  const apiKey = geminiKey();
  if (!apiKey) throw new Error("No Gemini key found (GEMINI_API_KEY in D:\\videomaker\\.env or life-lyrics-website\\.env)");
  const row = readCatalog(ws).rows.find((r) => r.key === key);
  if (!row?.file || !existsSync(row.file)) throw new Error("The master file was not found");
  const model = await pickModel(apiKey, fetchImpl);
  const file = await uploadToGemini(apiKey, row.file, fetchImpl);
  const r = await fetchImpl(`${GEMINI_API}/models/${model}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ file_data: { mime_type: file.mimeType, file_uri: file.uri } }, { text: GEMINI_LISTEN_PROMPT }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
    }),
  });
  const d = (await r.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[]; error?: { message?: string }; usageMetadata?: { totalTokenCount?: number } };
  if (d.error?.message) throw new Error(`Gemini: ${d.error.message}`);
  const text = (d.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
  if (!text.trim()) throw new Error("Gemini gave no answer");
  const parsed = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, "")) as Record<string, unknown>;
  const artefacts = Array.isArray(parsed.artefacts) ? (parsed.artefacts as { at?: string; note?: string }[]) : [];
  const [review] = parseReviews(JSON.stringify({ ...parsed, song: row.folder, observations: [...((parsed.observations as unknown[]) ?? []), ...artefacts.map((a) => ({ at: a.at, section: "AI artefact?", note: a.note }))] }), {
    reviewer: `Gemini (${model})`,
    blind: true,
    basis: "listened",
    notes: `Blind: the WAV only, no lyrics, numbers or streaming data. Vocal heard: ${String(parsed.vocal ?? "?")}; genre: ${String(parsed.genre ?? "?")}.`,
  });
  addReviews(ws, [review]);
  return review;
}

// The workspace must stay open for the background call (the API route opens its own and never closes it early).
export const startGeminiListen = (ws: Workspace, key: string) => inBackground(ws, key, "gemini", (own) => geminiListen(own, key));

// ---- Jen (ChatGPT) as artistic director, on Paul's OPENAI_API_KEY (12 Dec 2026) ----------------------------
// Jen reads the pack (lyrics, measurements, the listening reviews, history) and answers with notes and, at the end,
// a JSON block. Kept as a review with basis "lyrics": shown, never counted in the scores (she cannot hear the song).

export const openaiKey = () => envKey("OPENAI_API_KEY"); // .env read fresh: a new key works without a restart

export async function pickOpenAiModel(key: string, fetchImpl: typeof fetch): Promise<string> {
  const fixed = process.env.OPENAI_JEN_MODEL?.trim();
  if (fixed) return fixed;
  try {
    const d = (await (await fetchImpl("https://api.openai.com/v1/models", { headers: { Authorization: `Bearer ${key}` } })).json()) as { data?: { id: string }[] };
    // The newest plain flagship ("gpt-5.2", not -mini / -nano / -audio / -realtime / dated snapshots).
    const ids = (d.data ?? []).map((m) => m.id).filter((id) => /^gpt-\d+(\.\d+)?$/.test(id));
    ids.sort((a, b) => Number(b.slice(4)) - Number(a.slice(4)));
    if (ids[0]) return ids[0];
  } catch {
    /* fall back */
  }
  return "gpt-5";
}

// Splits Jen's answer into her notes and the JSON block at the end (if any).
export function splitNotes(answer: string): { notes: string; json: string | null } {
  const fence = /```(?:json)?\s*(\{[\s\S]*\})\s*```\s*$/.exec(answer);
  if (fence) return { notes: answer.slice(0, fence.index).trim(), json: fence[1] };
  const i = answer.lastIndexOf("\n{");
  if (i >= 0 && answer.trim().endsWith("}")) return { notes: answer.slice(0, i).trim(), json: answer.slice(i + 1).trim() };
  return { notes: answer.trim(), json: null };
}

export function addJenAnswer(ws: Workspace, key: string, answer: string, reviewer = "Jen (artistic director)") {
  const row = readCatalog(ws).rows.find((r) => r.key === key);
  if (!row) throw new Error(`No song "${key}"`);
  const { notes, json } = splitNotes(answer);
  let review: Review = { id: "", song: row.folder, reviewer, blind: false, basis: "lyrics", date: today(), scores: {}, summary: notes, observations: [], actions: [] };
  if (json) {
    try {
      const [r] = parseReviews(json, { reviewer, blind: false, basis: "lyrics" });
      review = { ...r, song: row.folder, summary: [notes, r.summary].filter(Boolean).join("\n\n") };
    } catch {
      review.summary = answer.trim();
    }
  }
  return addReviews(ws, [review]);
}

export async function askJen(ws: Workspace, key: string, fetchImpl: typeof fetch = (...a) => globalThis.fetch(...a)): Promise<void> {
  const apiKey = openaiKey();
  if (!apiKey) throw new Error("No OPENAI_API_KEY in D:\\videomaker\\.env (add the line OPENAI_API_KEY=<your key>, then restart Lyric Studio)");
  const model = await pickOpenAiModel(apiKey, fetchImpl);
  const r = await fetchImpl("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: "You are Jen, the artistic director of the music artist Life Lyrics (Paul). You are warm, honest and precise. You cannot hear the song: say so when a judgement needs ears, and lean on the listening review and the measurements. Write in plain words, no jargon without explaining it." },
        { role: "user", content: await jenPack(ws, key) },
      ],
    }),
  });
  const d = (await r.json()) as { choices?: { message?: { content?: string } }[]; error?: { message?: string } };
  if (d.error?.message) throw new Error(`OpenAI: ${d.error.message}`);
  const text = d.choices?.[0]?.message?.content ?? "";
  if (!text.trim()) throw new Error("Jen gave no answer");
  addJenAnswer(ws, key, text, `Jen (${model}, artistic director)`);
}

// Runs an AI review in the background; its state shows on the song ("running", or "failed" with the reason).
// The call gets its own workspace (the page's is closed as soon as the request answers).
function inBackground(ws: Workspace, key: string, who: "gemini" | "jen", run: (own: Workspace) => Promise<unknown>) {
  const work = async () => {
    const own = openWorkspace(ws.dir);
    try {
      return await run(own);
    } finally {
      own.close();
    }
  };
  const data = readSongReviews(ws, key);
  const cur = data[who];
  if (cur?.state === "running" && Date.now() - Date.parse(cur.started) < 10 * 60_000) throw new Error(`${who === "gemini" ? "Gemini is" : "Jen is"} already on this song`);
  writeSongReviews(ws, key, { ...data, [who]: { state: "running", started: new Date().toISOString() } });
  void work()
    .then(() => {
      const d = readSongReviews(ws, key);
      delete d[who];
      writeSongReviews(ws, key, d);
    })
    .catch((error: Error) => {
      const d = readSongReviews(ws, key);
      writeSongReviews(ws, key, { ...d, [who]: { state: "failed", started: d[who]?.started ?? new Date().toISOString(), error: error.message } });
    });
}
export const startAskJen = (ws: Workspace, key: string) => inBackground(ws, key, "jen", (own) => askJen(own, key));

// ---- the audit (pnpm soundcheck) from the page: measures the songs not measured yet --------------------------

const lockFile = (ws: Workspace) => path.join(scDir(ws), "audit.running");
let auditWs: string | null = null;
export function auditRunning(): boolean {
  if (!auditWs) return false;
  const f = path.join(auditWs, "soundcheck", "audit.running");
  return existsSync(f) && Date.now() - statSync(f).mtimeMs < 6 * 3600_000;
}

export function startAudit(ws: Workspace, only?: string, redo = false): void {
  auditWs = ws.dir;
  if (auditRunning()) throw new Error("The audit is already running");
  mkdirSync(scDir(ws), { recursive: true });
  writeFileSync(lockFile(ws), new Date().toISOString());
  const args = [path.join(REPO_ROOT, "services/audio/scripts/soundcheck.mjs"), ...(only ? ["--only", only] : []), ...(redo ? ["--redo"] : [])];
  const child = spawn(process.execPath, args, { cwd: REPO_ROOT, stdio: "ignore", windowsHide: true, env: { ...process.env, SOUNDCHECK_OUT: scDir(ws) } });
  const done = () => {
    try {
      if (existsSync(lockFile(ws))) unlinkSync(lockFile(ws));
    } catch {
      /* ignore */
    }
  };
  child.on("exit", done);
  child.on("error", done);
}

export const songKeys = (ws: Workspace) => (existsSync(path.join(scDir(ws), "songs")) ? readdirSync(path.join(scDir(ws), "songs")) : []);
