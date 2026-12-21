// Stories & reflections (21 Dec 2026, Paul: "under Stories I want to add special reels that are not songs but a bit
// reflections on life, philosophy", "put them under Stories", "sort them by latest one first").
// A piece is one thing on the website's Stories page: a series in episodes (The Mountain Blessing), a reflection (one Reel
// and its words: The Meaning of Ikigai, Tea with the Monk...), a letter (Letter to Myself) or a short story.
// Lyric Studio is the master; the website keeps a copy in content/stories/<slug>.json (the same fields, minus the local
// ones below). The pure rules live here; files and the website in ./node/story-pieces.ts.

export const PIECE_KINDS = ["series", "reflection", "letter", "short"] as const;
export type PieceKind = (typeof PIECE_KINDS)[number];
export const KIND_LABEL: Record<PieceKind, string> = { series: "Love story (series)", reflection: "Reflection", letter: "Letter", short: "Short story" };
export const SHELF_LABEL: Record<PieceKind, string> = { series: "Love stories", reflection: "Reflections", letter: "Letters", short: "Short stories" };

// The website's "For yourself" pages a piece can lead to (website content/say-it.json self[]).
export const PIECE_FEELINGS: { slug: string; label: string }[] = [
  { slug: "feeling-lonely", label: "Feeling lonely" },
  { slug: "not-okay-today", label: "Not okay today" },
  { slug: "nostalgic", label: "Nostalgic" },
  { slug: "hopeful", label: "Hopeful" },
];

// Words in English with Paul's own Japanese (and Indonesian when he wrote it): shown as written, never translated.
export type PieceText = { en?: string; ja?: string; id?: string };
export type Piece = {
  slug: string;
  title: string;
  titleJa?: string;
  kind: PieceKind;
  family?: string; // e.g. 命の詩 (Inochi no Uta)
  posted?: string; // YYYY-MM-DD, when it first came out: the website shows the newest first
  published: boolean; // shown on the website
  caption?: PieceText; // the Reel's caption
  words?: PieceText; // the Reel's words (the script), when there are more than the caption
  reel?: { url?: string; cover?: string; caption?: string };
  feeling?: string; // one of PIECE_FEELINGS
  song?: { title: string; slug?: string; status?: "coming" | "released" };
  [k: string]: unknown; // a series keeps its own fields (intro, about, cover, soundtrack, episodes...) as they are
};
// Kept only in Lyric Studio, never sent: the cover file on Paul's PC, and what was last sent.
export const LOCAL_FIELDS = ["coverFile", "sentHash"] as const;
export type LocalPiece = Piece & { coverFile?: string; sentHash?: string };

export const pieceSlug = (title: string) =>
  title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const KEY_ORDER = ["title", "titleJa", "slug", "kind", "family", "posted", "published"];
// The website's copy: local fields left out, empty texts dropped, the main fields first.
export function toSite(p: LocalPiece): Piece {
  const out: Record<string, unknown> = {};
  const keys = [...KEY_ORDER.filter((k) => k in p), ...Object.keys(p).filter((k) => !KEY_ORDER.includes(k))];
  for (const k of keys) {
    if ((LOCAL_FIELDS as readonly string[]).includes(k)) continue;
    const v = clean(p[k]);
    if (v !== undefined) out[k] = v;
  }
  return out as Piece;
}
function clean(v: unknown): unknown {
  if (typeof v === "string") return v.trim() ? v.replace(/\r/g, "") : undefined;
  if (Array.isArray(v)) return v;
  if (v && typeof v === "object") {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) {
      const c = clean(x);
      if (c !== undefined) o[k] = c;
    }
    return Object.keys(o).length ? o : undefined;
  }
  return v ?? undefined;
}
const stable = (v: unknown): unknown => (Array.isArray(v) ? v.map(stable) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, stable(x)])) : v);
// Same text = same hash, whatever the key order: tells what changed since the last send.
// (FNV-1a, two passes: no node:crypto, so the page can use these rules too.)
export const pieceHash = (p: LocalPiece) => {
  const text = JSON.stringify(stable(toSite(p)));
  let a = 0x811c9dc5, b = 0x01000193 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x5bd1e995) >>> 0;
  }
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
};

// not-sent: changed here (or a new cover) since the last send · on-site: on the website and shown · hidden: on the
// website's files but not shown (not ticked "On the website").
export type PieceState = "not-sent" | "on-site" | "hidden";
export const needsSend = (p: LocalPiece) => !p.sentHash || p.sentHash !== pieceHash(p) || !!p.coverFile;
export const pieceState = (p: LocalPiece): PieceState => (needsSend(p) ? "not-sent" : p.published ? "on-site" : "hidden");

// Newest first (Paul), then by title.
export const byNewest = <T extends { posted?: string; title: string }>(a: T, b: T) => String(b.posted ?? "").localeCompare(String(a.posted ?? "")) || a.title.localeCompare(b.title);

// What is wrong, in plain words (nothing = fine to send).
export function pieceProblems(p: LocalPiece): string[] {
  const out: string[] = [];
  if (!p.title?.trim()) out.push("It needs a title.");
  if (!PIECE_KINDS.includes(p.kind)) out.push("Choose what it is: a series, a reflection, a letter or a short story.");
  if (p.posted && !/^\d{4}-\d{2}-\d{2}$/.test(p.posted)) out.push("The date is written as year-month-day, e.g. 2025-11-24.");
  if (p.reel?.url && !/^https:\/\/(www\.)?instagram\.com\/reels?\/[\w-]+\/?/.test(p.reel.url)) out.push("The Reel link should be an Instagram Reel link (https://www.instagram.com/reel/...).");
  if (p.kind !== "series" && p.published && !p.reel?.cover && !p.coverFile) out.push("It needs a cover picture before it can show on the website.");
  if (p.feeling && !PIECE_FEELINGS.some((f) => f.slug === p.feeling)) out.push("Unknown feeling.");
  return out;
}

// Edits from the page: only the fields given; texts trimmed at the ends of the whole block only (line breaks are Paul's).
export function applyEdit(p: LocalPiece, edit: Record<string, unknown>): LocalPiece {
  const next: LocalPiece = { ...p };
  const str = (v: unknown) => (typeof v === "string" ? v.replace(/\r/g, "") : undefined);
  if ("title" in edit && str(edit.title)?.trim()) next.title = str(edit.title)!.trim(); // a title is never emptied
  for (const k of ["titleJa", "family", "posted", "feeling", "coverFile"] as const) if (k in edit) next[k] = str(edit[k])?.trim() || undefined;
  if ("kind" in edit && PIECE_KINDS.includes(edit.kind as PieceKind)) next.kind = edit.kind as PieceKind;
  if ("published" in edit) next.published = !!edit.published;
  for (const k of ["caption", "words"] as const) {
    if (!(k in edit) || !edit[k] || typeof edit[k] !== "object") continue;
    const t = edit[k] as Record<string, unknown>;
    next[k] = { ...(p[k] ?? {}), ...Object.fromEntries((["en", "ja", "id"] as const).filter((l) => l in t).map((l) => [l, str(t[l])?.replace(/^\n+|\s+$/g, "") || undefined])) };
  }
  if ("reelUrl" in edit) next.reel = { ...(p.reel ?? {}), url: str(edit.reelUrl)?.trim() || undefined };
  if ("songTitle" in edit || "songStatus" in edit) {
    const title = "songTitle" in edit ? str(edit.songTitle)?.trim() : p.song?.title;
    const status = edit.songStatus === "released" ? "released" : edit.songStatus === "coming" ? "coming" : p.song?.status;
    next.song = title ? { ...(p.song ?? {}), title, ...(status ? { status } : {}) } : undefined;
  }
  return next;
}

// Where a cover picked on Paul's PC goes on the website: a new name each time (the site's CDN keeps /media files 7 days).
export function coverSitePath(slug: string, fileName: string, bytesHash: string): string {
  const ext = (fileName.match(/\.(jpe?g|png|webp)$/i)?.[1] ?? "jpg").toLowerCase().replace("jpeg", "jpg");
  return `/media/stories/reflections/${slug}-${bytesHash.slice(0, 8)}.${ext}`;
}
