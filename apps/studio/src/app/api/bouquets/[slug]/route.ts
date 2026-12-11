// One bouquet card (node/bouquets.ts). GET (?v=n: an older, read-only version): the card, the shown version's pictures,
// what Lock still needs, the songs that use it, the locked characters (Held by the bride), the costs.
// PATCH { name?, meaning?, flowers?, petal?, featured?, favourite?, active?, season? }.
// POST (JSON) { action }: "make" { views, model: auto | pro | flash | both, heldBy?, cap } (runs in the studio's process;
//   the page polls) · "choose" { view, k } (another try; a website picture is cut out again) · "lock" · "new-version" ·
//   "remove" (to _removed, with Restore; answers { removed: true }) · "use-compare" { file, view } (a compare picture
//   becomes a try of that view and is used). Multipart "file": the picture it is made from; with "compare" set,
//   one or more pictures to compare ("file" repeated), kept in the card's compare folder.
//   "clip" { kind: opening | loop | held, model: kling | seedance-flash | seedance | veo, seconds, cap, steps (Opening: 2 = through the half-open picture), style (Opening: fall | unfold) } (a video, runs in the
//   studio's process) · "sharpen" (the sharp 1620 x 1820 copies of the version in use, $0.042) · "choose-clip" { n, kind, k } (the take the card and Reels use) · "unuse-clip" { n, kind } (no video: the card's cross-fade) · "remove-clips" { n, kind } (every take of that kind to v<n>\_removed\) · "restore-clips" { n }.
import { runSharpen, startSharpen, addCompare, bouquetDetail, characterFor, chooseClip, unuseClip, removeClips, restoreClips, compareToTry, runClip, startClip, lockBouquet, newVersion, removeBouquet, runMake, setReference, startChoose, startMake, updateBouquet } from "@lyric/video/bouquets-node";
import type { ViewId } from "@lyric/video/bouquets";

import { withWorkspace } from "@/lib/workspace";

type Params = { params: Promise<{ slug: string }> };
const fail = (error: unknown) => Response.json({ error: (error as Error).message }, { status: 400 });
const detail = (slug: string, n: number | null = null) => withWorkspace((ws) => bouquetDetail(ws, slug, n));
export type BouquetDetailData = ReturnType<typeof detail>;

export async function GET(request: Request, { params }: Params) {
  const { slug } = await params;
  try {
    const v = Number(new URL(request.url).searchParams.get("v"));
    return Response.json(detail(slug, Number.isInteger(v) && v > 0 ? v : null));
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(request: Request, { params }: Params) {
  const { slug } = await params;
  try {
    const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    withWorkspace((ws) => updateBouquet(ws.dir, slug, body));
    return Response.json(detail(slug));
  } catch (error) {
    return fail(error);
  }
}

type Body = { action?: string; file?: string; kind?: string; seconds?: number; n?: number; views?: ViewId[]; model?: string; heldBy?: string | null; cap?: number; view?: string; k?: number; steps?: number; style?: string };

export async function POST(request: Request, { params }: Params) {
  const { slug } = await params;
  try {
    if ((request.headers.get("content-type") ?? "").startsWith("multipart/form-data")) {
      const form = await request.formData();
      if (form.get("compare")) {
        const files = form.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
        if (!files.length) throw new Error("Choose a picture.");
        for (const f of files) {
          const data = Buffer.from(await f.arrayBuffer());
          withWorkspace((ws) => addCompare(ws.dir, slug, data, f.name));
        }
        return Response.json(detail(slug));
      }
      const file = form.get("file");
      if (!(file instanceof File) || !file.size) throw new Error("Choose a picture.");
      const data = Buffer.from(await file.arrayBuffer());
      withWorkspace((ws) => setReference(ws.dir, slug, data, file.name));
      return Response.json(detail(slug));
    }
    const body = ((await request.json().catch(() => null)) ?? {}) as Body;
    switch (body.action) {
      case "make": {
        const o = { views: Array.isArray(body.views) ? body.views : [], model: (body.model ?? "auto") as "auto" | "pro" | "flash" | "both", heldBy: body.heldBy ?? null, capUsd: Number(body.cap ?? 3) };
        const { started, character, wsDir } = withWorkspace((ws) => {
          const character = o.heldBy ? characterFor(ws, o.heldBy) : null;
          if (o.views.includes("held") && !character) throw new Error("That character is not there any more.");
          return { started: startMake(ws, slug, o), character, wsDir: ws.dir };
        });
        void runMake(wsDir, slug, { ...o, views: started.views }, { character });
        break;
      }
      case "choose":
        withWorkspace((ws) => void startChoose(ws, slug, body.view, body.k));
        break;
      case "clip": {
        const { o, wsDir } = withWorkspace((ws) => ({ o: startClip(ws, slug, { kind: body.kind, model: body.model, seconds: body.seconds, cap: body.cap, steps: body.steps, style: body.style }), wsDir: ws.dir }));
        void runClip(wsDir, slug, o);
        break;
      }
      case "sharpen": {
        const wsDir = withWorkspace((ws) => (startSharpen(ws.dir, slug), ws.dir));
        void runSharpen(wsDir, slug);
        break;
      }
      case "remove-clips":
        withWorkspace((ws) => removeClips(ws.dir, slug, body.n, body.kind));
        break;
      case "restore-clips":
        withWorkspace((ws) => restoreClips(ws.dir, slug, body.n));
        break;
      case "unuse-clip":
        withWorkspace((ws) => unuseClip(ws.dir, slug, body.n, body.kind));
        break;
      case "choose-clip":
        withWorkspace((ws) => chooseClip(ws.dir, slug, body.n, body.kind, body.k));
        break;
      case "use-compare": {
        const wsDir = withWorkspace((ws) => ws.dir);
        const k = await compareToTry(wsDir, slug, body.file, body.view);
        withWorkspace((ws) => void startChoose(ws, slug, body.view, k));
        break;
      }
      case "lock":
        withWorkspace((ws) => lockBouquet(ws.dir, slug));
        break;
      case "new-version":
        withWorkspace((ws) => newVersion(ws.dir, slug));
        break;
      case "remove":
        withWorkspace((ws) => removeBouquet(ws.dir, slug));
        return Response.json({ removed: true });
      default:
        throw new Error("Unknown action.");
    }
    return Response.json(detail(slug));
  } catch (error) {
    return fail(error);
  }
}
