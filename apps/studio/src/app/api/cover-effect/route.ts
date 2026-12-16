// The moving cover's effect (16 Dec 2026, Paul: "each song might need different effects"). GET ?ep=<name>: the EP's
// effect chosen here (or the agreed start). POST {id, scope: "song" | "ep", effect} or {ep, effect}: saved here only;
// Publish sends it. packages/video/src/node/cover-effect.ts.
import { connection } from "next/server";

import { coverEffectOf } from "@lyric/video/website";
import { chosenCoverEffect, setCoverEffect } from "@lyric/video/cover-effect";
import { songForSite } from "@lyric/video/website-node";

import { withWorkspace } from "@/lib/workspace";

export async function GET(request: Request) {
  await connection();
  const ep = new URL(request.url).searchParams.get("ep")?.trim();
  if (!ep) return Response.json({ error: "No EP" }, { status: 400 });
  const chosen = withWorkspace((ws) => chosenCoverEffect(ws, { ep }));
  return Response.json({ effect: chosen ?? coverEffectOf(null, ep), chosen: !!chosen });
}

export async function POST(request: Request) {
  await connection();
  const body = (await request.json().catch(() => ({}))) as { id?: unknown; scope?: unknown; ep?: unknown; effect?: unknown };
  try {
    const effect = withWorkspace((ws) => {
      if (typeof body.id === "string" && body.id) {
        if (body.scope !== "ep") return setCoverEffect(ws, { id: body.id }, body.effect);
        const ep = songForSite(ws, body.id).ep?.trim();
        if (!ep) throw new Error("This song has no EP.");
        return setCoverEffect(ws, { ep }, body.effect);
      }
      if (typeof body.ep === "string" && body.ep.trim()) return setCoverEffect(ws, { ep: body.ep.trim() }, body.effect);
      throw new Error("No song or EP");
    });
    return Response.json({ effect });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 400 });
  }
}
