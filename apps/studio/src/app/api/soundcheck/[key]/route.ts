// One song in Sound Check. GET: facts, estimates, hints with the lyric sung there, reviews, history, indicators.
// GET ?pack=jen: the text for Jen (ChatGPT) as artistic director. POST { action, ... }: see below.
import { connection } from "next/server";

import {
  addJenAnswer, addNotes, jenPack, removeReview, setHeard, setHistory, setPaul, soundCheckSong, startAskJen, startAudit, startGeminiListen,
} from "@lyric/video/soundcheck-node";

import { withWorkspace, withWorkspaceAsync } from "@/lib/workspace";

type Params = { params: Promise<{ key: string }> };
const fail = (error: unknown) => Response.json({ error: (error as Error).message }, { status: 400 });

export async function GET(request: Request, { params }: Params) {
  await connection();
  const { key } = await params;
  try {
    if (new URL(request.url).searchParams.get("pack") === "jen") return Response.json({ text: await withWorkspaceAsync((ws) => jenPack(ws, key)) });
    return Response.json(await withWorkspaceAsync((ws) => soundCheckSong(ws, key)));
  } catch (error) {
    return fail(error);
  }
}

type Body = { action: string; score?: number | null; note?: string; hint?: string; heard?: "heard" | "not-heard" | null; answers?: Record<string, string>; text?: string; reviewer?: string; id?: string; folder?: string };

export async function POST(request: Request, { params }: Params) {
  const { key } = await params;
  try {
    const b = (await request.json()) as Body;
    const done = withWorkspace((ws) => {
      switch (b.action) {
        case "paul": return setPaul(ws, key, b.score === null || b.score === undefined ? null : Number(b.score), b.note);
        case "heard": return setHeard(ws, key, String(b.hint), b.heard ?? null);
        case "history": return setHistory(ws, key, b.answers ?? {});
        case "gemini": return startGeminiListen(ws, key);
        case "jen": return startAskJen(ws, key);
        case "jen-answer": return addJenAnswer(ws, key, String(b.text ?? ""));
        case "notes": return addNotes(ws, key, String(b.reviewer || "Notes"), String(b.text ?? ""));
        case "remove-review": return removeReview(ws, key, String(b.id));
        case "remeasure": return startAudit(ws, String(b.folder ?? ""), true);
        default: throw new Error(`Unknown action ${b.action}`);
      }
    });
    return Response.json({ ok: true, result: done ?? null });
  } catch (error) {
    return fail(error);
  }
}
