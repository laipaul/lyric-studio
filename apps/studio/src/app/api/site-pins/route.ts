// Pinned on the website (17 Dec 2026). GET: the site's calendar (or the suggested start) and what can be pinned.
// POST {pins}: Send to website, one commit of content/pins.json. packages/video/src/node/site-pins.ts.
import { connection } from "next/server";

import { pinsView, sendPins } from "@lyric/video/site-pins-node";

import { withWorkspaceAsync } from "@/lib/workspace";

export async function GET() {
  await connection();
  try {
    return Response.json(await withWorkspaceAsync((ws) => pinsView(ws)));
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 400 });
  }
}

export async function POST(request: Request) {
  await connection();
  const body = (await request.json().catch(() => ({}))) as { pins?: unknown };
  try {
    return Response.json(await withWorkspaceAsync((ws) => sendPins(ws, body.pins)));
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 400 });
  }
}
