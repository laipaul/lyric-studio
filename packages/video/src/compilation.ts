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
  // A playlist (19 Dec 2026, Paul: "make playlists by theme or moments so visitors on my website can click save"):
  // his own Spotify playlist with the songs he picked here; the site's page offers "Save on Spotify".
  kind?: "playlist";
  moments?: string[]; // its themes or life moments (Wedding, Missing you...), several allowed
  audience?: "someone" | "me" | "both"; // For someone (to send) / For myself (to listen) / both
  intro?: string; // a few words on its page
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
// A playlist's link: Share → Copy link to playlist on Spotify (open.spotify.com/playlist/<id>, ?si=… dropped).
export function cleanPlaylistLink(raw: unknown): string {
  const v = String(raw ?? "").trim();
  if (!v) return "";
  const m = v.match(/^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?playlist\/([A-Za-z0-9]{22})(?:[/?#].*)?$/i);
  if (!m) throw new Error("Paste the playlist's link from Spotify: Share → Copy link to playlist (it starts with https://open.spotify.com/playlist/).");
  return `https://open.spotify.com/playlist/${m[1]}`;
}
// "Wedding, Anniversary" (or a list) → ["Wedding", "Anniversary"]: trimmed, no doubles, at most 4 of 40 characters.
export function cleanMoments(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw.map(String) : String(raw ?? "").split(/[,;\n]/);
  const out: string[] = [];
  for (const m of list.map((x) => x.trim().replace(/\s+/g, " ").slice(0, 40)).filter(Boolean)) if (!out.some((o) => o.toLowerCase() === m.toLowerCase())) out.push(m);
  return out.slice(0, 4);
}
export const PLAYLIST_MOMENTS = ["Love", "Wedding", "Proposal", "First dance", "Anniversary", "Missing you", "Long distance", "Hard days", "Comfort", "Heartbreak", "Healing", "In loving memory", "Lonely nights", "Hope", "Memories", "Secret love", "Thank you", "Family", "Christmas"];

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
  if (c.kind === "playlist") {
    next.kind = "playlist";
    if (c.moments?.length) next.moments = c.moments;
    delete next.moment; // the first version (19 Dec 2026) sent one moment
    if (c.audience) next.audience = c.audience;
    if (c.intro) next.intro = c.intro;
  }
  next.tracks = c.tracks.map((t) => ({ title: t.title, song: t.song }));
  return next;
}
export const collectionText = (j: Record<string, unknown>) => `${JSON.stringify(j, null, 2)}\n`;
