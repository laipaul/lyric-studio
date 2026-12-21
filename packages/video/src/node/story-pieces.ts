// Stories & reflections: files and the website (the rules: ../story-pieces.ts).
//   a piece            WORKSPACE_DIR\stories\pieces\<slug>.json (the website's fields + coverFile, sentHash)
//   its cover          WORKSPACE_DIR\stories\pieces\<slug>\cover.<ext> (loaded on the page: Paul, 21 Dec 2026)
//   last import / send WORKSPACE_DIR\stories\pieces.json
// Import from website brings in the website's pieces that are not here yet (what is here stays: Lyric Studio is the
// master). Send to website writes every changed piece (and its new cover) to content/stories/ in ONE commit.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import { absPath, type Workspace } from "@lyric/db";

import { applyEdit, byNewest, coverSitePath, needsSend, pieceHash, pieceProblems, pieceSlug, pieceState, toSite, type LocalPiece, type PieceKind, type PieceState } from "../story-pieces";
import { githubSite } from "./bouquets";
import { github, websiteConfig } from "./website";

const DIR = path.join("stories", "pieces");
const SITE_DIR = "content/stories";
const SITE_MEDIA = "public";

type Library = { lastImport?: { at: string; summary: string }; lastSend?: { at: string; summary: string; commitUrl: string | null } };

const root = (ws: Workspace) => absPath(ws, DIR);
const fileOf = (ws: Workspace, slug: string) => path.join(root(ws), `${slug}.json`);
const readJson = <T>(file: string, fallback: T): T => {
  try {
    return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as T) : fallback;
  } catch {
    return fallback;
  }
};
const writeJson = (file: string, v: unknown) => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(v, null, 2)}\n`);
};
const libFile = (ws: Workspace) => path.join(path.dirname(root(ws)), "pieces.json");
const readLibrary = (ws: Workspace) => readJson<Library>(libFile(ws), {});
const writeLibrary = (ws: Workspace, change: Library) => writeJson(libFile(ws), { ...readLibrary(ws), ...change });

export function readPieces(ws: Workspace): LocalPiece[] {
  if (!existsSync(root(ws))) return [];
  return readdirSync(root(ws))
    .filter((f) => f.endsWith(".json"))
    .map((f) => readJson<LocalPiece | null>(path.join(root(ws), f), null))
    .filter((p): p is LocalPiece => !!p && !!p.slug && !!p.title)
    .sort(byNewest);
}
const readPiece = (ws: Workspace, slug: string) => readJson<LocalPiece | null>(fileOf(ws, slug), null);
const writePiece = (ws: Workspace, p: LocalPiece) => writeJson(fileOf(ws, p.slug), p);

// ---- the page --------------------------------------------------------------------------------------------------

export type PieceRow = LocalPiece & { state: PieceState; problems: string[]; episodes?: unknown[]; episodeCount: number; hasCover: boolean; localCover: boolean };
export type PiecesPage = { ready: boolean; pieces: PieceRow[]; lastImport: Library["lastImport"] | null; lastSend: Library["lastSend"] | null };

export function piecesPage(ws: Workspace, env: NodeJS.ProcessEnv = process.env): PiecesPage {
  const cfg = websiteConfig(env);
  const lib = readLibrary(ws);
  const pieces = readPieces(ws).map((p) => {
    const { episodes, ...rest } = p as LocalPiece & { episodes?: unknown[] };
    return { ...rest, state: pieceState(p), problems: pieceProblems(p), episodeCount: Array.isArray(episodes) ? episodes.length : 0, hasCover: !!(p.coverFile || p.reel?.cover || p.cover), localCover: hasLocalCover(ws, p) } as PieceRow;
  });
  return { ready: !!cfg.token, pieces, lastImport: lib.lastImport ?? null, lastSend: lib.lastSend ?? null };
}

// A new piece (from its title) or an edit of one (only the fields given).
export function savePiece(ws: Workspace, slug: string | null, edit: Record<string, unknown>): LocalPiece {
  if (!slug) {
    const title = String(edit.title ?? "").trim();
    if (!title) throw new Error("Give it a title first.");
    const s = pieceSlug(title);
    if (!s) throw new Error("The title needs at least one letter or number.");
    if (readPiece(ws, s)) throw new Error(`There is already a piece called "${title}".`);
    const kind = (edit.kind as PieceKind) || "reflection";
    const p = applyEdit({ slug: s, title, kind, published: false }, edit);
    writePiece(ws, p);
    return p;
  }
  const cur = readPiece(ws, slug);
  if (!cur) throw new Error("This piece is not in Lyric Studio any more: reload the page.");
  const next = applyEdit(cur, edit);
  writePiece(ws, next);
  return next;
}

// The cover Paul loads on the page: kept in the piece's folder; sent with the next Send to website.
export function saveCover(ws: Workspace, slug: string, fileName: string, bytes: Buffer): LocalPiece {
  const cur = readPiece(ws, slug);
  if (!cur) throw new Error("This piece is not in Lyric Studio any more: reload the page.");
  const ext = fileName.match(/\.(jpe?g|png|webp)$/i)?.[1]?.toLowerCase();
  if (!ext) throw new Error("A cover is a JPG, PNG or WEBP picture.");
  if (bytes.length > 12 * 1024 * 1024) throw new Error("This picture is over 12 MB: export a smaller one (about 1080 px wide is plenty).");
  const file = path.join(root(ws), slug, `cover.${ext === "jpeg" ? "jpg" : ext}`);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, bytes);
  const next = { ...cur, coverFile: file };
  writePiece(ws, next);
  return next;
}
// The cover kept in the piece's folder (also after Send, so the page shows it without waiting for the website).
function keptCover(ws: Workspace, slug: string): string | null {
  for (const ext of ["jpg", "png", "webp"]) {
    const f = path.join(root(ws), slug, `cover.${ext}`);
    if (existsSync(f)) return f;
  }
  return null;
}
export const hasLocalCover = (ws: Workspace, p: LocalPiece) => !!((p.coverFile && existsSync(p.coverFile)) || keptCover(ws, p.slug));
export function coverBytes(ws: Workspace, slug: string): { bytes: Buffer; type: string } | null {
  const p = readPiece(ws, slug);
  if (!p) return null;
  const file = p.coverFile && existsSync(p.coverFile) ? p.coverFile : keptCover(ws, slug);
  if (!file) return null;
  const ext = path.extname(file).slice(1).toLowerCase();
  return { bytes: readFileSync(file), type: ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg" };
}

// ---- the website -----------------------------------------------------------------------------------------------

function siteFor(env: NodeJS.ProcessEnv, f?: typeof fetch) {
  const cfg = websiteConfig(env);
  if (!cfg.token) throw new Error("No WEBSITE_GITHUB_TOKEN in D:\\videomaker\\.env yet (the same token as Publish and Bouquets): nothing was read or sent. Add it, then restart Lyric Studio.");
  return { site: githubSite(cfg.token, cfg.repo, cfg.branch, f), cfg };
}

export type PiecesImport = { added: string[]; summary: string };
export async function importPieces(ws: Workspace, deps: { env?: NodeJS.ProcessEnv; fetch?: typeof fetch } = {}): Promise<PiecesImport> {
  const { site } = siteFor(deps.env ?? process.env, deps.fetch);
  const added: string[] = [];
  for (const p of (await site.list(SITE_DIR)).filter((x) => x.endsWith(".json"))) {
    const b = await site.read(p);
    let json: LocalPiece;
    try {
      json = JSON.parse(b?.toString("utf8") ?? "") as LocalPiece;
    } catch {
      continue;
    }
    const slug = json.slug || path.basename(p, ".json");
    if (readPiece(ws, slug)) continue; // what is here stays
    const piece: LocalPiece = { ...json, slug, kind: json.kind ?? "series", published: json.published === true };
    writePiece(ws, { ...piece, sentHash: pieceHash(piece) });
    added.push(piece.title);
  }
  const summary = added.length ? `Brought in ${added.length} from the website: ${added.join(", ")}.` : "Nothing new on the website: every piece is already here.";
  writeLibrary(ws, { lastImport: { at: new Date().toISOString(), summary } });
  return { added, summary };
}

export type PiecesSend = { status: "sent" | "up-to-date" | "preview" | "blocked"; pieces: string[]; problems: string[]; summary: string; commitUrl: string | null };
export async function sendPieces(ws: Workspace, o: { preview?: boolean } = {}, deps: { env?: NodeJS.ProcessEnv; fetch?: typeof fetch } = {}): Promise<PiecesSend> {
  const env = deps.env ?? process.env;
  const changed = readPieces(ws).filter(needsSend);
  const problems = changed.flatMap((p) => pieceProblems(p).map((x) => `${p.title}: ${x}`));
  const names = changed.map((p) => p.title);
  if (problems.length) return { status: "blocked", pieces: names, problems, summary: `Fix these first: ${problems.join(" ")}`, commitUrl: null };
  if (!changed.length) return { status: "up-to-date", pieces: [], problems: [], summary: "The website already has every piece: nothing to send.", commitUrl: null };
  if (o.preview) return { status: "preview", pieces: names, problems: [], summary: `Would send ${names.length}: ${names.join(", ")}.`, commitUrl: null };

  const { site, cfg } = siteFor(env, deps.fetch);
  const gh = github(cfg.token!, cfg.repo, deps.fetch);
  const { head, base } = await site.tree();
  const tree: { path: string; mode: "100644"; type: "blob"; sha: string }[] = [];
  const blob = async (p: string, bytes: Buffer) => {
    const b = await gh.call<{ sha: string }>("POST", "/git/blobs", { content: bytes.toString("base64"), encoding: "base64" });
    tree.push({ path: p, mode: "100644", type: "blob", sha: b.sha });
  };
  const done: LocalPiece[] = [];
  for (const p of changed) {
    let next: LocalPiece = p;
    if (p.coverFile && existsSync(p.coverFile)) {
      const bytes = readFileSync(p.coverFile);
      const sitePath = coverSitePath(p.slug, p.coverFile, createHash("sha1").update(bytes).digest("hex"));
      await blob(`${SITE_MEDIA}${sitePath}`, bytes);
      next = { ...next, reel: { ...(next.reel ?? {}), cover: sitePath } };
      // keep a copy in the piece's folder, so Lyric Studio shows the cover without the website
      let ext = path.extname(p.coverFile).slice(1).toLowerCase();
      if (ext === "jpeg") ext = "jpg";
      const kept = path.join(root(ws), p.slug, `cover.${ext}`);
      if (path.resolve(kept) !== path.resolve(p.coverFile)) {
        for (const e of ["jpg", "png", "webp"]) rmSync(path.join(root(ws), p.slug, `cover.${e}`), { force: true });
        mkdirSync(path.dirname(kept), { recursive: true });
        writeFileSync(kept, bytes);
      }
      delete next.coverFile;
    }
    await blob(`${SITE_DIR}/${p.slug}.json`, Buffer.from(`${JSON.stringify(toSite(next), null, 2)}\n`, "utf8"));
    done.push({ ...next, sentHash: pieceHash(next) });
  }
  const newTree = await gh.call<{ sha: string }>("POST", "/git/trees", { base_tree: base, tree });
  const commit = await gh.call<{ sha: string; html_url?: string }>("POST", "/git/commits", { message: `Lyric Studio: stories & reflections (${names.join(", ")})`, tree: newTree.sha, parents: [head] });
  await gh.call("PATCH", `/git/refs/heads/${encodeURIComponent(cfg.branch)}`, { sha: commit.sha, force: false });
  for (const p of done) writePiece(ws, p);
  const commitUrl = commit.html_url ?? `https://github.com/${cfg.repo}/commit/${commit.sha}`;
  const summary = `Sent ${names.length}: ${names.join(", ")}. Live on the website in about two minutes (pieces not ticked "On the website" stay hidden).`;
  writeLibrary(ws, { lastSend: { at: new Date().toISOString(), summary, commitUrl } });
  return { status: "sent", pieces: names, problems: [], summary, commitUrl };
}
