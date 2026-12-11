// The songs that have a love card on the website (content/songs, read like Import), for "Preview on card".
import { cardSongs } from "@lyric/video/bouquet-card";

import { withWorkspace } from "@/lib/workspace";

export async function GET() {
  try {
    const wsDir = withWorkspace((ws) => ws.dir);
    return Response.json({ songs: await cardSongs(wsDir) });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 400 });
  }
}
