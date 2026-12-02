// A song's Style code (2 Dec 2026): the Midjourney --sref / mood board code kept in song.json "styleCode".
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { openWorkspace, type Workspace } from "@lyric/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { findOrCreateSongProject, readRecipe, songPathsById } from "../src/node";
import { checkRecipe, cleanStyleCode } from "../src/node/recipe";
import { setStyleCode, styleCodeOf } from "../src/node/style-code";
import { makeSong } from "./media-helpers";

describe("cleanStyleCode", () => {
  it("keeps the code on one line, trimmed", () => {
    expect(cleanStyleCode("  --sref 1234567\n --sw 150   --style raw ")).toBe("--sref 1234567 --sw 150 --style raw");
    expect(cleanStyleCode("m7290000123")).toBe("m7290000123");
  });
  it("drops empty or non-text values", () => {
    expect(cleanStyleCode("   ")).toBeNull();
    expect(cleanStyleCode(42)).toBeNull();
    expect(cleanStyleCode(null)).toBeNull();
  });
  it("caps it at 500 characters", () => {
    expect(cleanStyleCode("x".repeat(900))?.length).toBe(500);
  });
  it("a wrong value in song.json never blocks the song", () => {
    const { recipe, problems } = checkRecipe({ styleCode: 7 });
    expect(problems).toEqual([]);
    expect(recipe.styleCode).toBeUndefined();
  });
});

const root = mkdtempSync(path.join(os.tmpdir(), "lyric-stylecode-"));
const previous = process.env.WORKSPACE_DIR;
let ws: Workspace;
let id = "";

beforeAll(async () => {
  const wsDir = path.join(root, "workspace");
  process.env.WORKSPACE_DIR = wsDir;
  ws = openWorkspace(wsDir);
  const file = path.join(root, "Wedding Day.wav");
  makeSong(file, 4);
  id = (await findOrCreateSongProject(ws, file)).project.id;
});
afterAll(() => {
  ws?.close();
  if (previous === undefined) delete process.env.WORKSPACE_DIR;
  else process.env.WORKSPACE_DIR = previous;
  rmSync(root, { recursive: true, force: true });
});

describe("setStyleCode", () => {
  it("saves it in song.json and reads it back", () => {
    expect(styleCodeOf(ws, id)).toBeNull();
    expect(setStyleCode(ws, id, "--sref 1234567 --sw 150")).toBe("--sref 1234567 --sw 150");
    expect(styleCodeOf(ws, id)).toBe("--sref 1234567 --sw 150");
    const file = songPathsById(ws, id).recipe!;
    expect(JSON.parse(readFileSync(file, "utf8")).styleCode).toBe("--sref 1234567 --sw 150");
  });
  it("keeps the song's other settings and removes the code when emptied", () => {
    const file = songPathsById(ws, id).recipe!;
    const before = readRecipe(file);
    expect(setStyleCode(ws, id, "  ")).toBeNull();
    const after = readRecipe(file);
    expect(after.styleCode).toBeUndefined();
    const { styleCode: _a, ...restBefore } = before;
    expect(after).toEqual(restBefore);
  });
});
