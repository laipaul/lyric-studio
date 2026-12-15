// A compilation's own cover. POST (multipart): "file", a JPG / PNG / WebP; kept beside the release file
// (workspace\releases\<name>.cover.jpg); the one it replaces moves to releases\_removed\.
import { setReleaseCover } from "@lyric/video/releases";

import { withWorkspace } from "@/lib/workspace";

type Params = { params: Promise<{ name: string }> };

export async function POST(request: Request, { params }: Params) {
  const { name } = await params;
  try {
    const file = (await request.formData()).get("file");
    if (!(file instanceof File)) throw new Error("Pick a picture for the cover.");
    const data = Buffer.from(await file.arrayBuffer());
    return Response.json(withWorkspace((ws) => setReleaseCover(ws, decodeURIComponent(name), file.name, data)));
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 400 });
  }
}
