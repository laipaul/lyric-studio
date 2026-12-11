// "Clear finished" in the Tasks menu: hides finished entries (never videos or files).
import { clearFinishedBouquetJobs } from "@lyric/video/bouquets-node";
import { clearFinishedCardJobs } from "@lyric/video/characters";
import { clearFinishedGenerateTasks } from "@lyric/video/generate-tasks";
import { clearFinished } from "@lyric/video/runs";

import { withWorkspace } from "@/lib/workspace";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { includeStopped?: boolean };
  const result = withWorkspace((ws) => {
    const r = clearFinished(ws, { includeStopped: body.includeStopped === true });
    return { ...r, cleared: r.cleared + clearFinishedCardJobs(ws) + clearFinishedGenerateTasks(ws) + clearFinishedBouquetJobs(ws.dir) };
  });
  return Response.json(result);
}
