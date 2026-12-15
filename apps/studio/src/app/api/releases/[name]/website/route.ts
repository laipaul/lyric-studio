// Send a compilation to the website. GET: what would be sent (nothing is sent). POST: one commit with
// content/collections/<slug>.json and, when new or changed, its cover.
import { connection } from "next/server";

import { sendCompilation } from "@lyric/video/releases";

import { withWorkspaceAsync } from "@/lib/workspace";

type Params = { params: Promise<{ name: string }> };
const fail = (error: unknown) => Response.json({ error: (error as Error).message }, { status: 400 });

export async function GET(_request: Request, { params }: Params) {
  await connection();
  const { name } = await params;
  try {
    return Response.json(await withWorkspaceAsync((ws) => sendCompilation(ws, decodeURIComponent(name), { preview: true })));
  } catch (error) {
    return fail(error);
  }
}

export async function POST(_request: Request, { params }: Params) {
  const { name } = await params;
  try {
    return Response.json(await withWorkspaceAsync((ws) => sendCompilation(ws, decodeURIComponent(name))));
  } catch (error) {
    return fail(error);
  }
}
