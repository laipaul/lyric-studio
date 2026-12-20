// The Suno page (20 Dec 2026): GET the prompt library (workspace\suno-prompts.json, seeded the first time) and the
// prompt being built. POST one change { action: save {prompt} | remove {id} | restore {id} | move {id, to} |
// add-missing-seed | draft {draft} }; answers with the page as saved. packages/video/src/node/suno-prompts.ts.
import { connection } from "next/server";

import { changeSuno, readSunoPage } from "@lyric/video/suno-prompts-node";

import { withWorkspace } from "@/lib/workspace";

const fail = (error: unknown) => Response.json({ error: (error as Error).message }, { status: 400 });

export async function GET() {
  await connection();
  try {
    return Response.json(withWorkspace((ws) => readSunoPage(ws)));
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  await connection();
  const body = (await request.json().catch(() => ({}))) as Parameters<typeof changeSuno>[1];
  try {
    return Response.json(withWorkspace((ws) => changeSuno(ws, body)));
  } catch (error) {
    return fail(error);
  }
}
