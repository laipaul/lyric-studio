import { cookies } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";

import { knownArtists, listSongs, removedSongs } from "@lyric/video/library";
import { migrationStatus } from "@lyric/video/migrate";
import { onWebsite, recentlySent, siteSongSlugs } from "@lyric/video/website-node";

import { LibraryView } from "@/components/library-view";
import { MigrationBanner } from "@/components/migration-banner";
import { OPEN_TAB_COOKIE } from "@/lib/opening-tab";
import { readSongsView, SONGS_VIEW_COOKIE } from "@/lib/songs-view";
import { stageLeft } from "@/lib/stages";
import { withWorkspace, withWorkspaceAsync } from "@/lib/workspace";

// The start page: the Library of songs (from studio.db and the folders "pnpm make" writes).
export default function LibraryPage() {
  return (
    <Suspense fallback={<div className="text-muted-foreground p-8 text-sm">Loading your library…</div>}>
      <Library />
    </Suspense>
  );
}

async function Library() {
  await connection(); // always fresh: read the workspace on every visit
  const { songs, artists, old, removed } = withWorkspace((ws) => ({ songs: listSongs(ws), artists: knownArtists(ws), old: migrationStatus(ws), removed: removedSongs(ws) }));
  // The Website chip (12 Dec 2026, Paul): which songs have their page on the website (the site's sitemap, cached).
  const website = await withWorkspaceAsync(async (ws) => onWebsite(ws, songs, await siteSongSlugs(ws))).catch(() => ({}) as Record<string, string | null>);
  const sent = withWorkspace((ws) => recentlySent(ws, Object.keys(website)));
  // The Stage column (where each song was left) and how the page was last shown, from this browser's cookies.
  const jar = await cookies();
  const stages = Object.fromEntries(songs.map((s) => [s.id, stageLeft(jar.get(OPEN_TAB_COOKIE(s.id))?.value)]));
  const view = readSongsView(jar.get(SONGS_VIEW_COOKIE)?.value);
  return <LibraryView songs={songs} stages={stages} view={view} artists={artists} removed={removed} website={website} sent={sent} banner={<MigrationBanner songs={old.songs} collections={old.collections} tidy={old.tidy} />} />;
}
