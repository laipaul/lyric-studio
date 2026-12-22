// Sync Reels (22 Dec 2026; packages/video/src/node/reel-sync.ts): POST { preview? } makes the website's Reels match
// Lyric Studio's Reel links (Song Details → Links), with a picture from each Reel video; preview first, then one commit.
import { syncSiteReels } from "@lyric/video/reel-sync-node";

import { withWorkspaceAsync } from "@/lib/workspace";

export async function POST(request: Request) {
  try {
    const body = ((await request.json().catch(() => null)) ?? {}) as { preview?: boolean };
    return Response.json(await withWorkspaceAsync((ws) => syncSiteReels(ws, { preview: body.preview !== false })));
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 400 });
  }
}
