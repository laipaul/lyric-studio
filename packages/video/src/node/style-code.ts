// A song's Style code (2 Dec 2026): the Midjourney --sref code or mood board code (with any --sw or --style raw) that
// Paul pastes into every picture prompt of the song, so all its pictures share one look. Kept in song.json
// "styleCode"; the app only keeps it and hands it back (Copy). It never calls Midjourney.
import type { Workspace } from "@lyric/db";

import { cleanStyleCode, readRecipe, writeRecipe } from "./recipe";
import { songPathsById } from "./song-folder";

export function styleCodeOf(ws: Workspace, projectId: string): string | null {
  try {
    return readRecipe(songPathsById(ws, projectId).recipe).styleCode ?? null;
  } catch {
    return null;
  }
}

// Saves the song's Style code (empty: none). Returns what is kept.
export function setStyleCode(ws: Workspace, projectId: string, code: unknown): string | null {
  const file = songPathsById(ws, projectId).recipe;
  if (!file) throw new Error("This song has no folder yet: run the migration first (pnpm songs:migrate).");
  const song = readRecipe(file);
  const kept = cleanStyleCode(code);
  const { styleCode: _old, ...rest } = song;
  writeRecipe(file, kept ? { ...rest, styleCode: kept } : rest);
  return kept;
}
