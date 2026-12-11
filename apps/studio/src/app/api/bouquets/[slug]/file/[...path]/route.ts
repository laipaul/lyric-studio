// A file of a bouquet card (its reference, a try, a chosen view, a cutout, a video), only from inside its own folder.
// Videos answer byte ranges, so the browser can seek and step through frames.
import { openSync, readFileSync, readSync, closeSync, statSync } from "node:fs";

import { bouquetFilePath } from "@lyric/video/bouquets-node";
import { resolveWorkspaceDir } from "@lyric/db";

const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", mp4: "video/mp4" };

export async function GET(request: Request, { params }: { params: Promise<{ slug: string; path: string[] }> }) {
  const { slug, path } = await params;
  const file = bouquetFilePath(resolveWorkspaceDir(), slug, path.map(decodeURIComponent).join("/"));
  const type = file ? TYPES[file.split(".").pop()!.toLowerCase()] : undefined;
  if (!file || !type) return new Response("Not found", { status: 404 });
  const { size, mtimeMs } = statSync(file);
  const headers = { "Content-Type": type, "Cache-Control": "no-cache", ETag: String(mtimeMs), "Accept-Ranges": "bytes", "Access-Control-Allow-Origin": "*" };
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (type === "video/mp4" && range) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    const buf = Buffer.alloc(end - start + 1);
    const fd = openSync(file, "r");
    try {
      readSync(fd, buf, 0, buf.length, start);
    } finally {
      closeSync(fd);
    }
    return new Response(buf, { status: 206, headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(buf.length) } });
  }
  return new Response(readFileSync(file), { headers: { ...headers, "Content-Length": String(size) } });
}
