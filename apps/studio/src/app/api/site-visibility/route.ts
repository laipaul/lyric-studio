// Hide a song or an EP from the website, or show it again (15 Dec 2026, Paul: "then I need a button on Lyric Studio to
// do that"). GET ?id=<song> | ?ep=<name>: what the site has (read only). POST {id | ep, visible}: one commit that only
// switches "published". packages/video/src/node/site-visibility.ts.
import { connection } from "next/server";

import { setOnWebsite } from "@lyric/video/site-visibility";

import { withWorkspaceAsync } from "@/lib/workspace";

const target = (id: unknown, ep: unknown) => (typeof id === "string" && id ? { id } : typeof ep === "string" && ep.trim() ? { ep: ep.trim() } : null);

export async function GET(request: Request) {
  await connection();
  const q = new URL(request.url).searchParams;
  const t = target(q.get("id"), q.get("ep"));
  if (!t) return Response.json({ error: "No song or EP" }, { status: 400 });
  try {
    return Response.json(await withWorkspaceAsync((ws) => setOnWebsite(ws, t, q.get("visible") === "1", { preview: true })));
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 400 });
  }
}

export async function POST(request: Request) {
  await connection();
  const body = (await request.json().catch(() => ({}))) as { id?: unknown; ep?: unknown; visible?: unknown };
  const t = target(body.id, body.ep);
  if (!t || typeof body.visible !== "boolean") return Response.json({ error: "No song or EP" }, { status: 400 });
  try {
    return Response.json(await withWorkspaceAsync((ws) => setOnWebsite(ws, t, body.visible as boolean)));
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 400 });
  }
}
