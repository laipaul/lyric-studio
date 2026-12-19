// Releases. GET: every release with its grid summary, the removed ones and the songs to choose from.
// POST { name, songs, kind? }: a new release ("playlist": the Playlists page). POST { restore }: a removed release comes back.
// POST { suggested: true }: the suggested moment playlists not made yet, as drafts. ?kind=playlist lists the playlists only; without it, the compilations only (19 Dec 2026).
import { connection } from "next/server";

import { addSuggestedPlaylists, createRelease, listReleases, missingSuggestions, releaseCandidates, releaseView, removedReleases, restoreRelease } from "@lyric/video/releases";

import { withWorkspace } from "@/lib/workspace";

const fail = (error: unknown) => Response.json({ error: (error as Error).message }, { status: 400 });

export async function GET(request: Request) {
  await connection();
  const playlists = new URL(request.url).searchParams.get("kind") === "playlist";
  try {
    return Response.json(
      withWorkspace((ws) => ({
        releases: listReleases(ws).filter((r) => (r.kind === "playlist") === playlists).map((r) => {
          const v = releaseView(ws, r.name);
          return { name: v.name, songs: v.rows.length, ready: v.ready, total: v.total, cover: v.cover, titles: v.rows.map((x) => x.title), moments: v.moments ?? [], audience: v.audience ?? null, launch: !!v.launch, sent: !!v.website?.at };
        }),
        suggestions: playlists ? missingSuggestions(ws) : [], // the suggested moment playlists not made yet (19 Dec 2026)
        removed: removedReleases(ws).filter((r) => r.playlist === playlists),
        candidates: releaseCandidates(ws),
      })),
    );
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const { name, songs, restore, kind, suggested } = (await request.json()) as { name?: string; songs?: string[]; restore?: string; kind?: string; suggested?: boolean };
    if (suggested) return Response.json(withWorkspace((ws) => addSuggestedPlaylists(ws)));
    if (restore) return Response.json({ name: withWorkspace((ws) => restoreRelease(ws, String(restore))) });
    return Response.json(withWorkspace((ws) => createRelease(ws, String(name ?? ""), Array.isArray(songs) ? songs.map(String) : [], new Date(), kind === "playlist" ? "playlist" : undefined)));
  } catch (error) {
    return fail(error);
  }
}
