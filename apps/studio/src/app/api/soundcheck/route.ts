// Sound Check (12 Dec 2026). GET: every song of the catalogue with its measurements and four indicators.
// GET ?export=reviews: every review as one JSON file. POST { audit: true }: measure the songs not measured yet
// (pnpm soundcheck, in the background). POST { audience, file }: a Spotify for Artists Songs CSV.
// POST { import, reviewer?, blind?, basis? }: pasted review JSON (any shape: ours, Gemini's...).
import { connection } from "next/server";

import { importAudience, importReviews, readSongReviews, soundCheckList, startAudit } from "@lyric/video/soundcheck-node";

import { withWorkspace } from "@/lib/workspace";

const fail = (error: unknown) => Response.json({ error: (error as Error).message }, { status: 400 });

export async function GET(request: Request) {
  await connection();
  try {
    if (new URL(request.url).searchParams.get("export") === "reviews") {
      const reviews = withWorkspace((ws) => soundCheckList(ws).rows.flatMap((r) => readSongReviews(ws, r.key).reviews));
      const body = JSON.stringify({ format: "life-lyrics-soundcheck-reviews/1", exportedAt: new Date().toISOString(), reviews }, null, 1);
      return new Response(body, { headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="sound-check-reviews.json"` } });
    }
    return Response.json(withWorkspace((ws) => soundCheckList(ws)));
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const b = (await request.json()) as { audit?: boolean; audience?: string; file?: string; import?: string; reviewer?: string; blind?: boolean; basis?: "listened" | "measurements" | "lyrics" | "unknown" };
    if (b.audit) return Response.json(withWorkspace((ws) => (startAudit(ws), { started: true })));
    if (typeof b.audience === "string") return Response.json(withWorkspace((ws) => importAudience(ws, b.audience!, b.file)));
    if (typeof b.import === "string") return Response.json(withWorkspace((ws) => importReviews(ws, b.import!, { reviewer: b.reviewer || undefined, blind: b.blind, basis: b.basis })));
    return fail(new Error("Nothing to do"));
  } catch (error) {
    return fail(error);
  }
}
