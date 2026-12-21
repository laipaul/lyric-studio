// Stories & reflections (21 Dec 2026; packages/video/src/node/story-pieces.ts). GET: every piece, newest first.
// POST (JSON) { action, ... } answers with the same page:
//   save { slug (empty = a new piece), title?, titleJa?, kind?, family?, posted?, published?, caption?, words?, reelUrl?,
//          feeling?, songTitle?, songStatus? } · import (the website's pieces not here yet) · send { preview? } (one commit)
import { importPieces, piecesPage, savePiece, sendPieces } from "@lyric/video/story-pieces-node";

import { withWorkspace, withWorkspaceAsync } from "@/lib/workspace";

const fail = (error: unknown) => Response.json({ error: (error as Error).message }, { status: 400 });
const page = () => withWorkspace((ws) => piecesPage(ws));

export async function GET() {
  try {
    return Response.json(page());
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown> & { action?: string };
    switch (body.action) {
      case "save": {
        const saved = withWorkspace((ws) => savePiece(ws, typeof body.slug === "string" && body.slug ? body.slug : null, body));
        return Response.json({ ...page(), saved: saved.slug });
      }
      case "import": {
        const result = await withWorkspaceAsync((ws) => importPieces(ws));
        return Response.json({ ...page(), result });
      }
      case "send": {
        const send = await withWorkspaceAsync((ws) => sendPieces(ws, { preview: !!body.preview }));
        return Response.json({ ...page(), send });
      }
      default:
        return fail(new Error(`Unknown action: ${String(body.action)}`));
    }
  } catch (error) {
    return fail(error);
  }
}
