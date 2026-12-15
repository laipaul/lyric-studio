// Publish (the song page's 5th stage, 8 Dec 2026): send the song to the artist's website (packages/video/src/node/website.ts).
// GET: what Publish shows (the checklist, token set?, the song's page, its story texts, the last publish). Local only.
// GET ?live=1: the live page's "Ready for the website" checklist, read from the site's repo on GitHub (read only).
// PUT { story?, behindTheScenes? }: saves the texts written in Publish.
// POST { decided?, replace? }: publishes now (one commit to the website's GitHub repo; Netlify rebuilds the site by
// itself). Answers "needs-choice" with the fields changed on the website, until Paul has picked (decided).
import { checkLivePage, publishToWebsite, setWebsiteTexts, websiteView } from "@lyric/video/website-node";

import { withWorkspace, withWorkspaceAsync } from "@/lib/workspace";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  const { id } = await params;
  try {
    if (new URL(request.url).searchParams.get("live")) return Response.json(await withWorkspaceAsync((ws) => checkLivePage(ws, id)));
    return Response.json(await withWorkspaceAsync((ws) => websiteView(ws, id)));
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 400 });
  }
}

export async function PUT(request: Request, { params }: Params) {
  const { id } = await params;
  const body = ((await request.json().catch(() => null)) ?? {}) as { story?: unknown; behindTheScenes?: unknown };
  try {
    return Response.json(withWorkspace((ws) => setWebsiteTexts(ws, id, body)));
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 400 });
  }
}

export async function POST(request: Request, { params }: Params) {
  const { id } = await params;
  const body = ((await request.json().catch(() => null)) ?? {}) as { decided?: unknown; replace?: unknown };
  const choice = { decided: body.decided === true, replace: Array.isArray(body.replace) ? body.replace.filter((x): x is string => typeof x === "string") : [] };
  try {
    return Response.json(await withWorkspaceAsync((ws) => publishToWebsite(ws, id, choice)));
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 400 });
  }
}
