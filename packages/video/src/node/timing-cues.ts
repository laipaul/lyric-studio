// The timing script's cues for a take (timing-script.ts, 6 Dec 2026): the song's sung lines, its bar lines and its
// measured music moments (the cached music cues only: nothing is measured here, a song without them gets lines and
// beats), kept on the take in song time when it is recorded, so the request says exactly what was planned.
// Animate takes have no fixed place in the song: a picture on a shot of the shot list starts at the bar line at or
// before its line's sung start (the nearest the cut can be); a loose picture gets none.
import path from "node:path";

import { beat as beatTable, project as projectTable, type Workspace } from "@lyric/db";
import { eq } from "drizzle-orm";

import { applyDownbeatOffset } from "../beats";
import { timingCuesFor, type TimingCues } from "../timing-script";
import { cachedMusicCues } from "./music-cues";
import { timedLines } from "./production";
import { readShotListFile, SHOTLIST_FILE } from "./shotlist";
import { songPathsById } from "./song-folder";

function downbeatsOf(ws: Workspace, projectId: string): number[] {
  const p = ws.db.select().from(projectTable).where(eq(projectTable.id, projectId)).get();
  const beats = ws.db.select().from(beatTable).where(eq(beatTable.project_id, projectId)).all().sort((a, b) => a.time_ms - b.time_ms).map((b) => ({ time_ms: b.time_ms, strength: b.strength, is_downbeat: b.is_downbeat }));
  return applyDownbeatOffset(beats, p?.downbeat_offset ?? 0).filter((b) => b.is_downbeat).map((b) => b.time_ms);
}

// The cues of the song stretch fromMs .. toMs. Never throws: a song without timing gives empty cues.
export async function songTimingCues(ws: Workspace, projectId: string, range: { fromMs: number; toMs: number }): Promise<TimingCues> {
  try {
    const lines = (await timedLines(ws, projectId)) ?? [];
    let events: { type: string; at_ms: number; to_ms?: number }[] = [];
    try {
      events = cachedMusicCues(ws, projectId)?.events ?? [];
    } catch {
      events = [];
    }
    let withWords: (typeof lines[number] & { words?: { text: string; startMs: number }[] })[] = lines;
    try {
      const { storedLineWords } = await import("./lyrics-view");
      const stored = (await storedLineWords(ws, projectId)) ?? [];
      const norm = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
      withWords = lines.map((l) => {
        if (l.startMs === null) return l;
        const m = stored.find((a) => a.words.length && norm(a.text) === norm(l.text) && Math.abs(a.startMs - l.startMs!) <= 3000);
        return m ? { ...l, words: m.words } : l;
      });
    } catch {
      withWords = lines;
    }
    return timingCuesFor(range, withWords, downbeatsOf(ws, projectId), events);
  } catch {
    return { lines: [], downbeats: [], events: [] };
  }
}

// Where an Animate take of a picture on shot `slotId` would start in the song (song ms), or null: the shot's own line,
// else the line of the nearest shot before it; then the bar line at or before that line's sung start.
export async function slotStartMs(ws: Workspace, projectId: string, slotId: string | undefined): Promise<number | null> {
  if (!slotId) return null;
  try {
    const paths = songPathsById(ws, projectId);
    if (paths.legacy) return null;
    const slots = [...(readShotListFile(path.join(paths.root, SHOTLIST_FILE))?.slots ?? [])].sort((a, b) => a.order - b.order);
    const i = slots.findIndex((s) => s.id === slotId);
    if (i < 0) return null;
    const line = slots.slice(0, i + 1).reverse().find((s) => s.line !== null)?.line ?? null;
    if (line === null) return null;
    const start = (await timedLines(ws, projectId))?.find((l) => l.number === line)?.startMs ?? null;
    if (start === null) return null;
    const bar = downbeatsOf(ws, projectId).filter((d) => d <= start).at(-1);
    return bar ?? start;
  } catch {
    return null;
  }
}
