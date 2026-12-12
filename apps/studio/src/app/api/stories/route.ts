// Stories (12 Dec 2026; packages/video/src/node/stories.ts). GET: every song's and EP's inspiration, story and status,
// and the last import / send. POST (JSON) { action, ... } answers with the same page:
//   save-song { id, inspiration?, story?, storyStatus? } · save-ep { ep, inspiration?, story?, storyStatus? }
//   import (the website's stories fill what is empty here) · send { preview? } (Send to website, one commit)
//   jen { mode: suggest | critique, id (a song) | ep } (Ask Jen: her answer is kept with the song or EP)
import { askJenStory, importStories, saveEpStory, saveSongStory, sendStories, storiesPage } from "@lyric/video/stories-node";

import { withWorkspace, withWorkspaceAsync } from "@/lib/workspace";

const fail = (error: unknown) => Response.json({ error: (error as Error).message }, { status: 400 });
const page = () => withWorkspace((ws) => storiesPage(ws));

export async function GET() {
  try {
    return Response.json(page());
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown> & { action?: string };
    switch (body.action) {
      case "save-song":
        withWorkspace((ws) => saveSongStory(ws, String(body.id ?? ""), body));
        return Response.json(page());
      case "save-ep":
        withWorkspace((ws) => saveEpStory(ws, String(body.ep ?? ""), body));
        return Response.json(page());
      case "import": {
        const result = await withWorkspaceAsync((ws) => importStories(ws));
        return Response.json({ ...page(), result });
      }
      case "send": {
        const send = await withWorkspaceAsync((ws) => sendStories(ws, { preview: !!body.preview }));
        return Response.json({ ...page(), send });
      }
      case "jen": {
        const mode = body.mode === "critique" ? "critique" : "suggest";
        const target = typeof body.ep === "string" && body.ep ? { kind: "ep" as const, ep: body.ep } : { kind: "song" as const, id: String(body.id ?? "") };
        await withWorkspaceAsync((ws) => askJenStory(ws, target, mode));
        return Response.json(page());
      }
      default:
        return fail(new Error(`Unknown action: ${String(body.action)}`));
    }
  } catch (error) {
    return fail(error);
  }
}
