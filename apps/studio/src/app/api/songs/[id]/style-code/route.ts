// A song's Style code (Prepare → Creation): the Midjourney --sref or mood board code kept for its pictures.
// GET: { code }. PUT { code }: saves it (empty: none). The app never calls Midjourney.
import { setStyleCode, styleCodeOf } from "@lyric/video/style-code";

import { withWorkspace } from "@/lib/workspace";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { id } = await params;
  try {
    return Response.json({ code: withWorkspace((ws) => styleCodeOf(ws, id)) });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 400 });
  }
}

export async function PUT(request: Request, { params }: Params) {
  const { id } = await params;
  const body = ((await request.json().catch(() => null)) ?? {}) as { code?: unknown };
  try {
    return Response.json({ code: withWorkspace((ws) => setStyleCode(ws, id, body.code ?? "")) });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 400 });
  }
}
