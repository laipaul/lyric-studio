// Compilations (15 Dec 2026, Paul: "we already have Releases in place, check if that fits and rename as Compilations").
// A compilation (a best-of such as Best Love Songs 2025) lists songs that already belong to their own EPs: the website
// gets content/collections/<slug>.json, the same format as best-love-songs-2026.json; each track links to the song's
// own page (tracks without a page are listed by title only). The songs and their EPs are never changed.
// Pure rules here; the files and the GitHub commit are in node/releases.ts.
import { slugify } from "./website";

export type CompilationTrack = { title: string; song: string }; // song: the site's song slug, "" when it has no page yet
export type CompilationInput = {
  title: string;
  slug: string;
  cover: string | null; // the site path (/media/covers/<slug>.jpg) or null to keep the site's
  spotify: string;
  apple: string;
  released: string; // YYYY-MM-DD or ""
  tracks: CompilationTrack[];
};

export const compilationSlug = (name: string, saved?: string) => (saved && /^[a-z0-9-]+$/.test(saved) ? saved : slugify(name));
export const compilationCoverPath = (slug: string) => `public/media/covers/${slug}.jpg`;
export const compilationFile = (slug: string) => `content/collections/${slug}.json`;

// A link is kept only when it is a web address of that service (anything else is dropped, never sent).
export function cleanLink(kind: "spotify" | "apple", raw: unknown): string {
  const v = String(raw ?? "").trim();
  if (!v) return "";
  const ok = kind === "spotify" ? /^https:\/\/open\.spotify\.com\//i : /^https:\/\/(music|itunes)\.apple\.com\//i;
  if (!ok.test(v)) throw new Error(kind === "spotify" ? "The Spotify link starts with https://open.spotify.com/ (Share → Copy link to album)." : "The Apple Music link starts with https://music.apple.com/ (Share → Copy Link).");
  return v.split("?")[0];
}
export function cleanDate(raw: unknown): string {
  const v = String(raw ?? "").trim();
  if (!v) return "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) throw new Error("The release date reads like 2025-12-19.");
  return v;
}

// The website's file: what the compilation says here, on top of what the site already has (its intro, subtitle,
// moving cover layers, published switch and anything else written in the website's admin stay as they are).
export function collectionJson(existing: Record<string, unknown> | null, c: CompilationInput): Record<string, unknown> {
  const base = existing ?? { title: c.title, slug: c.slug, published: true, subtitle: "", intro: "" };
  const next: Record<string, unknown> = { ...base, title: c.title, slug: c.slug };
  if (c.cover) next.cover = c.cover;
  if (c.spotify) next.spotifyPlaylist = c.spotify;
  if (c.apple) next.apple = c.apple;
  if (c.released) next.releaseDate = c.released;
  next.tracks = c.tracks.map((t) => ({ title: t.title, song: t.song }));
  return next;
}
export const collectionText = (j: Record<string, unknown>) => `${JSON.stringify(j, null, 2)}\n`;
