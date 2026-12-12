// Where the workspace lives. Set WORKSPACE_DIR in the project's .env file to move it
// (for example to another drive). Relative paths are resolved from the project root.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadDotenv, parse as parseDotenv } from "dotenv";

function findRepoRoot(start: string): string {
  let dir = start;
  while (!existsSync(path.join(dir, "pnpm-workspace.yaml"))) {
    const parent = path.dirname(dir);
    if (parent === dir) throw new Error("Could not find the project root (pnpm-workspace.yaml).");
    dir = parent;
  }
  return dir;
}

export const REPO_ROOT = findRepoRoot(path.dirname(fileURLToPath(import.meta.url)));

// Values already set in the environment win over .env.
loadDotenv({ path: path.join(REPO_ROOT, ".env"), quiet: true });

// A key Paul keeps in .env, read fresh each time (12 Dec 2026): a new key works without restarting, and the .env
// value wins over an old one left in Windows' own environment variables. Falls back to the environment.
export function envKey(name: string): string | null {
  try {
    const f = path.join(REPO_ROOT, ".env");
    const v = existsSync(f) ? parseDotenv(readFileSync(f))[name]?.trim() : "";
    if (v) return v;
  } catch {
    /* the environment then */
  }
  return process.env[name]?.trim() || null;
}

export const DEFAULT_WORKSPACE_DIR = "./workspace";
export const DB_FILENAME = "studio.db";

export function resolveWorkspaceDir(value: string | undefined = process.env.WORKSPACE_DIR): string {
  const raw = value?.trim() || DEFAULT_WORKSPACE_DIR;
  return path.resolve(REPO_ROOT, raw);
}
