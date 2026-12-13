// Post: a video's files and posting text, copied into the song's folder of the master library
// (D:\LifeLyrics\Master\<song>\Videomaker\, master-copy.ts). POST { files: [{ file, name }], text: { name, sections } }
// → { folder, made, copied, same }. POST { open: true } shows that folder in Explorer.
import { spawn } from "node:child_process";
import path from "node:path";

import { project } from "@lyric/db";
import { eq } from "drizzle-orm";

import { masterRoot, masterSongFolder, postText, saveToMaster, VIDEOMAKER } from "@lyric/video/master-copy";
import { songPathsById } from "@lyric/video/song-folder";

import { withWorkspace } from "@/lib/workspace";

type Params = { params: Promise<{ id: string }> };
type Body = { open?: boolean; files?: { file: string; name: string }[]; text?: { name: string; sections: Record<string, string> } | null };

export async function POST(request: Request, { params }: Params) {
  const { id } = await params;
  const body = ((await request.json().catch(() => null)) ?? {}) as Body;
  try {
    const { title, files } = withWorkspace((ws) => {
      const p = ws.db.select().from(project).where(eq(project.id, id)).get();
      if (!p) throw new Error("Song not found");
      const exportsRel = songPathsById(ws, id).exportsRel;
      const list = (body.files ?? []).map((f) => {
        if (typeof f?.file !== "string" || typeof f.name !== "string" || f.file.includes("..") || !f.file.startsWith(`${exportsRel}/`)) throw new Error("Not a file of this song's videos");
        return { abs: path.join(ws.dir, ...f.file.split("/")), name: f.name };
      });
      return { title: p.title, files: list };
    });
    const root = masterRoot();
    if (body.open) {
      const found = masterSongFolder(root, title);
      const folder = path.join(root, found ?? title, VIDEOMAKER);
      if (process.platform === "win32") spawn("explorer.exe", [folder], { detached: true, stdio: "ignore" }).unref();
      return Response.json({ ok: true, folder });
    }
    const texts = body.text && Object.keys(body.text.sections ?? {}).length ? [{ name: body.text.name, content: postText(body.text.sections) }] : [];
    return Response.json(saveToMaster(root, title, files, texts));
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 400 });
  }
}
