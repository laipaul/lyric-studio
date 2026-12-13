// Post → YouTube: the videos on Paul's channel that are this song's lyric video (youtube-publish.ts matchSongVideos),
// best first, and the YouTube link the song already has. Saving one goes through the links route (PATCH add).
import { project } from "@lyric/db";
import { eq } from "drizzle-orm";
import { connection } from "next/server";

import { songLinks } from "@lyric/video/song-links-node";
import { recentUploads } from "@lyric/video/youtube-channel";
import { matchSongVideos, watchUrl, youtubeId } from "@lyric/video/youtube-publish";

import { withWorkspace } from "@/lib/workspace";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  await connection();
  const { id } = await params;
  try {
    const { dir, title, linked } = withWorkspace((ws) => {
      const p = ws.db.select().from(project).where(eq(project.id, id)).get();
      if (!p) throw new Error("Song not found");
      const link = songLinks(ws, id).links.find((l) => l.service === "youtube" && youtubeId(l.url));
      return { dir: ws.dir, title: p.title, linked: link?.url ?? null };
    });
    const uploads = await recentUploads(dir);
    const matches = matchSongVideos(title, uploads).map((v) => ({ ...v, url: watchUrl(v.id) }));
    return Response.json({ linked, matches, latest: matches.length ? [] : uploads.slice(0, 5).map((v) => ({ ...v, url: watchUrl(v.id) })) });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 400 });
  }
}
