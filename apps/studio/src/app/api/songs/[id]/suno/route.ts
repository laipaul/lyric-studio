// The song's Suno prompt (Prepare → Song Details → Suno prompt, 20 Dec 2026): GET { prompt, hasFolder }; PUT
// { prompt } saves song.json "suno" (an empty prompt removes it). packages/video/src/node/suno-prompts.ts.
import { connection } from "next/server";

import { setSongSuno, songSuno } from "@lyric/video/suno-prompts-node";

import { withWorkspace } from "@/lib/workspace";

type Params = { params: Promise<{ id: string }> };
const fail = (error: unknown) => Response.json({ error: (error as Error).message }, { status: 400 });

export async function GET(_request: Request, { params }: Params) {
  await connection();
  const { id } = await params;
  try {
    return Response.json(withWorkspace((ws) => songSuno(ws, id)));
  } catch (error) {
    return fail(error);
  }
}

export async function PUT(request: Request, { params }: Params) {
  const { id } = await params;
  const body = (await request.json().catch(() => null)) as { prompt?: unknown } | null;
  try {
    return Response.json(withWorkspace((ws) => setSongSuno(ws, id, body?.prompt)));
  } catch (error) {
    return fail(error);
  }
}
