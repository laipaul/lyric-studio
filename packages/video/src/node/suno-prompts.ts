// Suno prompts (20 Dec 2026): the library in workspace\suno-prompts.json (written with the seed the first time it is
// read), the scratch prompt of the Suno page in the same file, and a song's own prompt in its song.json "suno".
// Nothing is deleted: a removed entry moves to "removed" and can be restored. Pure rules: src/suno-prompts.ts.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import type { Workspace } from "@lyric/db";

import { cleanLibrary, cleanPrompt, cleanSongPrompt, DEFAULT_PROMPT, isSunoKind, newPromptId, SEED_PROMPTS, type SunoLibrary, type SunoPrompt, type SunoSongPrompt } from "../suno-prompts";
import { readRecipe, writeRecipe } from "./recipe";
import { songPathsById } from "./song-folder";

export const SUNO_FILE = "suno-prompts.json"; // in the workspace folder
export type SunoPage = SunoLibrary & { draft: SunoSongPrompt; file: string };

const fileOf = (dir: string) => path.join(dir, SUNO_FILE);

function readRaw(dir: string): Record<string, unknown> | null {
  const file = fileOf(dir);
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  } catch (error) {
    throw new Error(`${file} is not valid JSON (${(error as Error).message}). Fix it or move it away; the app starts again from its own list.`);
  }
}

function write(dir: string, lib: SunoLibrary, draft: SunoSongPrompt | null) {
  const out = {
    _help: "Lyric Studio's Suno prompt library (the Suno page). kind: style (Suno's Styles box), exclude (Advanced Options → Exclude), tag (a [section tag] for the lyrics). removed: entries taken out, with Restore on the page. draft: the prompt being built on the Suno page.",
    prompts: lib.prompts,
    removed: lib.removed,
    ...(draft ? { draft } : {}),
  };
  writeFileSync(fileOf(dir), `${JSON.stringify(out, null, 2)}\n`);
}

export function readSunoPage(ws: Workspace): SunoPage {
  const raw = readRaw(ws.dir);
  const lib = cleanLibrary(raw);
  const draft = cleanSongPrompt(raw?.draft) ?? { ...DEFAULT_PROMPT, sliders: { ...DEFAULT_PROMPT.sliders } };
  if (!raw) write(ws.dir, lib, null); // first visit: the seed is saved, so Paul can also edit the file
  return { ...lib, draft, file: fileOf(ws.dir) };
}

type Change =
  | { action: "save"; prompt: unknown }
  | { action: "remove"; id: unknown }
  | { action: "restore"; id: unknown }
  | { action: "move"; id: unknown; to: unknown }
  | { action: "add-missing-seed" }
  | { action: "draft"; draft: unknown };

// One change at a time, applied to the file as it is now (a stale page never overwrites another change).
export function changeSuno(ws: Workspace, change: Change): SunoPage {
  const raw = readRaw(ws.dir);
  const lib = cleanLibrary(raw);
  let draft = cleanSongPrompt(raw?.draft);
  const ids = () => [...lib.prompts, ...lib.removed].map((p) => p.id);
  const idOf = (v: unknown) => (typeof v === "string" ? v : "");
  switch (change.action) {
    case "save": {
      const r = (change.prompt && typeof change.prompt === "object" ? change.prompt : {}) as Record<string, unknown>;
      if (!isSunoKind(r.kind)) throw new Error("Pick what this is: a Style, an Exclude list or a Section tag.");
      const existing = lib.prompts.findIndex((p) => p.id === r.id);
      const id = existing >= 0 ? String(r.id) : newPromptId(String(r.name || r.text || "prompt"), ids());
      const p = cleanPrompt({ ...r, id });
      if (!p) throw new Error(r.kind === "tag" ? "Type the tag, e.g. [Outro – whispered]." : "Type the prompt's words.");
      if (existing >= 0) lib.prompts[existing] = p;
      else lib.prompts.push(p);
      break;
    }
    case "remove": {
      const i = lib.prompts.findIndex((p) => p.id === idOf(change.id));
      if (i < 0) throw new Error("That prompt is not in the library any more.");
      lib.removed.unshift(...lib.prompts.splice(i, 1));
      break;
    }
    case "restore": {
      const i = lib.removed.findIndex((p) => p.id === idOf(change.id));
      if (i < 0) throw new Error("That prompt is not among the removed ones.");
      lib.prompts.push(...lib.removed.splice(i, 1));
      break;
    }
    case "move": {
      const i = lib.prompts.findIndex((p) => p.id === idOf(change.id));
      const j = lib.prompts.findIndex((p) => p.id === idOf(change.to));
      if (i < 0 || j < 0) throw new Error("That prompt is not in the library any more.");
      const [p] = lib.prompts.splice(i, 1);
      lib.prompts.splice(j, 0, p);
      break;
    }
    case "add-missing-seed": {
      // The app's starting prompts that are neither in the library nor removed (e.g. added in a later version).
      const have = new Set(ids());
      lib.prompts.push(...SEED_PROMPTS.filter((p) => !have.has(p.id)).map((p) => ({ ...p })));
      break;
    }
    case "draft":
      draft = cleanSongPrompt(change.draft);
      break;
    default:
      throw new Error("Unknown change.");
  }
  write(ws.dir, lib, draft);
  return readSunoPage(ws);
}

// A song's own Suno prompt (song.json "suno"): null while none is saved.
export function songSuno(ws: Workspace, projectId: string): { prompt: SunoSongPrompt | null; hasFolder: boolean } {
  const file = songPathsById(ws, projectId).recipe;
  return { prompt: file ? readRecipe(file).suno ?? null : null, hasFolder: !!file };
}

export function setSongSuno(ws: Workspace, projectId: string, raw: unknown): { prompt: SunoSongPrompt | null; hasFolder: boolean } {
  const file = songPathsById(ws, projectId).recipe;
  if (!file) throw new Error("This song has no folder yet.");
  const recipe = readRecipe(file);
  const prompt = cleanSongPrompt(raw);
  const next = { ...recipe };
  if (prompt) next.suno = prompt;
  else delete next.suno;
  writeRecipe(file, next);
  return { prompt, hasFolder: true };
}
