// The Bouquets page (11 Dec 2026; node/bouquets.ts). GET: every bouquet, the removed ones, the weekly collections, the
// house style references and the last import / send. POST (JSON) { action, ... } answers with the same data, or the
// action's own answer:
//   create { name, meaning?, flowers? } (multipart instead: the same fields and "file", the picture it is made from)
//   animate-all (Opening + Loop with Kling 4.0 for every bouquet without them, 4 at a time) ·
//   sharpen-all (sharp 1620 x 1820 copies for every bouquet without them, $0.042 each) ·
//   import (the website's bouquets, weeks and songs' bouquets; what is here is kept) · send { preview? } (Send to website)
//   style { slugs } (the house style references) · restore { folder }
//   week-save { week } · week-remove { week } · week-suggest { week } (answers { suggestion })
import { animateAll, animateAllPlan, bouquetsPage, sharpenAll, sharpenAllPlan, createBouquet, importFromWebsite, removeWeek, restoreBouquet, saveWeek, sendToWebsite, setStyleRefs, siteReader, suggestFor } from "@lyric/video/bouquets-node";

import { withWorkspace, withWorkspaceAsync } from "@/lib/workspace";

const fail = (error: unknown) => Response.json({ error: (error as Error).message }, { status: 400 });
const page = () => withWorkspace((ws) => bouquetsPage(ws));

export async function GET() {
  try {
    return Response.json(page());
  } catch (error) {
    return fail(error);
  }
}

type Body = { action?: string; name?: string; meaning?: string; flowers?: string; preview?: boolean; slugs?: unknown; folder?: string; week?: unknown };

export async function POST(request: Request) {
  try {
    if ((request.headers.get("content-type") ?? "").startsWith("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file");
      const picture = file instanceof File && file.size ? Buffer.from(await file.arrayBuffer()) : null;
      const b = withWorkspace((ws) => createBouquet(ws.dir, { name: form.get("name"), meaning: form.get("meaning"), flowers: form.get("flowers"), picture, fileName: file instanceof File ? file.name : undefined }));
      return Response.json({ created: b.slug });
    }
    const body = ((await request.json().catch(() => null)) ?? {}) as Body;
    switch (body.action) {
      case "create": {
        const b = withWorkspace((ws) => createBouquet(ws.dir, { name: body.name, meaning: body.meaning, flowers: body.flowers }));
        return Response.json({ created: b.slug });
      }
      case "import": {
        const result = await withWorkspaceAsync((ws) => importFromWebsite(ws, siteReader(ws.dir)));
        return Response.json({ ...page(), result });
      }
      case "send": {
        const result = await withWorkspaceAsync((ws) => sendToWebsite(ws, { preview: !!body.preview }));
        return Response.json({ ...page(), send: result });
      }
      case "animate-all": {
        // Opening + Loop (Kling 4.0) for every bouquet without them, a few at a time; each video shows in Tasks.
        const { items, wsDir } = withWorkspace((ws) => ({ ...animateAllPlan(ws, ["opening", "loop"], "kling"), wsDir: ws.dir }));
        void animateAll(wsDir, items, "kling").catch(() => undefined);
        await new Promise((r) => setTimeout(r, 300));
        break;
      }
      case "sharpen-all": {
        // Sharp copies for every bouquet that has none yet, one after another (runs in the studio's process).
        const { slugs, wsDir } = withWorkspace((ws) => ({ ...sharpenAllPlan(ws), wsDir: ws.dir }));
        void sharpenAll(wsDir, slugs).catch(() => undefined);
        await new Promise((r) => setTimeout(r, 300));
        break;
      }
      case "style":
        withWorkspace((ws) => setStyleRefs(ws.dir, body.slugs));
        break;
      case "restore":
        withWorkspace((ws) => restoreBouquet(ws.dir, String(body.folder ?? "")));
        break;
      case "week-save":
        withWorkspace((ws) => saveWeek(ws.dir, body.week));
        break;
      case "week-remove":
        withWorkspace((ws) => removeWeek(ws.dir, String(body.week ?? "")));
        break;
      case "week-suggest":
        return Response.json({ suggestion: withWorkspace((ws) => suggestFor(ws, String(body.week ?? ""))) });
      default:
        throw new Error("Unknown action.");
    }
    return Response.json(page());
  } catch (error) {
    return fail(error);
  }
}
