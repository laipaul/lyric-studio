// The Publish checklist of every song of the website's artist (15 Dec 2026, Paul): the Library's checklist icons and
// the EP list. Read only. packages/video/src/node/publish-checks.ts.
import { connection } from "next/server";

import { publishChecks } from "@lyric/video/publish-checks";

import { withWorkspaceAsync } from "@/lib/workspace";

export async function GET() {
  await connection();
  try {
    return Response.json({ songs: await withWorkspaceAsync((ws) => publishChecks(ws)) });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 400 });
  }
}
