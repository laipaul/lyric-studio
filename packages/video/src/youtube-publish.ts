// YouTube publishing helpers (13 Dec 2026, Paul: "can we automate the publishing of my YT lyric video?").
// Pure: chapters for the description, and which video on the channel is this song's lyric video.
//
// Chapters: YouTube makes chapters from timestamps in the description only when the list starts at 0:00, has at
// least 3 entries and each lasts at least 10 s. One chapter per song section (Verse 1, Chorus, Bridge...), starting
// on its first sung line; "Intro" covers the music before the first line. A section shorter than 10 s joins the
// one before it. Fewer than 3 chapters left: none at all (an empty string), so nothing invalid is published.
import type { NamedSection } from "./sections";

export const CHAPTER_MIN_MS = 10_000;

export type ChapterLine = { number: number; stamp_ms: number };

export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

export function youtubeChapters(sections: readonly NamedSection[], lines: readonly ChapterLine[], durationMs: number): { atMs: number; name: string }[] {
  const startOf = (line: number) => lines.find((l) => l.number >= line)?.stamp_ms;
  const raw: { atMs: number; name: string }[] = [];
  for (const s of sections) {
    const at = startOf(s.line);
    if (at === undefined || at >= durationMs) continue;
    if (raw.length && at <= raw[raw.length - 1].atMs) continue;
    raw.push({ atMs: at, name: s.name });
  }
  if (!raw.length) return [];
  // The first chapter must be at 0:00: an Intro when the singing starts late enough, else the first section from 0:00.
  if (raw[0].atMs >= CHAPTER_MIN_MS) raw.unshift({ atMs: 0, name: "Intro" });
  else raw[0] = { ...raw[0], atMs: 0 };
  // Whole seconds (what the description shows), then drop chapters shorter than 10 s (they join the one before).
  const out: { atMs: number; name: string }[] = [];
  for (const c of raw) {
    const at = Math.floor(c.atMs / 1000) * 1000;
    const prev = out[out.length - 1];
    if (prev && at - prev.atMs < CHAPTER_MIN_MS) continue;
    out.push({ atMs: at, name: c.name });
  }
  // The last chapter needs 10 s too.
  while (out.length > 1 && durationMs - out[out.length - 1].atMs < CHAPTER_MIN_MS) out.pop();
  return out.length >= 3 ? out : [];
}

export function chaptersText(chapters: readonly { atMs: number; name: string }[]): string {
  return chapters.map((c) => `${clock(c.atMs)} ${c.name}`).join("\n");
}

// Puts the chapters into a YouTube description: in place of {{chapters}} when the template has it, otherwise as a
// "Chapters" block just before the hashtag line at the end (or at the very end). Without chapters a {{chapters}} line goes.
export function withChapters(description: string, chapters: string): string {
  if (description.includes("{{chapters}}")) {
    return chapters ? description.replace("{{chapters}}", chapters) : description.replace(/^[ \t]*\{\{chapters\}\}[ \t]*\n?/m, "").replace(/\n{3,}/g, "\n\n");
  }
  if (!chapters || description.includes(chapters)) return description;
  const block = `Chapters\n${chapters}`;
  const lines = description.replace(/\s+$/, "").split("\n");
  const last = lines.length - 1;
  if (last > 0 && /^#\S/.test(lines[last].trim())) {
    const head = lines.slice(0, last).join("\n").replace(/\s+$/, "");
    return `${head}\n\n${block}\n\n${lines[last]}`;
  }
  return `${lines.join("\n")}\n\n${block}`;
}

// --- Finding the song's video on the channel ------------------------------------------------------------------

export type ChannelVideo = { id: string; title: string; publishedAt: string; privacy?: string; thumbnail?: string };

const key = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

// The channel's videos that are this song's lyric video, best first: the title begins with the song's title
// (then a non-letter, so "Wedding Day" does not match "Wedding Days"), "lyric" in the title ranks higher, then newest.
export function matchSongVideos(songTitle: string, videos: readonly ChannelVideo[]): ChannelVideo[] {
  const song = key(songTitle);
  if (!song) return [];
  const score = (v: ChannelVideo) => {
    const t = key(v.title);
    if (t !== song && !t.startsWith(`${song} `)) return -1;
    return /\blyric/.test(t) ? 2 : 1;
  };
  return videos
    .map((v) => ({ v, s: score(v) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || b.v.publishedAt.localeCompare(a.v.publishedAt))
    .map((x) => x.v);
}

export const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;

// The video id in a YouTube link (watch?v=, youtu.be/, /shorts/, /embed/, /live/), or null.
export function youtubeId(url: string): string | null {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^(www|m|music)\./, "");
    if (host === "youtu.be") return u.pathname.slice(1).split("/")[0] || null;
    if (host !== "youtube.com") return null;
    const v = u.searchParams.get("v");
    if (v) return v;
    const m = /^\/(shorts|embed|live)\/([\w-]+)/.exec(u.pathname);
    return m ? m[2] : null;
  } catch {
    return null;
  }
}
