// A picture of a bouquet card (its reference, a try, a chosen view, a cutout), only from inside its own folder.
import { readFileSync, statSync } from "node:fs";

import { bouquetFilePath } from "@lyric/video/bouquets-node";
import { resolveWorkspaceDir } from "@lyric/db";

const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string; path: string[] }> }) {
  const { slug, path } = await params;
  const file = bouquetFilePath(resolveWorkspaceDir(), slug, path.map(decodeURIComponent).join("/"));
  const type = file ? TYPES[file.split(".").pop()!.toLowerCase()] : undefined;
  if (!file || !type) return new Response("Not found", { status: 404 });
  return new Response(readFileSync(file), { headers: { "Content-Type": type, "Cache-Control": "no-cache", ETag: String(statSync(file).mtimeMs) } });
}
