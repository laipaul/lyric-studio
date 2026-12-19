// One release (a compilation or a playlist). GET: its grid. PATCH { name?, songs?, spotify?, apple?, released?, moments?, audience?, intro? }: rename / a new song
// list (in this order) / its album links and release date. DELETE: the release file
// moves to releases\_removed\ (the songs and their videos are not touched).
import { connection } from "next/server";

import { releaseView, removeRelease, updateRelease } from "@lyric/video/releases";

import { withWorkspace } from "@/lib/workspace";

type Params = { params: Promise<{ name: string }> };
const fail = (error: unknown) => Response.json({ error: (error as Error).message }, { status: 400 });

export async function GET(_request: Request, { params }: Params) {
  await connection();
  const { name } = await params;
  try {
    return Response.json(withWorkspace((ws) => releaseView(ws, decodeURIComponent(name))));
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(request: Request, { params }: Params) {
  const { name } = await params;
  try {
    const body = (await request.json()) as { name?: string; songs?: string[]; spotify?: string; apple?: string; released?: string; moments?: string | string[]; audience?: string; intro?: string };
    const text = (k: "spotify" | "apple" | "released" | "audience" | "intro") => (body[k] !== undefined ? { [k]: String(body[k]) } : {});
    return Response.json(withWorkspace((ws) => updateRelease(ws, decodeURIComponent(name), { ...(body.name !== undefined ? { name: String(body.name) } : {}), ...(Array.isArray(body.songs) ? { songs: body.songs.map(String) } : {}), ...text("spotify"), ...text("apple"), ...text("released"), ...(body.moments !== undefined ? { moments: Array.isArray(body.moments) ? body.moments.map(String) : String(body.moments) } : {}), ...text("audience"), ...text("intro") })));
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  const { name } = await params;
  try {
    return Response.json({ movedTo: withWorkspace((ws) => removeRelease(ws, decodeURIComponent(name))) });
  } catch (error) {
    return fail(error);
  }
}
