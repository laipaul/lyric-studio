// The four-stage song page (Prepare -> Shape -> Make -> Review & Post): the Prepare to-do list (only what
// needs the user's ears or eyes) and the platforms a release pack makes. No rendering code is imported
// here, so the studio's server can use it directly.
import { existsSync } from "node:fs";

import { project as projectTable, type Workspace } from "@lyric/db";
import { eq } from "drizzle-orm";

import { songAssets } from "./assets";
import { lyricsView } from "./lyrics-view";
import { songCollections } from "./project-settings";
import { songPathsById } from "./song-folder";

export { songPlatforms } from "./library";

// The platforms a release pack makes when the song's recipe names none: everything you post to.
export const RELEASE_PLATFORMS = ["reels", "tiktok", "shorts", "youtube", "canvas"];

export type TodoItem = {
  id: string;
  text: string; // plain words: what is needed
  tab: "assets" | "lyrics" | "details" | "clips" | "generate"; // where to do it (assets = Prepare → Assets: the song, vocal stem, lyrics file, hints, backing vocals, cover; lyrics = Lyrics Sync: tempo, timing, the lines; details = Song Details; clips = Prepare → Storyboard)
  action: string; // the button
  blocking: boolean; // no video can be made without it
};

export async function songTodo(ws: Workspace, projectId: string): Promise<TodoItem[]> {
  const p = ws.db.select().from(projectTable).where(eq(projectTable.id, projectId)).get();
  if (!p) throw new Error("Song not found.");
  const paths = songPathsById(ws, projectId);
  const todo: TodoItem[] = [];
  if (!paths.instrumental && !existsSync(paths.lyricsTxt)) todo.push({ id: "lyrics", text: "Add the lyrics (lyrics.txt).", tab: "assets", action: "Add lyrics", blocking: true });

  const assets = await songAssets(ws, projectId).catch(() => null);
  const collections = songCollections(ws, projectId);
  if (assets && !assets.clips.length && !collections.length)
    // Not a blocker (29 Nov 2026): without clips, Make still makes a lyrics-only YouTube video over the cover art.
    todo.push({ id: "clips", text: "Add your clips and photos: drop them in Storyboard, or add a collection there (e.g. wedding). Without clips, only a lyrics-only YouTube video can be made.", tab: "clips", action: "Add clips & photos", blocking: false });
  // The vocal stem: a suggestion, never a blocker (without it the app separates the vocals itself).
  if (assets && !paths.instrumental && !paths.legacy) {
    if (!assets.vocals) todo.push({ id: "vocals", text: "Add the vocal stem for better lyric timing.", tab: "assets", action: "Add the vocal stem", blocking: false });
    else if (assets.vocals.status === "rejected") todo.push({ id: "vocals", text: assets.vocals.message, tab: "assets", action: "Replace the vocal stem", blocking: false });
  }
  if (assets && !assets.cover) todo.push({ id: "cover", text: "Add a cover picture (used for YouTube, the Library and your thumbnails).", tab: "assets", action: "Add a cover", blocking: false });

  const view = await lyricsView(ws, projectId).catch(() => null);
  if (view) {
    if (view.labels.length)
      todo.push({
        id: "labels",
        text: `${view.labels.length} line${view.labels.length === 1 ? "" : "s"} in the lyrics look${view.labels.length === 1 ? "s" : ""} like ${view.labels.length === 1 ? "a label" : "labels"} (e.g. “${view.labels[0].text}”), not sung words: remove ${view.labels.length === 1 ? "it" : "them"}.`,
        tab: "lyrics",
        action: "Open the lyrics",
        blocking: false,
      });
    const listen = (view.lines ?? []).filter((l) => (l.flagged || l.lowConfidence) && !l.checkedByEar && l.source !== "hand");
    if (listen.length)
      todo.push({
        id: "listen",
        text: `${listen.length} line${listen.length === 1 ? "" : "s"} to check by ear (line${listen.length === 1 ? "" : "s"} ${listen
          .slice(0, 4)
          .map((l) => l.number)
          .join(", ")}${listen.length > 4 ? ", …" : ""}): listen with ▶, then nudge or mark “Checked by ear”.`,
        tab: "lyrics",
        action: "Listen",
        blocking: false,
      });
  }
  return todo;
}
