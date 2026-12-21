// A piece's cover, loaded on the Stories page (Paul, 21 Dec 2026: "i will load the cover in lyric studio where missing").
// GET ?slug= the picture kept here (404 when there is none) · POST multipart (slug, cover=<file>) keeps it with the piece.
import { coverBytes, piecesPage, saveCover } from "@lyric/video/story-pieces-node";

import { withWorkspace } from "@/lib/workspace";

export async function GET(request: Request) {
  const slug = new URL(request.url).searchParams.get("slug") ?? "";
  const c = withWorkspace((ws) => coverBytes(ws, slug));
  if (!c) return new Response("No cover", { status: 404 });
  return new Response(new Uint8Array(c.bytes), { headers: { "Content-Type": c.type, "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const slug = String(form.get("slug") ?? "");
    const file = form.get("cover");
    if (!slug || !(file instanceof File)) throw new Error("Choose a picture for the cover.");
    const bytes = Buffer.from(await file.arrayBuffer());
    withWorkspace((ws) => saveCover(ws, slug, file.name, bytes));
    return Response.json(withWorkspace((ws) => piecesPage(ws)));
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 400 });
  }
}
