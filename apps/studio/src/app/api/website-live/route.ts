// Is a commit sent to the website live yet (15 Dec 2026, Paul)? ?commit=<sha>&since=<ISO>&page=<url>&title=<text>.
// packages/video/src/node/site-live.ts. Read only.
import { connection } from "next/server";

import { siteLiveState } from "@lyric/video/site-live";

export async function GET(request: Request) {
  await connection();
  const q = new URL(request.url).searchParams;
  const commit = q.get("commit") ?? "";
  if (!/^[0-9a-f]{7,40}$/i.test(commit)) return Response.json({ error: "No commit" }, { status: 400 });
  const page = q.get("page");
  return Response.json(await siteLiveState(commit, { since: q.get("since"), pageUrl: page && /^https:\/\//.test(page) ? page : null, title: q.get("title") }));
}
