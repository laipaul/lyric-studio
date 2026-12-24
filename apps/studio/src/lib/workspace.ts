// Server-side access to the workspace (studio.db and the project folders), the same as "pnpm make".
import { openWorkspace, resolveWorkspaceDir, type Workspace } from "@lyric/db";

export function withWorkspace<T>(work: (ws: Workspace) => T): T {
  const ws = openWorkspace(resolveWorkspaceDir());
  try {
    return work(ws);
  } finally {
    ws.close();
  }
}

// How many of these are at work now (every send to the website is one). /api/health says it, so the desktop icon
// "Restart Lyric Studio" (restart.pyw) never cuts one off. On globalThis: Next.js loads this file once per route.
const counter = globalThis as typeof globalThis & { lyricStudioWorking?: number };
export const workingNow = (): number => counter.lyricStudioWorking ?? 0;

export async function withWorkspaceAsync<T>(work: (ws: Workspace) => Promise<T>): Promise<T> {
  const ws = openWorkspace(resolveWorkspaceDir());
  counter.lyricStudioWorking = workingNow() + 1;
  try {
    return await work(ws);
  } finally {
    counter.lyricStudioWorking = workingNow() - 1;
    ws.close();
  }
}
