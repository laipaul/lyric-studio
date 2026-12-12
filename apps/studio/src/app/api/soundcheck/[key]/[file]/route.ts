// A song's waveform.png or spectrogram.png from Sound Check.
import { readFileSync } from "node:fs";

import { soundCheckPicture } from "@lyric/video/soundcheck-node";

import { withWorkspace } from "@/lib/workspace";

export async function GET(_request: Request, { params }: { params: Promise<{ key: string; file: string }> }) {
  const { key, file } = await params;
  const f = withWorkspace((ws) => soundCheckPicture(ws, key, file));
  if (!f) return new Response("Not found", { status: 404 });
  return new Response(readFileSync(f), { headers: { "Content-Type": "image/png", "Cache-Control": "no-cache" } });
}
