// Bouquets (11 Dec 2026): the folders, the generation (WaveSpeed, Paul's key), the weekly collections and the website
// (import once, then "Send to website"). The pure part (shapes, prompts, cost, week builder): ../bouquets.ts.
//   WORKSPACE_DIR\bouquets\library.json            the house style references, the last import and send
//   WORKSPACE_DIR\bouquets\<slug>\bouquet.json     one card: name, meaning, flowers, colour, versions, tries
//   WORKSPACE_DIR\bouquets\<slug>\reference.<ext>  the picture it was made from (optional; a replaced one: _replaced\)
//   WORKSPACE_DIR\bouquets\<slug>\v<n>\            a version: every try <view>_t<k>.png, the chosen <view>.png, the
//                                                  website's cutouts <view>_cut.webp (810 x 910) and thumb.webp
//   WORKSPACE_DIR\bouquets\weeks\<monday>.json     a weekly collection
//   WORKSPACE_DIR\bouquets\_removed\               removed cards, with Restore (nothing is ever deleted)
// A locked version is read-only; New version copies the chosen pictures into the next one as a draft.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

import { ffmpegBin, ffprobeBin, project as projectTable, type Workspace } from "@lyric/db";

import {
  addDays, ASPECT, BOUQUET_VERSION, CUT2_SIZE, SHARPEN_USD, UPSCALE, CLIP_SECONDS, CLIPS, clipCost, clipPlanCost, clipPrompt, clipNegative, isOpeningStyle, STEP_SECONDS, clipSeconds, isClipKind, isVideoModel, VIDEO_MODELS, nextMonday, CUT_SIZE, CUTOUT, checkBouquet, checkWeek, estimate, isView, isWebView, latest, lockProblems, newestEditorial, PHOTOS, type PhotoKind, MODELS, modelsFor, PACK, promptFor, SEASONS, siteBouquet, siteSongBouquets, siteText, SITE_BOUQUETS, SITE_MEDIA, SITE_SONGS, SITE_WEEKS, slugify, status, suggestWeek, THUMB_SIZE, usable, VIEWS, WEB_VIEWS,
  type BouquetFile, type Clip, type ClipJob, type ClipSteps, type OpeningStyle, type ClipKind, type Job, type VideoModelId, type ModelChoice, type ModelId, type Season, type Try, type Version, type ViewId, type WebView, type Week,
} from "../bouquets";
import { download } from "./characters/fal";
import { cardRoot, listCards, readCardFile, songPicture } from "./characters/cards";
import { data as wsData, json as wsJson, keyFor, WAVESPEED, waveSpeedUpload } from "./animate";
import { processAlive } from "./jobs";
import { readRecipe, writeRecipe } from "./recipe";
import { songPathsById } from "./song-folder";
import { github, websiteConfig } from "./website";

const run = promisify(execFile);
export const BOUQUETS_DIR = "bouquets";
const REMOVED = "_removed";
const WEEKS = "weeks";
const BACKGROUND = "0x1c1a1c"; // the dark charcoal the pictures are painted on (and transparent ones are shown on)

export const bouquetsDir = (wsDir: string) => path.join(wsDir, BOUQUETS_DIR);
export const bouquetDir = (wsDir: string, slug: string) => path.join(bouquetsDir(wsDir), slug);
const versionDir = (wsDir: string, slug: string, n: number) => path.join(bouquetDir(wsDir, slug), `v${n}`);
const goodSlug = (slug: string) => /^[a-z0-9][a-z0-9-]{0,79}$/.test(slug) && !slug.startsWith("_");

// ---- files ------------------------------------------------------------------------------------------------------

export function readBouquet(wsDir: string, slug: string): BouquetFile {
  if (!goodSlug(slug)) throw new Error(`No bouquet "${slug}".`);
  const f = path.join(bouquetDir(wsDir, slug), "bouquet.json");
  if (!existsSync(f)) throw new Error(`No bouquet "${slug}".`);
  const b = checkBouquet(JSON.parse(readFileSync(f, "utf8")), slug);
  // A make whose process is gone (Lyric Studio was closed or restarted) is not running any more.
  if (b.job?.status === "running" && b.job.pid !== process.pid && !processAlive(b.job.pid)) b.job = { ...b.job, status: "interrupted", error: "Lyric Studio was closed while this ran: press the button again." };
  if (b.job?.status === "running" && b.job.pid === process.pid && !running.has(slug)) b.job = { ...b.job, status: "interrupted", error: "This make stopped: press the button again." };
  for (const j of b.clipJobs ?? [])
    if (j.status === "running" && ((j.pid !== process.pid && !processAlive(j.pid)) || (j.pid === process.pid && !runningClips.has(j.id)))) Object.assign(j, { status: "interrupted", error: "Lyric Studio was closed while this video was being made: press Make again (WaveSpeed may still have made it)." });
  return b;
}

function writeBouquet(wsDir: string, b: BouquetFile): void {
  const dir = bouquetDir(wsDir, b.slug);
  mkdirSync(dir, { recursive: true });
  const f = path.join(dir, "bouquet.json");
  writeFileSync(`${f}.tmp`, `${JSON.stringify({ ...b, version: BOUQUET_VERSION }, null, 2)}\n`);
  renameSync(`${f}.tmp`, f);
}
// Read, change, write: always from the file as it is now (a make writes while the page saves fields).
function change(wsDir: string, slug: string, fn: (b: BouquetFile) => void): BouquetFile {
  const b = readBouquet(wsDir, slug);
  fn(b);
  writeBouquet(wsDir, b);
  return b;
}

export type Library = { styleRefs: string[]; lastImport?: { at: string; from: string; summary: string }; lastSend?: { at: string; summary: string; commitUrl: string | null } };
export function readLibrary(wsDir: string): Library {
  try {
    const r = JSON.parse(readFileSync(path.join(bouquetsDir(wsDir), "library.json"), "utf8")) as Partial<Library>;
    return { ...r, styleRefs: Array.isArray(r.styleRefs) ? r.styleRefs.filter((s) => typeof s === "string") : [] };
  } catch {
    return { styleRefs: [] };
  }
}
function writeLibrary(wsDir: string, lib: Library): void {
  mkdirSync(bouquetsDir(wsDir), { recursive: true });
  writeFileSync(path.join(bouquetsDir(wsDir), "library.json"), `${JSON.stringify(lib, null, 2)}\n`);
}
export function setStyleRefs(wsDir: string, slugs: unknown): Library {
  const list = Array.isArray(slugs) ? slugs.filter((s): s is string => typeof s === "string" && goodSlug(s) && existsSync(bouquetDir(wsDir, s))).slice(0, 3) : [];
  const lib = { ...readLibrary(wsDir), styleRefs: list };
  writeLibrary(wsDir, lib);
  return lib;
}

// The picture of a view in a version: the website cutout when there is one, else the chosen picture.
export function viewFile(wsDir: string, slug: string, v: Version, view: ViewId): { rel: string; cut: boolean } | null {
  const dir = versionDir(wsDir, slug, v.n);
  if (isWebView(view) && existsSync(path.join(dir, `${view}_cut.webp`))) return { rel: `v${v.n}/${view}_cut.webp`, cut: true };
  if (existsSync(path.join(dir, `${view}.png`))) return { rel: `v${v.n}/${view}.png`, cut: false };
  return null;
}
const hasCut = (wsDir: string, slug: string, v: Version) => (view: WebView) => existsSync(path.join(versionDir(wsDir, slug, v.n), `${view}_cut.webp`));
export const thumbOf = (wsDir: string, b: BouquetFile): string | null => {
  for (const v of [usable(b), latest(b)]) {
    const f = viewFile(wsDir, b.slug, v, "open");
    if (f) return f.rel;
  }
  return b.reference;
};

// A path inside a bouquet's folder (the page's pictures), never outside it.
export function bouquetFilePath(wsDir: string, slug: string, rel: string): string | null {
  if (!goodSlug(slug)) return null;
  const root = bouquetDir(wsDir, slug);
  const full = path.resolve(root, rel);
  const inside = path.relative(root, full);
  if (!inside || inside.startsWith("..") || path.isAbsolute(inside) || !/\.(png|jpe?g|webp|mp4)$/i.test(full)) return null;
  return existsSync(full) ? full : null;
}

// ---- the page's data --------------------------------------------------------------------------------------------

export type BouquetSummary = Pick<BouquetFile, "slug" | "name" | "meaning" | "flowers" | "petal" | "featured" | "favourite" | "active" | "season" | "source" | "stats"> & {
  status: "locked" | "draft";
  version: number; // the version in use
  draft: number | null; // a newer draft
  thumb: string | null; // relative to the bouquet's folder
  stamp: number;
  webReady: boolean; // the three website pictures are there (it can be sent and put in a week)
  running: boolean;
  songs: { id: string; title: string }[];
  // What the newest version has beyond the website's three pictures, for the tile's badges and the filters.
  has: { opening: boolean; loop: boolean; heldClip: boolean; closeup: boolean; held: boolean };
  // The website: "on" (it has the version in use), "unsent" (locked here, not sent yet, or changed since),
  // "not-ready" (no locked version with the three pictures yet).
  website: "on" | "unsent" | "not-ready";
  sharp: boolean; // the version in use has its sharp copies (1620 x 1820)
};
export type RemovedBouquet = { folder: string; name: string; at: string };

function songsByBouquet(ws: Workspace): Map<string, { id: string; title: string }[]> {
  const map = new Map<string, { id: string; title: string }[]>();
  for (const p of ws.db.select({ id: projectTable.id, title: projectTable.title }).from(projectTable).all()) {
    let list: string[] = [];
    try {
      list = readRecipe(songPathsById(ws, p.id).recipe).bouquets ?? [];
    } catch {
      continue;
    }
    for (const s of list) map.set(s, [...(map.get(s) ?? []), p]);
  }
  return map;
}

export function listBouquets(ws: Workspace): { bouquets: BouquetSummary[]; removed: RemovedBouquet[] } {
  const dir = bouquetsDir(ws.dir);
  const songs = songsByBouquet(ws);
  const bouquets: BouquetSummary[] = [];
  for (const name of existsSync(dir) ? readdirSync(dir) : []) {
    if (!goodSlug(name) || !existsSync(path.join(dir, name, "bouquet.json"))) continue;
    let b: BouquetFile;
    try {
      b = readBouquet(ws.dir, name);
    } catch {
      continue;
    }
    const u = usable(b);
    const l = latest(b);
    bouquets.push({
      slug: b.slug, name: b.name, meaning: b.meaning, flowers: b.flowers, petal: b.petal, featured: b.featured, favourite: b.favourite, active: b.active, season: b.season, source: b.source, stats: b.stats,
      status: status(b), version: u.n, draft: l !== u ? l.n : null, thumb: thumbOf(ws.dir, b), stamp: statSync(path.join(dir, name, "bouquet.json")).mtimeMs,
      webReady: !lockProblems(u, hasCut(ws.dir, b.slug, u)).length, running: b.job?.status === "running" || (b.clipJobs ?? []).some((j) => j.status === "running"), songs: songs.get(b.slug) ?? [],
      has: {
        // A video counts when it is in use (one set aside with "Don't use this video" is kept, not counted).
        opening: l.chosenClips?.opening != null,
        loop: l.chosenClips?.loop != null,
        heldClip: l.chosenClips?.held != null,
        closeup: !!viewFile(ws.dir, b.slug, l, "closeup"),
        held: !!viewFile(ws.dir, b.slug, l, "held"),
      },
      sharp: hasSharp(ws.dir, b.slug, u),
      website: u.status !== "locked" || lockProblems(u, hasCut(ws.dir, b.slug, u)).length ? "not-ready" : (b.sentVersion ?? (b.source === "website" ? 1 : 0)) === u.n ? "on" : "unsent",
    });
  }
  bouquets.sort((a, b) => Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name));
  const rdir = path.join(dir, REMOVED);
  const removed: RemovedBouquet[] = existsSync(rdir)
    ? readdirSync(rdir).flatMap((f) => {
        try {
          const b = JSON.parse(readFileSync(path.join(rdir, f, "bouquet.json"), "utf8")) as { name?: string; removed_at?: string };
          return [{ folder: f, name: b.name ?? f, at: b.removed_at ?? "" }];
        } catch {
          return [];
        }
      })
    : [];
  return { bouquets, removed };
}

export type ComparePicture = { file: string; label: string; at: number };
export type BouquetDetail = BouquetFile & {
  shownVersion: number;
  compare: ComparePicture[]; // pictures from anywhere, to look at side by side (compare\)
  sharp: Partial<Record<WebView, string>>; // the shown version's sharp copies (<view>_cut2x.webp), relative
  viewFiles: Partial<Record<ViewId, { rel: string; cut: boolean }>>;
  lockProblems: string[];
  songs: { id: string; title: string }[];
  characters: { id: string; name: string; picture: string }[]; // locked characters, for "Held by the bride"
  estimates: { pack: ReturnType<typeof estimate>; one: Record<ModelChoice, number> };
  keyReady: boolean;
  styleRefs: string[];
};

export function bouquetDetail(ws: Workspace, slug: string, n?: number | null, env: NodeJS.ProcessEnv = process.env): BouquetDetail {
  const b = readBouquet(ws.dir, slug);
  const v = (n && b.versions.find((x) => x.n === n)) || latest(b);
  const viewFiles: BouquetDetail["viewFiles"] = {};
  for (const x of VIEWS) {
    const f = viewFile(ws.dir, slug, v, x.id);
    if (f) viewFiles[x.id] = f;
  }
  let characters: BouquetDetail["characters"] = [];
  try {
    characters = listCards(ws)
      .filter((c) => c.kind === "character" && c.status === "locked")
      .map((c) => ({ id: c.id, name: c.name, picture: c.thumbnail }));
  } catch {
    // no characters yet
  }
  return {
    ...b,
    shownVersion: v.n,
    compare: listCompare(ws.dir, slug),
    sharp: Object.fromEntries(WEB_VIEWS.filter((view) => existsSync(path.join(versionDir(ws.dir, slug, v.n), `${view}_cut2x.webp`))).map((view) => [view, `v${v.n}/${view}_cut2x.webp`])),
    viewFiles,
    lockProblems: lockProblems(v, hasCut(ws.dir, slug, v)),
    songs: songsByBouquet(ws).get(slug) ?? [],
    characters,
    estimates: { pack: estimate(PACK, "auto", b.featured), one: { auto: estimate(["open"], "auto", b.featured).usd, pro: estimate(["open"], "pro", b.featured).usd, flash: estimate(["open"], "flash", b.featured).usd, both: estimate(["open"], "both", b.featured).usd } },
    keyReady: !!env.LYRIC_GENERATE_STUB || !!keyFor("wavespeed", env),
    styleRefs: readLibrary(ws.dir).styleRefs,
  };
}

// ---- create, change, remove -------------------------------------------------------------------------------------

const PICTURE = /\.(jpe?g|png|webp)$/i;

export function createBouquet(wsDir: string, o: { name: unknown; meaning?: unknown; flowers?: unknown; petal?: unknown; picture?: Buffer | null; fileName?: string }): BouquetFile {
  const name = String(o.name ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (!name) throw new Error("Give the bouquet a name.");
  let slug = slugify(name) || "bouquet";
  for (let i = 2; existsSync(bouquetDir(wsDir, slug)) || existsSync(path.join(bouquetsDir(wsDir), REMOVED, slug)); i++) slug = `${slugify(name)}-${i}`;
  const now = new Date().toISOString();
  const b = checkBouquet({ slug, name, meaning: o.meaning, flowers: o.flowers, petal: o.petal, created_at: now, versions: [{ n: 1, status: "draft", created_at: now, tries: [], chosen: {} }] }, slug);
  mkdirSync(versionDir(wsDir, slug, 1), { recursive: true });
  if (o.picture?.length) {
    const ext = (path.extname(o.fileName ?? "").toLowerCase().match(PICTURE)?.[0] ?? ".jpg").replace(".jpeg", ".jpg");
    writeFileSync(path.join(bouquetDir(wsDir, slug), `reference${ext}`), o.picture);
    b.reference = `reference${ext}`;
  }
  if (!b.flowers && !b.reference) b.flowers = name;
  writeBouquet(wsDir, b);
  return b;
}

export type BouquetPatch = { name?: unknown; meaning?: unknown; flowers?: unknown; petal?: unknown; featured?: unknown; favourite?: unknown; active?: unknown; season?: unknown };
export function updateBouquet(wsDir: string, slug: string, p: BouquetPatch): BouquetFile {
  return change(wsDir, slug, (b) => {
    const next = checkBouquet({ ...b, ...Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined)) }, slug);
    if (p.name !== undefined && !next.name.trim()) throw new Error("A bouquet needs a name.");
    if (p.season !== undefined && !SEASONS.includes(p.season as Season)) throw new Error("Unknown season.");
    Object.assign(b, { name: next.name, meaning: next.meaning, flowers: next.flowers, petal: next.petal, featured: next.featured, favourite: next.favourite, active: next.active, season: next.season });
  });
}

export function setReference(wsDir: string, slug: string, picture: Buffer, fileName: string): BouquetFile {
  if (!PICTURE.test(fileName) || !picture.length) throw new Error("Choose a picture (JPG, PNG or WebP).");
  return change(wsDir, slug, (b) => {
    const dir = bouquetDir(wsDir, slug);
    if (b.reference && existsSync(path.join(dir, b.reference))) {
      const keep = path.join(dir, "_replaced", new Date().toISOString().replace(/[:.]/g, "-"));
      mkdirSync(keep, { recursive: true });
      renameSync(path.join(dir, b.reference), path.join(keep, b.reference));
    }
    const ext = (path.extname(fileName).toLowerCase()).replace(".jpeg", ".jpg");
    writeFileSync(path.join(dir, `reference${ext}`), picture);
    b.reference = `reference${ext}`;
  });
}

export function removeBouquet(wsDir: string, slug: string): void {
  const b = readBouquet(wsDir, slug);
  if (b.job?.status === "running") throw new Error("Wait until the make has finished.");
  const to = path.join(bouquetsDir(wsDir), REMOVED, `${slug} ${new Date().toISOString().replace(/[:.]/g, "-")}`);
  mkdirSync(path.dirname(to), { recursive: true });
  writeBouquet(wsDir, { ...b, removed_at: new Date().toISOString() } as BouquetFile);
  renameSync(bouquetDir(wsDir, slug), to);
}
export function restoreBouquet(wsDir: string, folder: string): string {
  const from = path.join(bouquetsDir(wsDir), REMOVED, path.basename(folder));
  if (!existsSync(path.join(from, "bouquet.json"))) throw new Error("That removed bouquet is not there any more.");
  const slug = checkBouquet(JSON.parse(readFileSync(path.join(from, "bouquet.json"), "utf8"))).slug;
  if (existsSync(bouquetDir(wsDir, slug))) throw new Error(`A bouquet "${slug}" is already there.`);
  renameSync(from, bouquetDir(wsDir, slug));
  return slug;
}

// ---- versions ---------------------------------------------------------------------------------------------------

export function lockBouquet(wsDir: string, slug: string): BouquetFile {
  return change(wsDir, slug, (b) => {
    const v = latest(b);
    if (v.status === "locked") throw new Error(`v${v.n} is already locked.`);
    const problems = lockProblems(v, hasCut(wsDir, slug, v));
    if (problems.length) throw new Error(`Not yet: ${problems.join(", ")}.`);
    v.status = "locked";
    v.locked_at = new Date().toISOString();
  });
}

// A new draft: the chosen pictures of the newest version are copied in, so only what is made again changes.
export function newVersion(wsDir: string, slug: string): BouquetFile {
  return change(wsDir, slug, (b) => {
    const from = latest(b);
    if (from.status !== "locked") throw new Error(`v${from.n} is still a draft: change it, or lock it first.`);
    const n = from.n + 1;
    const src = versionDir(wsDir, slug, from.n);
    const dst = versionDir(wsDir, slug, n);
    mkdirSync(dst, { recursive: true });
    const tries: Try[] = [];
    const chosen: Version["chosen"] = {};
    for (const view of VIEWS.map((x) => x.id)) {
      const k = from.chosen[view];
      const t = from.tries.find((x) => x.view === view && x.k === k);
      if (!t) continue;
      for (const f of [t.file, `${view}.png`, `${view}_cut.webp`, `${view}_cut2x.webp`]) if (existsSync(path.join(src, f))) copyFileSync(path.join(src, f), path.join(dst, f));
      tries.push({ ...t, k: 1 });
      chosen[view] = 1;
    }
    if (existsSync(path.join(src, "thumb.webp"))) copyFileSync(path.join(src, "thumb.webp"), path.join(dst, "thumb.webp"));
    b.versions.push({ n, status: "draft", created_at: new Date().toISOString(), tries, chosen });
  });
}

// ---- pictures (FFmpeg) ------------------------------------------------------------------------------------------

// A picture as the models get it: on the dark charcoal (a transparent cutout would read as black or white), JPEG.
async function onCharcoal(src: string, dest: string): Promise<string> {
  await run(ffmpegBin(), ["-v", "error", "-y", "-f", "lavfi", "-i", `color=c=${BACKGROUND}:s=16x16`, "-i", src, "-filter_complex", "[0][1]scale2ref=w=iw:h=ih[bg][img];[bg][img]overlay=format=auto,format=yuv420p", "-frames:v", "1", "-q:v", "2", dest], { windowsHide: true });
  return dest;
}

// The bounding box of what is not transparent (alpha > 16), found on a small copy.
async function alphaBox(src: string): Promise<{ x: number; y: number; w: number; h: number; iw: number; ih: number }> {
  const { stdout } = await run(ffmpegBin(), ["-v", "error", "-i", src, "-vf", "scale=200:-2:flags=area,format=rgba", "-f", "rawvideo", "-"], { encoding: "buffer", maxBuffer: 64 * 1024 * 1024, windowsHide: true });
  const probe = await run(ffprobeBin(), ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", src], { windowsHide: true }).catch(() => null);
  const buf = stdout as unknown as Buffer;
  const sw = 200;
  const sh = Math.floor(buf.length / 4 / sw);
  let [x0, y0, x1, y1] = [sw, sh, -1, -1];
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) if (buf[(y * sw + x) * 4 + 3] > 16) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  const [iw, ih] = probe ? String(probe.stdout).trim().split(",").map(Number) : [sw, sh];
  if (x1 < 0) return { x: 0, y: 0, w: iw, h: ih, iw, ih };
  const k = iw / sw;
  const x = Math.max(0, Math.floor(x0 * k) - 4);
  const y = Math.max(0, Math.floor(y0 * (ih / sh)) - 4);
  return { x, y, w: Math.min(iw - x, Math.ceil((x1 - x0 + 1) * k) + 8), h: Math.min(ih - y, Math.ceil((y1 - y0 + 1) * (ih / sh)) + 8), iw, ih };
}

// The website's picture: the cutout cropped to the bouquet, fitted into 810 x 910 (a small margin), centred, WebP
// with transparency; and for the open bouquet its 240 x 270 thumb.
export async function webCut(cutoutPng: string, dest: string, size = CUT_SIZE): Promise<void> {
  const b = await alphaBox(cutoutPng);
  const m = Math.round(size.width * 0.03);
  const vf = `crop=${b.w}:${b.h}:${b.x}:${b.y},scale=${size.width - 2 * m}:${size.height - 2 * m}:force_original_aspect_ratio=decrease:flags=lanczos,format=rgba,pad=${size.width}:${size.height}:(ow-iw)/2:(oh-ih)/2:color=0x00000000`;
  await run(ffmpegBin(), ["-v", "error", "-y", "-i", cutoutPng, "-vf", vf, "-c:v", "libwebp", "-quality", "86", "-pix_fmt", "yuva420p", dest], { windowsHide: true });
}
// Any picture to a website cutout (a picture to compare shown on the card): background removed, fitted to 810 x 910.
export async function webCutFrom(src: string, dest: string, painter: Painter): Promise<void> {
  const tmp = mkdtempSync(path.join(os.tmpdir(), "lyric-bouquet-cut-"));
  try {
    const cut = path.join(tmp, "cut.png");
    await painter.cutout(await onCharcoal(src, path.join(tmp, "in.jpg")), cut);
    await webCut(cut, dest);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
// The site's photographs (close-up and lifestyle) of a locked version: made from the newest editorial picture painted
// AFTER that version's painted open picture (open.png; sharp copies rewrite the cut-out, so it is not the date; an older one shows other flowers, so it is never sent), cached in the version's
// folder as <kind>.webp and <kind>@2x.webp, remade when the editorial picture is newer.
export async function sitePhotos(wsDir: string, slug: string, n: number): Promise<Partial<Record<PhotoKind, { x1: string; x2: string }>>> {
  const dir = versionDir(wsDir, slug, n);
  const ed = path.join(bouquetDir(wsDir, slug), "editorial");
  const painted = path.join(dir, "open.png"), cut = path.join(dir, "open_cut.webp");
  const base = existsSync(painted) ? painted : cut;
  if (!existsSync(ed) || !existsSync(base)) return {};
  const after = statSync(base).mtimeMs;
  const files = readdirSync(ed).map((name) => ({ name, mtime: statSync(path.join(ed, name)).mtimeMs }));
  const out: Partial<Record<PhotoKind, { x1: string; x2: string }>> = {};
  for (const kind of Object.keys(PHOTOS) as PhotoKind[]) {
    const src = newestEditorial(files, kind);
    if (!src || src.mtime < after) continue;
    const x1 = path.join(dir, `${kind}.webp`), x2 = path.join(dir, `${kind}@2x.webp`);
    const { width, height } = PHOTOS[kind];
    for (const [dest, k] of [[x1, 1], [x2, 2]] as const) {
      if (existsSync(dest) && statSync(dest).mtimeMs >= src.mtime) continue;
      const vf = `scale=${width * k}:${height * k}:force_original_aspect_ratio=increase:flags=lanczos,crop=${width * k}:${height * k}`;
      await run(ffmpegBin(), ["-v", "error", "-y", "-i", path.join(ed, src.name), "-vf", vf, "-c:v", "libwebp", "-quality", k === 1 ? "82" : "78", dest], { windowsHide: true });
    }
    out[kind] = { x1, x2 };
  }
  return out;
}
async function thumb(cutWebp: string, dest: string): Promise<void> {
  await run(ffmpegBin(), ["-v", "error", "-y", "-i", cutWebp, "-vf", `scale=${THUMB_SIZE.width}:${THUMB_SIZE.height}:flags=lanczos,format=rgba`, "-c:v", "libwebp", "-quality", "84", "-pix_fmt", "yuva420p", dest], { windowsHide: true });
}

// ---- generation -------------------------------------------------------------------------------------------------

// Who paints and cuts out: WaveSpeed (Paul's key), or the stand-in for tests and the cloud (LYRIC_GENERATE_STUB).
export type Painter = {
  paint: (model: ModelId, prompt: string, images: string[], aspect: string, dest: string) => Promise<{ requestId?: string }>;
  cutout: (src: string, dest: string) => Promise<void>;
  // A video from a first (and a last) frame; the raw answer is written to dest (an MP4, maybe with sound).
  // extra.keyframes: pictures the video passes through on the way (Kling 4.0 only); extra.negative: what must not happen.
  animate: (model: VideoModelId, prompt: string, first: string, last: string | null, seconds: number, dest: string, extra?: { negative?: string | null; keyframes?: string[] }) => Promise<{ requestId?: string }>;
  upscale: (src: string, dest: string) => Promise<void>; // to about 4K, the same picture with more detail
};

export function waveSpeedPainter(key: string, f: typeof fetch = (...a) => globalThis.fetch(...a), sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))): Painter {
  const auth = { Authorization: `Bearer ${key}` };
  const submitAndWait = async (model: string, body: Record<string, unknown>, dest: string, waitMs = 6 * 60_000) => {
    const b = wsData(await wsJson(await f(`${WAVESPEED}/${model}`, { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify(body) }), "WaveSpeed"));
    const id = b.id;
    if (typeof id !== "string") throw new Error("WaveSpeed: no request id in the answer");
    const t0 = Date.now();
    for (;;) {
      await sleep(2000);
      if (Date.now() - t0 > waitMs) throw new Error(`WaveSpeed: no answer within ${Math.round(waitMs / 60_000)} minutes`);
      const r = await f(`${WAVESPEED}/predictions/${encodeURIComponent(id)}/result`, { headers: auth });
      if (r.status === 429 || r.status >= 500) continue;
      const p = wsData(await wsJson(r, "WaveSpeed"));
      const s = String(p.status ?? "");
      if (s === "completed") {
        const url = (p.outputs as unknown[] | undefined)?.find((x): x is string => typeof x === "string");
        if (!url) throw new Error("WaveSpeed finished without a picture");
        await download(url, dest, writeFileSync, undefined, f);
        return { requestId: id };
      }
      if (["failed", "cancelled", "timeout", "deleted"].includes(s)) throw new Error(`WaveSpeed: ${String(p.error || s)}`);
    }
  };
  return {
    paint: async (model, prompt, images, aspect, dest) => {
      const urls: string[] = [];
      for (const i of images) urls.push(await waveSpeedUpload(key, i, f));
      const m = MODELS[model];
      return submitAndWait(m.path, { prompt, images: urls, aspect_ratio: aspect, resolution: m.resolution, output_format: "png" }, dest);
    },
    cutout: async (src, dest) => {
      const url = await waveSpeedUpload(key, src, f);
      await submitAndWait(CUTOUT.path, { image: url }, dest);
    },
    upscale: async (src, dest) => {
      const url = await waveSpeedUpload(key, src, f);
      await submitAndWait(UPSCALE.path, { image: url, target_resolution: "4k", output_format: "png" }, dest);
    },
    animate: async (model, prompt, first, last, seconds, dest, extra = {}) => {
      const image = await waveSpeedUpload(key, first, f);
      const lastUrl = last ? (last === first ? image : await waveSpeedUpload(key, last, f)) : null;
      const m = VIDEO_MODELS[model];
      const body: Record<string, unknown> = { prompt, image, ...(lastUrl ? { last_image: lastUrl } : {}), duration: seconds, resolution: "720p" };
      if (model === "kling" && extra.keyframes?.length) body.keyframes = await Promise.all(extra.keyframes.map((k) => waveSpeedUpload(key, k, f)));
      if (model === "veo") Object.assign(body, { aspect_ratio: "9:16", generate_audio: false, ...(extra.negative ? { negative_prompt: extra.negative } : {}) });
      else if (model !== "kling") Object.assign(body, { generate_audio: false, output_format: "mp4" });
      return submitAndWait(m.path, body, dest, 20 * 60_000);
    },
  };
}

// The stand-in: the first picture (or a soft bouquet shape) tinted, on charcoal; the cutout keys the charcoal out.
export function stubPainter(): Painter {
  return {
    paint: async (model, _prompt, images, aspect, dest) => {
      const [w, h] = aspect === "9:16" ? [576, 1024] : aspect === "1:1" ? [800, 800] : [800, 1000];
      const tint = model === "pro" ? "0.06" : "-0.06";
      if (images[0]) await run(ffmpegBin(), ["-v", "error", "-y", "-i", images[0], "-vf", `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=${BACKGROUND},eq=brightness=${tint}`, "-frames:v", "1", dest], { windowsHide: true });
      else await run(ffmpegBin(), ["-v", "error", "-y", "-f", "lavfi", "-i", `color=c=${BACKGROUND}:s=${w}x${h}`, "-vf", `drawbox=x=${w / 4}:y=${h / 5}:w=${w / 2}:h=${h / 2}:color=0xf0e6d8:t=fill`, "-frames:v", "1", dest], { windowsHide: true });
      return { requestId: `stub-${Date.now()}` };
    },
    cutout: async (src, dest) => {
      await run(ffmpegBin(), ["-v", "error", "-y", "-i", src, "-vf", `format=rgba,colorkey=${BACKGROUND}:0.12:0.05`, "-frames:v", "1", dest], { windowsHide: true });
    },
    upscale: async (src, dest) => {
      await run(ffmpegBin(), ["-v", "error", "-y", "-i", src, "-vf", "scale=iw*3:ih*3:flags=lanczos", "-frames:v", "1", dest], { windowsHide: true });
    },
    // The first frame fading into the last, with a slow zoom: enough to test the pages.
    animate: async (_model, _prompt, first, last, seconds, dest) => {
      const fit = "scale=640:800:force_original_aspect_ratio=decrease,pad=640:800:(ow-iw)/2:(oh-ih)/2:color=" + BACKGROUND + ",setsar=1,fps=30,format=yuv420p";
      const d = Math.min(2, seconds / 2);
      await run(ffmpegBin(), ["-v", "error", "-y", "-loop", "1", "-t", String(seconds), "-i", first, "-loop", "1", "-t", String(seconds), "-i", last ?? first, "-filter_complex", `[0]${fit}[a];[1]${fit}[b];[a][b]xfade=transition=fade:duration=${d}:offset=${seconds / 2 - d / 2},trim=0:${seconds}[v]`, "-map", "[v]", "-c:v", "libx264", "-preset", "veryfast", "-crf", "28", dest], { windowsHide: true });
      return { requestId: `stub-${Date.now()}` };
    },
  };
}

export function painterFor(env: NodeJS.ProcessEnv = process.env): Painter {
  if (env.LYRIC_GENERATE_STUB) return stubPainter();
  const key = keyFor("wavespeed", env);
  if (!key) throw new Error("No WAVESPEED_API_KEY in .env: add a line WAVESPEED_API_KEY=<your key from wavespeed.ai → API keys> to D:\\videomaker\\.env, then restart Lyric Studio.");
  return waveSpeedPainter(key);
}

const running = new Set<string>(); // bouquets with a make in this process
const runningClips = new Set<string>(); // videos being made in this process (ClipJob ids)

export type MakeOptions = { views: ViewId[]; model?: ModelChoice; heldBy?: string | null; capUsd?: number; styleRefs?: boolean }; // styleRefs false: no house reference bouquets sent

// Checks a press of Make and records the job; returns the estimate (the caller starts runMake without waiting).
export function startMake(ws: Workspace, slug: string, o: MakeOptions, env: NodeJS.ProcessEnv = process.env): { estimate: ReturnType<typeof estimate>; views: ViewId[] } {
  const b = readBouquet(ws.dir, slug);
  if (b.job?.status === "running") throw new Error("A make is already running for this bouquet.");
  const v = latest(b);
  const views = VIEWS.map((x) => x.id).filter((id) => o.views.includes(id));
  // The Reels pictures (close-up, held by the bride) are not part of Lock: a locked version can still get them
  // (11 Dec 2026, Paul: "the held by the bride is not clickable").
  if (v.status === "locked" && views.some(isWebView)) throw new Error(`v${v.n} is locked: press New version to change its website pictures.`);
  if (!views.length) throw new Error("Choose what to make.");
  if (!views.includes("open") && views.some((x) => x !== "open") && !viewFile(ws.dir, slug, v, "open")) throw new Error("Make the open bouquet first: the other pictures are made from it.");
  if (views.includes("held") && !o.heldBy) throw new Error("Choose who holds the bouquet (a locked character).");
  const model = o.model ?? "auto";
  if (!["auto", "pro", "flash", "both"].includes(model)) throw new Error("Unknown model.");
  if (!env.LYRIC_GENERATE_STUB) painterFor(env); // no key: the plain-words message, nothing recorded
  const e = estimate(views, model, b.featured);
  const cap = Number(o.capUsd ?? 3);
  if (e.usd > cap) throw new Error(`This costs about $${e.usd.toFixed(2)}, above your cap of $${cap.toFixed(2)}. Nothing was sent.`);
  running.add(slug);
  change(ws.dir, slug, (x) => {
    x.job = { status: "running", label: views.map((id) => VIEWS.find((y) => y.id === id)!.label).join(", "), current: "Starting", started_at: new Date().toISOString(), usd: 0, pid: process.pid };
    if (o.heldBy) x.heldBy = o.heldBy;
  });
  return { estimate: e, views };
}

// Paints each view (open first, the others from the chosen open), with one or both models, chooses the try made
// with the bouquet's own model, and cuts out the website's three pictures. Every try is kept.
export async function runMake(wsDir: string, slug: string, o: MakeOptions & { views: ViewId[] }, deps: { painter?: Painter; character?: { name: string; picture: string } | null; env?: NodeJS.ProcessEnv } = {}): Promise<void> {
  const env = deps.env ?? process.env;
  const tmp = mkdtempSync(path.join(os.tmpdir(), "lyric-bouquet-"));
  let spent = 0;
  const say = (current: string) => change(wsDir, slug, (b) => b.job && (b.job.current = current, b.job.usd = Math.round(spent * 1000) / 1000));
  try {
    const painter = deps.painter ?? painterFor(env);
    const b0 = readBouquet(wsDir, slug);
    const n = latest(b0).n;
    const dir = versionDir(wsDir, slug, n);
    mkdirSync(dir, { recursive: true });
    const models = modelsFor(o.model ?? "auto", b0.featured);
    const own = modelsFor("auto", b0.featured)[0];
    const lib = readLibrary(wsDir);
    for (const view of o.views) {
      const b = readBouquet(wsDir, slug);
      const v = latest(b);
      // The pictures sent with the prompt.
      const images: string[] = [];
      if (view === "open") {
        if (b.reference && existsSync(path.join(bouquetDir(wsDir, slug), b.reference))) images.push(await onCharcoal(path.join(bouquetDir(wsDir, slug), b.reference), path.join(tmp, "reference.jpg")));
        for (const ref of (o.styleRefs === false ? [] : lib.styleRefs).filter((s) => s !== slug).slice(0, 2)) {
          try {
            const rb = readBouquet(wsDir, ref);
            const f = viewFile(wsDir, ref, usable(rb), "open");
            if (f) images.push(await onCharcoal(path.join(bouquetDir(wsDir, ref), f.rel), path.join(tmp, `style-${ref}.jpg`)));
          } catch {
            // a style reference that is gone is skipped
          }
        }
      } else {
        const f = viewFile(wsDir, slug, v, "open");
        if (!f) throw new Error("The open bouquet is missing.");
        const openPng = path.join(dir, "open.png");
        images.push(existsSync(openPng) ? await onCharcoal(openPng, path.join(tmp, "open.jpg")) : await onCharcoal(path.join(bouquetDir(wsDir, slug), f.rel), path.join(tmp, "open.jpg")));
        if (view === "held") {
          if (!deps.character) throw new Error("The character who holds the bouquet is missing.");
          images.push(await onCharcoal(deps.character.picture, path.join(tmp, "character.jpg")));
        }
      }
      const prompt = promptFor(view, b, { hasReference: !!b.reference, heldByName: deps.character?.name });
      const made: Try[] = [];
      for (const model of models) {
        say(`${VIEWS.find((x) => x.id === view)!.label} · ${MODELS[model].label}`);
        const k = Math.max(0, ...readBouquet(wsDir, slug).versions.find((x) => x.n === n)!.tries.filter((t) => t.view === view).map((t) => t.k)) + 1;
        const file = `${view}_t${k}.png`;
        const r = await painter.paint(model, prompt, images, ASPECT[view], path.join(dir, file));
        spent += MODELS[model].usd;
        const t: Try = { view, k, model, file, at: new Date().toISOString(), usd: MODELS[model].usd, requestId: r.requestId, prompt, ...(view === "held" && o.heldBy ? { heldBy: o.heldBy } : {}) };
        made.push(t);
        change(wsDir, slug, (x) => latest(x).tries.push(t));
      }
      const pick = made.find((t) => t.model === own) ?? made[0];
      await choose(wsDir, slug, view, pick.k, painter, (usd) => (spent += usd), say);
    }
    change(wsDir, slug, (b) => b.job && Object.assign(b.job, { status: "done", current: "Done", finished_at: new Date().toISOString(), usd: Math.round(spent * 1000) / 1000 }));
  } catch (error) {
    change(wsDir, slug, (b) => b.job && Object.assign(b.job, { status: "failed", error: (error as Error).message.slice(0, 400), finished_at: new Date().toISOString(), usd: Math.round(spent * 1000) / 1000 }));
  } finally {
    running.delete(slug);
    rmSync(tmp, { recursive: true, force: true });
  }
}

// Chooses a try: copied to <view>.png; for the website's three it is cut out (and the open one's thumb made).
async function choose(wsDir: string, slug: string, view: ViewId, k: number, painter: Painter, spend: (usd: number) => void, say: (s: string) => void): Promise<void> {
  const b = readBouquet(wsDir, slug);
  const v = latest(b);
  const t = v.tries.find((x) => x.view === view && x.k === k);
  if (!t) throw new Error("That picture is not there any more.");
  const dir = versionDir(wsDir, slug, v.n);
  if (existsSync(path.join(dir, `${view}_cut2x.webp`))) keepAside(dir, `${view}_cut2x.webp`); // the sharp copy of the one before
  if (!t.file.endsWith("_cut.webp")) copyFileSync(path.join(dir, t.file), path.join(dir, `${view}.png`));
  if (isWebView(view) && !t.file.endsWith("_cut.webp")) {
    say(`${VIEWS.find((x) => x.id === view)!.label} · cutout`);
    const cut = path.join(dir, `${view}_cutout.png`);
    await painter.cutout(path.join(dir, `${view}.png`), cut);
    spend(CUTOUT.usd);
    await webCut(cut, path.join(dir, `${view}_cut.webp`));
    rmSync(cut, { force: true });
  } else if (isWebView(view)) copyFileSync(path.join(dir, t.file), path.join(dir, `${view}_cut.webp`));
  if (view === "open" && existsSync(path.join(dir, "open_cut.webp"))) await thumb(path.join(dir, "open_cut.webp"), path.join(dir, "thumb.webp"));
  change(wsDir, slug, (x) => (latest(x).chosen[view] = k));
}

// ---- the Tasks menu ------------------------------------------------------------------------------------------------
// Each bouquet's job (pictures, videos, sharp copies) while it runs, and once finished until "Clear finished".
export type BouquetTask = { id: string; slug: string; name: string; label: string; current: string; status: Job["status"]; usd: number; error?: string; started_at: string; finished_at?: string };
export function listBouquetJobs(wsDir: string): BouquetTask[] {
  const dir = bouquetsDir(wsDir);
  const out: BouquetTask[] = [];
  for (const name of existsSync(dir) ? readdirSync(dir) : []) {
    if (!goodSlug(name) || !existsSync(path.join(dir, name, "bouquet.json"))) continue;
    try {
      const b = readBouquet(wsDir, name);
      for (const j of [...(b.job ? [b.job] : []), ...(b.clipJobs ?? [])]) {
        if (j.cleared) continue;
        out.push({ id: `bouquet-${b.slug}-${"id" in j ? j.id : j.started_at}`, slug: b.slug, name: b.name, label: j.label, current: j.current, status: j.status, usd: j.usd, ...(j.error ? { error: j.error } : {}), started_at: j.started_at, ...(j.finished_at ? { finished_at: j.finished_at } : {}) });
      }
    } catch {
      // a bouquet.json that does not read is left out
    }
  }
  return out.sort((a, b) => b.started_at.localeCompare(a.started_at)).slice(0, 20);
}
export function clearFinishedBouquetJobs(wsDir: string): number {
  let n = 0;
  for (const slug of new Set(listBouquetJobs(wsDir).filter((t) => t.status !== "running").map((t) => t.slug)))
    change(wsDir, slug, (b) => {
      for (const j of [...(b.job ? [b.job] : []), ...(b.clipJobs ?? [])])
        if (j.status !== "running" && !j.cleared) {
          j.cleared = true;
          n++;
        }
    });
  return n;
}

// ---- sharp copies ------------------------------------------------------------------------------------------------
// A file replaced in a version folder goes to v<n>\_replaced\<time>\ (nothing is deleted).
function keepAside(dir: string, file: string): void {
  const to = path.join(dir, "_replaced", new Date().toISOString().replace(/[:.]/g, "-"));
  mkdirSync(to, { recursive: true });
  renameSync(path.join(dir, file), path.join(to, file));
}

// The website's three pictures again from an upscaled source: <view>_cut2x.webp (1620 x 1820) for sharp phone screens,
// and the 810 x 910 one remade from it (crisper; the old one kept aside). The source: the painted picture when there
// is one (Nano Banana Pro 2K, Nano Banana 2 1K), else the website's cutout on charcoal. The look does not change.
export function hasSharp(wsDir: string, slug: string, v: Version): boolean {
  return WEB_VIEWS.every((view) => existsSync(path.join(versionDir(wsDir, slug, v.n), `${view}_cut2x.webp`)));
}
export function startSharpen(wsDir: string, slug: string, env: NodeJS.ProcessEnv = process.env): void {
  const b = readBouquet(wsDir, slug);
  if (b.job?.status === "running") throw new Error("A make is already running for this bouquet.");
  const v = usable(b);
  if (!WEB_VIEWS.every((view) => viewFile(wsDir, slug, v, view))) throw new Error("The three website pictures are not all there yet.");
  if (!env.LYRIC_GENERATE_STUB) painterFor(env);
  running.add(slug);
  change(wsDir, slug, (x) => (x.job = { status: "running", label: `Sharp copies (v${v.n})`, current: "Starting", started_at: new Date().toISOString(), usd: 0, pid: process.pid }));
}
export async function runSharpen(wsDir: string, slug: string, deps: { painter?: Painter; env?: NodeJS.ProcessEnv } = {}): Promise<void> {
  const tmp = mkdtempSync(path.join(os.tmpdir(), "lyric-bouquet-sharp-"));
  let spent = 0;
  try {
    const painter = deps.painter ?? painterFor(deps.env ?? process.env);
    const b = readBouquet(wsDir, slug);
    const v = usable(b);
    const dir = versionDir(wsDir, slug, v.n);
    // The three pictures at the same time (each takes a few minutes, mostly waiting for WaveSpeed).
    change(wsDir, slug, (x) => x.job && (x.job.current = "Wrapped, half-open and open: upscale and cutout"));
    await Promise.all(WEB_VIEWS.map(async (view) => {
      const png = path.join(dir, `${view}.png`);
      const src = await onCharcoal(existsSync(png) ? png : path.join(dir, `${view}_cut.webp`), path.join(tmp, `${view}.jpg`));
      const big = path.join(tmp, `${view}-4k.png`);
      await painter.upscale(src, big);
      spent += UPSCALE.usd;
      const big916 = path.join(tmp, `${view}-4k.jpg`);
      await run(ffmpegBin(), ["-v", "error", "-y", "-i", big, "-frames:v", "1", "-q:v", "1", big916], { windowsHide: true });
      const cut = path.join(tmp, `${view}-cut.png`);
      await painter.cutout(big916, cut);
      spent += CUTOUT.usd;
      await webCut(cut, path.join(dir, `${view}_cut2x.webp`), CUT2_SIZE);
      if (existsSync(path.join(dir, `${view}_cut.webp`))) keepAside(dir, `${view}_cut.webp`);
      await webCut(cut, path.join(dir, `${view}_cut.webp`));
      if (view === "open") await thumb(path.join(dir, "open_cut.webp"), path.join(dir, "thumb.webp"));
    }));
    change(wsDir, slug, (x) => {
      if (x.sentVersion === v.n) delete x.sentVersion; // the website has the older pictures: Send to website again
      if (x.job) Object.assign(x.job, { status: "done", current: "Done", finished_at: new Date().toISOString(), usd: Math.round(spent * 1000) / 1000 });
    });
  } catch (error) {
    change(wsDir, slug, (b) => b.job && Object.assign(b.job, { status: "failed", error: (error as Error).message.slice(0, 400), finished_at: new Date().toISOString(), usd: spent }));
  } finally {
    running.delete(slug);
    rmSync(tmp, { recursive: true, force: true });
  }
}
// Every bouquet whose version in use has no sharp copies yet, one after another (the list page shows each running).
let sharpeningAll = false;
export const SHARPEN_AT_ONCE = 4;
export const isSharpeningAll = () => sharpeningAll;
export function sharpenAllPlan(ws: Workspace): { slugs: string[]; usd: number } {
  const slugs = listBouquets(ws).bouquets.filter((s) => {
    const b = readBouquet(ws.dir, s.slug);
    const v = usable(b);
    return WEB_VIEWS.every((view) => viewFile(ws.dir, s.slug, v, view)) && !hasSharp(ws.dir, s.slug, v);
  }).map((s) => s.slug);
  return { slugs, usd: Math.round(slugs.length * SHARPEN_USD * 100) / 100 };
}
export async function sharpenAll(wsDir: string, slugs: string[], env: NodeJS.ProcessEnv = process.env): Promise<void> {
  if (sharpeningAll) throw new Error("Sharp copies are already being made.");
  sharpeningAll = true;
  try {
    // A few bouquets at a time (11 Dec 2026: one after another took about 5 minutes each).
    const queue = [...slugs];
    const worker = async () => {
      for (let slug = queue.shift(); slug; slug = queue.shift()) {
        try {
          startSharpen(wsDir, slug, env);
          await runSharpen(wsDir, slug, { env });
        } catch {
          // one that cannot be done (removed, running) is skipped; its card says why
        }
      }
    };
    await Promise.all(Array.from({ length: SHARPEN_AT_ONCE }, worker));
  } finally {
    sharpeningAll = false;
  }
}

// ---- videos ------------------------------------------------------------------------------------------------------
// v<n>\clips\<kind>_t<k>.mp4 (no sound, fast start) and <kind>_t<k>.jpg (its first frame, the poster).

// A frame for a video: the painted picture on charcoal, else the website's cutout on charcoal.
async function frameFor(wsDir: string, slug: string, v: Version, view: ViewId, tmp: string): Promise<string> {
  const dir = versionDir(wsDir, slug, v.n);
  const png = path.join(dir, `${view}.png`);
  const f = viewFile(wsDir, slug, v, view);
  if (!existsSync(png) && !f) throw new Error(`Make the ${VIEWS.find((x) => x.id === view)!.label.toLowerCase()} picture first: the video starts from it.`);
  return onCharcoal(existsSync(png) ? png : path.join(bouquetDir(wsDir, slug), f!.rel), path.join(tmp, `${view}.jpg`));
}

async function frameSize(src: string): Promise<{ w: number; h: number }> {
  const { stdout } = await run(ffprobeBin(), ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", src], { windowsHide: true });
  const [w, h] = String(stdout).trim().split(",").map(Number);
  return { w, h };
}
// A frame centred on a 9:16 charcoal page (for Veo), as wide as the frame.
async function onPage916(src: string, dest: string): Promise<string> {
  const { w, h } = await frameSize(src);
  const ph = Math.max(h, Math.round((w * 16) / 9 / 2) * 2);
  await run(ffmpegBin(), ["-v", "error", "-y", "-i", src, "-vf", `pad=${w}:${ph}:(ow-iw)/2:(oh-ih)/2:color=${BACKGROUND}`, "-frames:v", "1", "-q:v", "2", dest], { windowsHide: true });
  return dest;
}

export type ClipOptions = { kind: ClipKind; model: VideoModelId; seconds?: number; capUsd?: number; id: string; k: number; n: number; steps?: ClipSteps; style?: OpeningStyle };
export function startClip(ws: Workspace, slug: string, o: { kind: unknown; model: unknown; seconds?: unknown; cap?: unknown; steps?: unknown; style?: unknown }, env: NodeJS.ProcessEnv = process.env): ClipOptions {
  if (!isClipKind(o.kind)) throw new Error("Unknown video.");
  if (!isVideoModel(o.model)) throw new Error("Unknown video model.");
  const seconds = Math.round(Number(o.seconds ?? CLIP_SECONDS));
  if (!(seconds >= 4 && seconds <= 10)) throw new Error("A bouquet video is 4 to 10 seconds.");
  // (Veo makes 4, 6 or 8 s: the cost below is for the length it makes.)
  const b = readBouquet(ws.dir, slug);
  const v = latest(b);
  const def = CLIPS.find((x) => x.id === o.kind)!;
  const steps: ClipSteps = o.kind === "opening" && Number(o.steps) === 2 ? 2 : 1;
  for (const view of [def.from, ...(steps === 2 ? ["half"] : []), def.to].filter(Boolean) as ViewId[])
    if (!viewFile(ws.dir, slug, v, view) && !existsSync(path.join(versionDir(ws.dir, slug, v.n), `${view}.png`))) throw new Error(`Make the ${VIEWS.find((x) => x.id === view)!.label.toLowerCase()} picture first: the video is made from it.`);
  if (!env.LYRIC_GENERATE_STUB) painterFor(env);
  const style: OpeningStyle = isOpeningStyle(o.style) ? o.style : "fall";
  const usd = steps === 2 ? clipPlanCost(o.kind, o.model, 2) : clipCost(o.model, seconds);
  const cap = Number(o.cap ?? 3);
  if (usd > cap) throw new Error(`This video costs about $${usd.toFixed(2)}, above your cap of $${cap.toFixed(2)}. Nothing was sent.`);
  // Its take number is kept from the start, so videos made at the same time never share one.
  const taken = [...(v.clips ?? []).filter((c) => c.kind === o.kind).map((c) => c.k), ...(b.clipJobs ?? []).filter((j) => j.n === v.n && j.kind === o.kind && j.status === "running").map((j) => j.k)];
  const k = Math.max(0, ...taken) + 1;
  const id = `${o.kind}-${v.n}-${k}-${Date.now()}`;
  runningClips.add(id);
  change(ws.dir, slug, (x) => {
    const keep = (x.clipJobs ?? []).filter((j) => j.status === "running" || !j.cleared).slice(-11);
    x.clipJobs = [...keep, { id, kind: o.kind as ClipKind, model: o.model as VideoModelId, n: v.n, k, status: "running", label: `${def.label} video${o.kind === "opening" ? `, ${style === "fall" ? "paper falls" : "paper folds"}` : ""}${steps === 2 ? ", via half-open" : ""} (${VIDEO_MODELS[o.model as VideoModelId].label})`, current: "Sending the pictures", started_at: new Date().toISOString(), usd: 0, pid: process.pid }];
  });
  return { kind: o.kind, model: o.model, seconds, capUsd: cap, id, k, n: v.n, steps, ...(o.kind === "opening" ? { style } : {}) };
}

export async function runClip(wsDir: string, slug: string, o: ClipOptions, deps: { painter?: Painter; env?: NodeJS.ProcessEnv } = {}): Promise<void> {
  const tmp = mkdtempSync(path.join(os.tmpdir(), "lyric-bouquet-clip-"));
  let spent = 0;
  const job = (fn: (j: ClipJob) => void) => change(wsDir, slug, (x) => {
    const j = x.clipJobs?.find((y) => y.id === o.id);
    if (j) fn(j);
  });
  try {
    const painter = deps.painter ?? painterFor(deps.env ?? process.env);
    const b = readBouquet(wsDir, slug);
    const v = b.versions.find((x) => x.n === o.n) ?? latest(b);
    const def = CLIPS.find((x) => x.id === o.kind)!;
    const twoSteps = o.kind === "opening" && o.steps === 2;
    const style: OpeningStyle = o.style ?? "fall";
    const negative = o.model === "veo" ? clipNegative(o.kind) : null;
    const say = (step: 0 | 1 | 2) => clipPrompt(o.kind, b, step, style, !!negative);
    let first = await frameFor(wsDir, slug, v, def.from as ViewId, tmp);
    let last = def.to === null ? null : def.to === def.from ? first : await frameFor(wsDir, slug, v, def.to as ViewId, tmp);
    let middle = twoSteps ? await frameFor(wsDir, slug, v, "half", tmp) : null;
    const joined = twoSteps && o.model !== "kling"; // Kling passes through the half-open picture itself (keyframes)
    const prompt = joined ? `${say(1)}\n---\n${say(2)}` : say(0);
    const seconds = joined ? 2 * STEP_SECONDS[o.model] : clipSeconds(o.model, o.seconds ?? CLIP_SECONDS);
    // Veo makes 9:16 only: the frames go in on a 9:16 charcoal page, and the video is cropped back to their shape.
    let crop: string | null = null;
    if (o.model === "veo") {
      const size = await frameSize(first);
      const pad = (src: string, name: string) => onPage916(src, path.join(tmp, name));
      const same = last === first;
      first = await pad(first, "first916.jpg");
      last = last ? (same ? first : await pad(last, "last916.jpg")) : null;
      middle = middle ? await pad(middle, "middle916.jpg") : null;
      if (size.w / size.h > 9 / 16 + 0.01) crop = `crop=iw:trunc(iw*${size.h}/${size.w}/2)*2`;
    }
    job((j) => (j.current = "Painting the video (a few minutes)"));
    const raw = path.join(tmp, "raw.mp4");
    let r: { requestId?: string };
    if (joined && middle) {
      // Both steps at the same time; then joined (re-encoded, so the two parts share one stream).
      const step = STEP_SECONDS[o.model];
      const parts = [path.join(tmp, "step1.mp4"), path.join(tmp, "step2.mp4")];
      const [a] = await Promise.all([
        painter.animate(o.model, say(1), first, middle, step, parts[0], { negative }).then((x) => ((spent += clipCost(o.model, step)), x)),
        painter.animate(o.model, say(2), middle, last, step, parts[1], { negative }).then((x) => ((spent += clipCost(o.model, step)), x)),
      ]);
      r = a;
      job((j) => (j.current = "Joining the two steps"));
      const { w, h } = await frameSize(parts[0]);
      const size = `scale=${w}:${h},setsar=1,format=yuv420p`;
      // The second step starts on the half-open frame the first one ends on: drop its first frame so it is not shown twice.
      await run(ffmpegBin(), ["-v", "error", "-y", "-i", parts[0], "-i", parts[1], "-filter_complex", `[0:v]${size}[a];[1:v]${size},trim=start_frame=1,setpts=PTS-STARTPTS[b];[a][b]concat=n=2:v=1:a=0[v]`, "-map", "[v]", "-c:v", "libx264", "-preset", "slow", "-crf", "16", raw], { windowsHide: true });
    } else {
      r = await painter.animate(o.model, prompt, first, last, seconds, raw, { negative, ...(twoSteps && middle ? { keyframes: [middle] } : {}) });
      spent += clipCost(o.model, seconds);
    }
    const dir = path.join(versionDir(wsDir, slug, v.n), "clips");
    mkdirSync(dir, { recursive: true });
    const k = o.k;
    const file = `clips/${o.kind}_t${k}.mp4`;
    const poster = `clips/${o.kind}_t${k}.jpg`;
    // No sound (the song is the card's sound), fast start for the browser; the poster is the first frame.
    const encode = crop ? ["-vf", crop, "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-pix_fmt", "yuv420p"] : ["-c:v", "copy"];
    await run(ffmpegBin(), ["-v", "error", "-y", "-i", raw, "-an", ...encode, "-movflags", "+faststart", path.join(versionDir(wsDir, slug, v.n), file)], { windowsHide: true });
    await run(ffmpegBin(), ["-v", "error", "-y", "-i", path.join(versionDir(wsDir, slug, v.n), file), "-frames:v", "1", "-q:v", "3", path.join(versionDir(wsDir, slug, v.n), poster)], { windowsHide: true });
    const clip: Clip = { kind: o.kind, k, model: o.model, file, poster, seconds, at: new Date().toISOString(), usd: twoSteps ? clipPlanCost(o.kind, o.model, 2) : clipCost(o.model, seconds), requestId: r.requestId, prompt, ...(twoSteps ? { steps: 2 as const } : {}), ...(o.kind === "opening" ? { style } : {}), ...(o.kind === "held" && b.heldBy ? { heldBy: b.heldBy } : {}) };
    change(wsDir, slug, (x) => {
      const xv = x.versions.find((y) => y.n === v.n)!;
      (xv.clips ??= []).push(clip);
      (xv.chosenClips ??= {})[o.kind] = k;
      const j = x.clipJobs?.find((y) => y.id === o.id);
      if (j) Object.assign(j, { status: "done", current: "Done", finished_at: new Date().toISOString(), usd: spent });
    });
  } catch (error) {
    job((j) => Object.assign(j, { status: "failed", error: (error as Error).message.slice(0, 400), finished_at: new Date().toISOString(), usd: spent }));
  } finally {
    runningClips.delete(o.id);
    rmSync(tmp, { recursive: true, force: true });
  }
}

// ---- Animate all (11 Dec 2026, Paul: "go and animate all the series") ---------------------------------------------
// Every bouquet's newest version that has the pictures and not yet a video of that kind: the coming weeks' bouquets
// first (in the order the weeks show them), then the featured ones, then the rest; a few at a time.
export const ANIMATE_AT_ONCE = 4;
let animating: { total: number; done: number } | null = null;
export const animateAllState = () => animating;
export function animateAllPlan(ws: Workspace, kinds: ClipKind[], model: VideoModelId): { items: { slug: string; kind: ClipKind }[]; usd: number } {
  const today = new Date().toISOString().slice(0, 10);
  const order: string[] = [];
  for (const w of listWeeks(ws.dir).filter((x) => addDays(x.week, 7) > today)) for (const s of w.bouquets) if (!order.includes(s)) order.push(s);
  const all = listBouquets(ws).bouquets;
  for (const b of all.filter((x) => x.featured)) if (!order.includes(b.slug)) order.push(b.slug);
  for (const b of all) if (!order.includes(b.slug)) order.push(b.slug);
  const items: { slug: string; kind: ClipKind }[] = [];
  for (const slug of order) {
    let b: BouquetFile;
    try {
      b = readBouquet(ws.dir, slug);
    } catch {
      continue;
    }
    const v = latest(b);
    for (const kind of kinds) {
      const def = CLIPS.find((x) => x.id === kind)!;
      const ready = [def.from, def.to].filter(Boolean).every((view) => viewFile(ws.dir, slug, v, view as ViewId));
      const has = (v.clips ?? []).some((c) => c.kind === kind) || (b.clipJobs ?? []).some((j) => j.kind === kind && j.n === v.n && j.status === "running");
      if (ready && !has) items.push({ slug, kind });
    }
  }
  return { items, usd: Math.round(items.length * clipCost(model) * 100) / 100 };
}
export async function animateAll(wsDir: string, items: { slug: string; kind: ClipKind }[], model: VideoModelId, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  if (animating) throw new Error("Animate all is already running.");
  animating = { total: items.length, done: 0 };
  const queue = [...items];
  const worker = async () => {
    for (let it = queue.shift(); it; it = queue.shift()) {
      try {
        const o = startClip({ dir: wsDir } as Workspace, it.slug, { kind: it.kind, model, seconds: CLIP_SECONDS, cap: 5 }, env);
        await runClip(wsDir, it.slug, o, { env });
      } catch {
        // one that cannot start (gone, no pictures) is skipped; the others go on
      }
      if (animating) animating.done++;
    }
  };
  try {
    await Promise.all(Array.from({ length: ANIMATE_AT_ONCE }, worker));
  } finally {
    animating = null;
  }
}

// Which take of a video the card and Reels use (any version's, not only a draft's: videos are not part of Lock).
export function chooseClip(wsDir: string, slug: string, n: unknown, kind: unknown, k: unknown): void {
  if (!isClipKind(kind)) throw new Error("Unknown video.");
  change(wsDir, slug, (x) => {
    const v = x.versions.find((y) => y.n === Number(n)) ?? latest(x);
    if (!(v.clips ?? []).some((c) => c.kind === kind && c.k === Number(k))) throw new Error("That video is not there any more.");
    (v.chosenClips ??= {})[kind] = Number(k);
  });
}

// "Don't use this video" (11 Dec 2026, Paul: "how do i unselect the video"): the card goes back to its pictures; every
// take stays in the folder and can be used again.
export function unuseClip(wsDir: string, slug: string, n: unknown, kind: unknown): void {
  if (!isClipKind(kind)) throw new Error("Unknown video.");
  change(wsDir, slug, (x) => {
    const v = x.versions.find((y) => y.n === Number(n)) ?? latest(x);
    if (v.chosenClips) delete v.chosenClips[kind];
  });
}

// "Remove videos" (11 Dec 2026, Paul: "how to delete them?"): every take of one kind moves to v<n>\_removed\<time>\
// (nothing Paul made is ever deleted for good) and leaves the card; "Restore removed videos" brings them back.
export function removeClips(wsDir: string, slug: string, n: unknown, kind: unknown): number {
  if (!isClipKind(kind)) throw new Error("Unknown video.");
  let count = 0;
  change(wsDir, slug, (x) => {
    const v = x.versions.find((y) => y.n === Number(n)) ?? latest(x);
    const dir = versionDir(wsDir, slug, v.n);
    const folder = path.join("_removed", new Date().toISOString().replace(/[:.]/g, "-"));
    const gone = (v.clips ?? []).filter((c) => c.kind === kind);
    for (const c of gone)
      for (const f of [c.file, c.poster]) {
        if (!existsSync(path.join(dir, f))) continue;
        mkdirSync(path.dirname(path.join(dir, folder, f)), { recursive: true });
        renameSync(path.join(dir, f), path.join(dir, folder, f));
      }
    v.clips = (v.clips ?? []).filter((c) => c.kind !== kind);
    if (v.chosenClips) delete v.chosenClips[kind];
    v.removedClips = [...(v.removedClips ?? []), ...gone.map((c) => ({ ...c, removedAt: new Date().toISOString(), folder: folder.replace(/\\/g, "/") }))];
    count = gone.length;
  });
  return count;
}
export function restoreClips(wsDir: string, slug: string, n: unknown): number {
  let count = 0;
  change(wsDir, slug, (x) => {
    const v = x.versions.find((y) => y.n === Number(n)) ?? latest(x);
    const dir = versionDir(wsDir, slug, v.n);
    for (const c of v.removedClips ?? []) {
      for (const f of [c.file, c.poster]) {
        const from = path.join(dir, c.folder, f);
        if (existsSync(from) && !existsSync(path.join(dir, f))) {
          mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
          renameSync(from, path.join(dir, f));
        }
      }
      const { removedAt: _a, folder: _f, ...clip } = c;
      void _a;
      void _f;
      if (!(v.clips ?? []).some((y) => y.kind === clip.kind && y.k === clip.k)) (v.clips ??= []).push(clip);
      (v.chosenClips ??= {})[clip.kind] ??= clip.k; // in use again (the first restored take)
      count++;
    }
    delete v.removedClips;
  });
  return count;
}

// ---- pictures to compare ---------------------------------------------------------------------------------------
// <slug>\compare\ holds pictures from anywhere (other models, other platforms, tests): never sent to the website,
// only looked at side by side. The label is the file name. "Use this one" copies one into the draft as a try.
const COMPARE = "compare";
export function listCompare(wsDir: string, slug: string): ComparePicture[] {
  const dir = path.join(bouquetDir(wsDir, slug), COMPARE);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => PICTURE.test(f))
    .map((f) => ({ file: `${COMPARE}/${f}`, label: f.replace(PICTURE, "").replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim(), at: statSync(path.join(dir, f)).mtimeMs }))
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
}
export function addCompare(wsDir: string, slug: string, data: Buffer, fileName: string): ComparePicture[] {
  readBouquet(wsDir, slug);
  const ext = (fileName.match(PICTURE)?.[1] ?? "").toLowerCase();
  if (!ext) throw new Error("Add a JPG, PNG or WebP picture.");
  const dir = path.join(bouquetDir(wsDir, slug), COMPARE);
  mkdirSync(dir, { recursive: true });
  const base = fileName.replace(PICTURE, "").replace(/[^\w .()-]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "picture";
  let name = `${base}.${ext === "jpeg" ? "jpg" : ext}`;
  for (let i = 2; existsSync(path.join(dir, name)); i++) name = `${base} (${i}).${ext === "jpeg" ? "jpg" : ext}`;
  writeFileSync(path.join(dir, name), data);
  return listCompare(wsDir, slug);
}
// Copies a compare picture into the draft as a try of <view> (as PNG) and returns its number; then Use as usual.
export async function compareToTry(wsDir: string, slug: string, file: unknown, view: unknown): Promise<number> {
  if (!isView(view)) throw new Error("Unknown picture.");
  const b = readBouquet(wsDir, slug);
  const v = latest(b);
  if (v.status === "locked") throw new Error("This version is locked: press New version to change it.");
  const pic = listCompare(wsDir, slug).find((x) => x.file === file);
  if (!pic) throw new Error("That picture is not there any more.");
  const k = Math.max(0, ...v.tries.filter((t) => t.view === view).map((t) => t.k)) + 1;
  const out = `${view}_t${k}.png`;
  mkdirSync(versionDir(wsDir, slug, v.n), { recursive: true });
  await run(ffmpegBin(), ["-y", "-v", "error", "-i", path.join(bouquetDir(wsDir, slug), pic.file), "-frames:v", "1", path.join(versionDir(wsDir, slug, v.n), out)], { windowsHide: true });
  change(wsDir, slug, (x) => latest(x).tries.push({ view, k, model: "own", file: out, at: new Date().toISOString(), usd: 0, label: pic.label }));
  return k;
}

// "Use this one" on a try (a website picture is cut out again, $0.004).
export function startChoose(ws: Workspace, slug: string, view: unknown, k: unknown, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  if (!isView(view)) throw new Error("Unknown picture.");
  const b = readBouquet(ws.dir, slug);
  if (b.job?.status === "running") throw new Error("Wait until the make has finished.");
  if (latest(b).status === "locked" && isWebView(view)) throw new Error("This version is locked: press New version to change its website pictures.");
  const painter = isWebView(view) ? painterFor(env) : stubPainter();
  running.add(slug);
  change(ws.dir, slug, (x) => (x.job = { status: "running", label: `Use another ${VIEWS.find((y) => y.id === view)!.label.toLowerCase()}`, current: "Starting", started_at: new Date().toISOString(), usd: 0, pid: process.pid }));
  let spent = 0;
  const say = (current: string) => change(ws.dir, slug, (x) => x.job && (x.job.current = current));
  return choose(ws.dir, slug, view, Number(k), painter, (u) => (spent += u), say)
    .then(() => void change(ws.dir, slug, (x) => x.job && Object.assign(x.job, { status: "done", current: "Done", usd: spent, finished_at: new Date().toISOString() })))
    .catch((e: Error) => void change(ws.dir, slug, (x) => x.job && Object.assign(x.job, { status: "failed", error: e.message, finished_at: new Date().toISOString() })))
    .finally(() => running.delete(slug));
}

// The character who holds the bouquet (a locked character card: its close-up).
export function characterFor(ws: Workspace, id: string): { name: string; picture: string } | null {
  const c = listCards(ws).find((x) => x.id === id && x.kind === "character");
  if (!c) return null;
  const root = cardRoot(ws, c);
  const pic = songPicture(root, readCardFile(root)).picture;
  return { name: c.name, picture: path.join(root, pic) };
}

// ---- weekly collections -----------------------------------------------------------------------------------------

const weeksDir = (wsDir: string) => path.join(bouquetsDir(wsDir), WEEKS);
export function listWeeks(wsDir: string): Week[] {
  const dir = weeksDir(wsDir);
  return (existsSync(dir) ? readdirSync(dir) : [])
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .map((f) => checkWeek(JSON.parse(readFileSync(path.join(dir, f), "utf8")), f.slice(0, 10)))
    .sort((a, b) => a.week.localeCompare(b.week));
}
export function saveWeek(wsDir: string, raw: unknown): Week {
  const w = checkWeek(raw);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(w.week) || new Date(`${w.week}T12:00:00Z`).getUTCDay() !== 1) throw new Error("A week starts on a Monday.");
  if (w.approved && w.bouquets.length < 3) throw new Error("A week needs at least three bouquets to be approved.");
  mkdirSync(weeksDir(wsDir), { recursive: true });
  writeFileSync(path.join(weeksDir(wsDir), `${w.week}.json`), siteText(w));
  return w;
}
export function removeWeek(wsDir: string, week: string): void {
  const f = path.join(weeksDir(wsDir), `${path.basename(week)}.json`);
  if (!existsSync(f)) return;
  const keep = path.join(bouquetsDir(wsDir), REMOVED, "weeks");
  mkdirSync(keep, { recursive: true });
  renameSync(f, path.join(keep, `${path.basename(week)} ${new Date().toISOString().replace(/[:.]/g, "-")}.json`));
}

// "Suggest this week": the rules of ../bouquets.ts suggestWeek, from the bouquets that have their pictures.
export function suggestFor(ws: Workspace, week: string): ReturnType<typeof suggestWeek> {
  const weeks = listWeeks(ws.dir).filter((w) => w.week < week);
  const ready = listBouquets(ws).bouquets.filter((b) => b.webReady);
  // Of two bouquets with the same name, only the one in use (in the default set, else in more weeks) is suggested.
  const uses = (slug: string) => weeks.filter((w) => w.bouquets.includes(slug)).length;
  const key = (b: BouquetSummary) => b.name.trim().toLowerCase();
  const best = new Map<string, BouquetSummary>();
  for (const b of ready) {
    const o = best.get(key(b));
    if (!o || Number(b.active) > Number(o.active) || (b.active === o.active && uses(b.slug) > uses(o.slug))) best.set(key(b), b);
  }
  const pool = [...best.values()];
  return suggestWeek({ week, bouquets: pool, previous: weeks[weeks.length - 1]?.bouquets ?? [], recentFeatured: weeks.slice(-4).map((w) => w.bouquets[0]).filter(Boolean) });
}

// ---- songs ------------------------------------------------------------------------------------------------------

export function songBouquets(ws: Workspace, projectId: string): string[] {
  return readRecipe(songPathsById(ws, projectId).recipe).bouquets ?? [];
}
export function setSongBouquets(ws: Workspace, projectId: string, list: unknown): string[] {
  const file = songPathsById(ws, projectId).recipe;
  if (!file) throw new Error("This song has no folder yet: run the migration first (pnpm songs:migrate).");
  const slugs = Array.isArray(list) ? [...new Set(list.filter((s): s is string => typeof s === "string" && goodSlug(s)))].slice(0, 10) : [];
  for (const s of slugs) if (!existsSync(path.join(bouquetDir(ws.dir, s), "bouquet.json"))) throw new Error(`No bouquet "${s}".`);
  const recipe = readRecipe(file);
  writeRecipe(file, { ...recipe, bouquets: slugs.length ? slugs : undefined });
  return slugs;
}

// ---- the website ------------------------------------------------------------------------------------------------

// Reads the website: its GitHub repository (WEBSITE_GITHUB_TOKEN) or, without a token, its folder next to the app
// (WEBSITE_DIR, default D:\videomaker\life-lyrics-website).
export type SiteReader = { from: string; list: (prefix: string) => Promise<string[]>; read: (p: string) => Promise<Buffer | null> };

export function localSite(dir: string): SiteReader {
  const walk = (rel: string): string[] => {
    const full = path.join(dir, rel);
    if (!existsSync(full)) return [];
    return readdirSync(full, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${rel}/${e.name}`) : [`${rel}/${e.name}`]));
  };
  return { from: dir, list: async (prefix) => walk(prefix), read: async (p) => (existsSync(path.join(dir, p)) ? readFileSync(path.join(dir, p)) : null) };
}

type TreeEntry = { path: string; type: string; sha: string };
export function githubSite(token: string, repo: string, branch: string, f?: typeof fetch): SiteReader & { tree: () => Promise<{ head: string; base: string; entries: TreeEntry[] }> } {
  const gh = github(token, repo, f);
  let cached: Promise<{ head: string; base: string; entries: TreeEntry[] }> | null = null;
  const tree = () =>
    (cached ??= (async () => {
      const head = await gh.call<{ object: { sha: string } }>("GET", `/git/ref/heads/${encodeURIComponent(branch)}`);
      const commit = await gh.call<{ tree: { sha: string } }>("GET", `/git/commits/${head.object.sha}`);
      const t = await gh.call<{ tree: TreeEntry[] }>("GET", `/git/trees/${commit.tree.sha}?recursive=1`);
      return { head: head.object.sha, base: commit.tree.sha, entries: t.tree.filter((e) => e.type === "blob") };
    })());
  return {
    from: `github.com/${repo}`,
    tree,
    list: async (prefix) => (await tree()).entries.filter((e) => e.path.startsWith(`${prefix}/`)).map((e) => e.path),
    read: async (p) => {
      const e = (await tree()).entries.find((x) => x.path === p);
      if (!e) return null;
      const blob = await gh.call<{ content: string; encoding: string }>("GET", `/git/blobs/${e.sha}`);
      return Buffer.from(blob.content, blob.encoding === "base64" ? "base64" : "utf8");
    },
  };
}

export function siteReader(wsDir: string, env: NodeJS.ProcessEnv = process.env, f?: typeof fetch): SiteReader {
  const cfg = websiteConfig(env);
  if (cfg.token) return githubSite(cfg.token, cfg.repo, cfg.branch, f);
  const dir = env.WEBSITE_DIR?.trim() || path.join(path.dirname(wsDir), "life-lyrics-website");
  // A copy of the site without the weekly collections is older than the live site (11 Dec 2026): not read.
  if (existsSync(path.join(dir, SITE_BOUQUETS)) && existsSync(path.join(dir, SITE_WEEKS))) return localSite(dir);
  if (existsSync(path.join(dir, SITE_BOUQUETS))) throw new Error(`The website folder ${dir} is older than the live site (it has no weekly collections), so it is not read. Add WEBSITE_GITHUB_TOKEN to D:\\videomaker\\.env (the same token as Publish; Send to website needs it too), restart Lyric Studio and import again.`);
  throw new Error("The website cannot be read: add WEBSITE_GITHUB_TOKEN to D:\\videomaker\\.env (see Publish), or keep the website's folder at D:\\videomaker\\life-lyrics-website.");
}

const parse = (b: Buffer | null): Record<string, unknown> | null => {
  try {
    return b ? (JSON.parse(b.toString("utf8")) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};
const SEASON_WORDS: [RegExp, Season][] = [
  [/christmas|holly|poinsettia|amaryllis|candlelight/i, "christmas"],
  [/frost|winter|snow|silver|paperwhite|hellebore/i, "winter"],
  [/cherry|almond|tulip|blossom|magnolia|lilac|sweet ?pea|freesia|valley|forget|mimosa|anemone|camellia/i, "spring"],
  [/sunflower|sun\b|hydrangea/i, "summer"],
  [/heart of roses|red rose|red ranunculus|valentine/i, "valentine"],
];
export const guessSeason = (name: string, slug: string): Season => SEASON_WORDS.find(([re]) => re.test(name) || re.test(slug))?.[1] ?? "any";
const FAVOURITES = [/white peon/i, /red roses?$/i, /sunflower/i, /garden roses?/i]; // Paul's returning favourites (11 Dec 2026)

export type ImportResult = { from: string; bouquets: string[]; skipped: string[]; weeks: string[]; songs: string[]; summary: string };

// Brings the website's bouquets (their three pictures and thumb, as locked v1), its weekly collections and each
// song's lead bouquets into Lyric Studio. What is already here is never replaced.
export async function importFromWebsite(ws: Workspace, reader: SiteReader): Promise<ImportResult> {
  const out: ImportResult = { from: reader.from, bouquets: [], skipped: [], weeks: [], songs: [], summary: "" };
  const files = (await reader.list(SITE_BOUQUETS)).filter((p) => p.endsWith(".json"));
  const weekFiles = (await reader.list(SITE_WEEKS)).filter((p) => p.endsWith(".json"));
  const weeks = (await Promise.all(weekFiles.map(async (p) => checkWeek(parse(await reader.read(p)), path.basename(p, ".json"))))).filter((w) => w.week);
  const leads = new Set(weeks.map((w) => w.bouquets[0]));
  const site: Record<string, unknown>[] = [];
  for (const p of files) {
    const j = parse(await reader.read(p));
    if (j) site.push({ ...j, slug: String(j.slug || path.basename(p, ".json")) });
  }
  // The returning favourites: the newest bouquet of each favourite name.
  // The copy in use: the one the weeks show most, then the one switched on (the site keeps older copies, e.g. "peony").
  const uses = (slug: unknown) => weeks.filter((w) => w.bouquets.includes(String(slug))).length;
  const inUse = (a: Record<string, unknown>, b: Record<string, unknown>) => uses(b.slug) - uses(a.slug) || Number(b.active === true) - Number(a.active === true) || String(b.slug).localeCompare(String(a.slug));
  const favs = new Set(FAVOURITES.map((re) => site.filter((j) => re.test(String(j.name ?? ""))).sort(inUse)[0]?.slug).filter(Boolean) as string[]);
  for (const j of site) {
    const slug = slugify(String(j.slug));
    if (!goodSlug(slug)) continue;
    if (existsSync(path.join(bouquetDir(ws.dir, slug), "bouquet.json"))) {
      out.skipped.push(slug); // a folder with only compare\ pictures in it is still imported
      continue;
    }
    const now = new Date().toISOString();
    const dir = versionDir(ws.dir, slug, 1);
    mkdirSync(dir, { recursive: true });
    const tries: Try[] = [];
    const chosen: Version["chosen"] = {};
    for (const view of WEB_VIEWS) {
      const web = typeof j[view] === "string" ? String(j[view]) : "";
      const data = web.startsWith("/") ? await reader.read(`public${web}`) : null;
      if (!data) continue;
      writeFileSync(path.join(dir, `${view}_cut.webp`), data);
      tries.push({ view, k: 1, model: "website", file: `${view}_cut.webp`, at: now, usd: 0 });
      chosen[view] = 1;
    }
    const thumbData = typeof j.thumb === "string" && j.thumb.startsWith("/") ? await reader.read(`public${j.thumb}`) : null;
    if (thumbData) writeFileSync(path.join(dir, "thumb.webp"), thumbData);
    else if (existsSync(path.join(dir, "open_cut.webp"))) await thumb(path.join(dir, "open_cut.webp"), path.join(dir, "thumb.webp")).catch(() => undefined);
    const complete = WEB_VIEWS.every((v) => chosen[v]);
    const keep: Record<string, unknown> = {};
    for (const k of ["week", "order"]) if (j[k] !== undefined) keep[k] = j[k];
    const name = String(j.name ?? slug);
    const b = checkBouquet(
      {
        slug, name, meaning: j.meaning, flowers: j.flowers, petal: j.petal, active: j.active === true, featured: j.featured === true || leads.has(slug), favourite: favs.has(slug),
        season: guessSeason(name, slug), source: "website", site: keep, created_at: now, ...(complete ? { sentVersion: 1 } : {}),
        versions: [{ n: 1, status: complete ? "locked" : "draft", created_at: now, ...(complete ? { locked_at: now } : {}), tries, chosen }],
      },
      slug,
    );
    writeBouquet(ws.dir, b);
    out.bouquets.push(slug);
  }
  // The weekly collections.
  const have = new Set(listWeeks(ws.dir).map((w) => w.week));
  for (const w of weeks) {
    if (have.has(w.week)) continue;
    mkdirSync(weeksDir(ws.dir), { recursive: true });
    writeFileSync(path.join(weeksDir(ws.dir), `${w.week}.json`), siteText(w));
    out.weeks.push(w.week);
  }
  // The house style references (the white peony and the hellebore the 28 new bouquets were painted from).
  const lib = readLibrary(ws.dir);
  if (!lib.styleRefs.length) lib.styleRefs = ["2026-w50-white-peony", "2026-w50-hellebore"].filter((s) => existsSync(bouquetDir(ws.dir, s)));
  // Each song's lead bouquets, for the songs of the app that have none yet (matched by the site's source line).
  const songFiles = (await reader.list(SITE_SONGS)).filter((p) => p.endsWith(".json"));
  const projects = ws.db.select({ id: projectTable.id, title: projectTable.title, artist: projectTable.artist }).from(projectTable).all();
  for (const p of songFiles) {
    const j = parse(await reader.read(p));
    const list = Array.isArray(j?.leadBouquets) ? (j!.leadBouquets as unknown[]).filter((s): s is string => typeof s === "string") : [];
    const gift = typeof j?.giftBouquet === "string" ? j.giftBouquet : null;
    const all = [...new Set([...(gift ? [gift] : []), ...list])].filter((s) => existsSync(bouquetDir(ws.dir, s)));
    if (!all.length) continue;
    const proj = projectFor(projects, j!, path.basename(p, ".json"));
    if (!proj) continue;
    try {
      if (songBouquets(ws, proj.id).length) continue;
      setSongBouquets(ws, proj.id, all);
      out.songs.push(proj.title);
    } catch {
      // a song without a folder is skipped
    }
  }
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  out.summary = `${plural(out.bouquets.length, "bouquet", "bouquets")}, ${plural(out.weeks.length, "week", "weeks")} and the bouquets of ${plural(out.songs.length, "song", "songs")} brought in from ${reader.from}${out.skipped.length ? ` (${out.skipped.length} already here, kept as they are)` : ""}.`;
  writeLibrary(ws.dir, { ...lib, lastImport: { at: new Date().toISOString(), from: reader.from, summary: out.summary } });
  return out;
}

// The app's song for a site song: its source line ("Life Lyrics/Wedding Day"), else the same slug.
function projectFor(projects: { id: string; title: string; artist: string }[], site: Record<string, unknown>, slug: string) {
  const src = (site.source as { lyricStudio?: string } | undefined)?.lyricStudio;
  return projects.find((p) => src && `${p.artist}/${p.title}`.toLowerCase() === src.toLowerCase()) ?? projects.find((p) => slugify(p.title) === slug) ?? null;
}

// ---- Send to website --------------------------------------------------------------------------------------------

export type SendPlan = {
  newBouquets: string[];
  changedBouquets: string[];
  pictures: number;
  weeks: string[];
  songs: string[];
  notReady: string[]; // bouquets without their three locked pictures (not sent)
  problems: string[]; // e.g. a week naming a bouquet the site will not have
};
export type SendResult = SendPlan & { status: "sent" | "up-to-date" | "preview"; summary: string; commitUrl: string | null };

const blobSha = (data: Buffer) => createHash("sha1").update(Buffer.concat([Buffer.from(`blob ${data.length}\0`), data])).digest("hex");

// Everything the site gets from Lyric Studio, in ONE commit: each bouquet with its three locked pictures and thumb
// (only pictures that changed are sent), every weekly collection and each song's lead bouquets. The site's own fields
// Lyric Studio does not manage are kept; a bouquet removed here is never removed there (sent cards keep their flowers).
// `preview`: nothing is sent, the answer says what would be.
export async function sendToWebsite(ws: Workspace, o: { preview?: boolean } = {}, deps: { fetch?: typeof fetch; env?: NodeJS.ProcessEnv } = {}): Promise<SendResult> {
  const cfg = websiteConfig(deps.env);
  if (!cfg.token) throw new Error("No WEBSITE_GITHUB_TOKEN in D:\\videomaker\\.env yet: nothing was sent. Add it (the same token as Publish), then restart Lyric Studio.");
  const site = githubSite(cfg.token, cfg.repo, cfg.branch, deps.fetch);
  const gh = github(cfg.token, cfg.repo, deps.fetch);
  const { head, base, entries } = await site.tree();
  const onSite = new Map(entries.map((e) => [e.path, e.sha]));
  const plan: SendPlan = { newBouquets: [], changedBouquets: [], pictures: 0, weeks: [], songs: [], notReady: [], problems: [] };
  const files: { path: string; data: Buffer }[] = [];
  const put = (p: string, data: Buffer) => {
    if (onSite.get(p) === blobSha(data)) return false;
    files.push({ path: p, data });
    return true;
  };
  const sent = new Set<string>();
  for (const s of listBouquets(ws).bouquets) {
    const b = readBouquet(ws.dir, s.slug);
    const v = usable(b);
    const dir = versionDir(ws.dir, b.slug, v.n);
    if (v.status !== "locked" || lockProblems(v, hasCut(ws.dir, b.slug, v)).length) {
      plan.notReady.push(b.name);
      continue;
    }
    const jsonPath = `${SITE_BOUQUETS}/${b.slug}.json`;
    const existing = onSite.has(jsonPath) ? parse(await site.read(jsonPath)) : null;
    // Pictures get names that carry a fingerprint of their content (<slug>-open-<hash>.webp, its sharp copy beside it as
    // <name>@2x.webp, thumb-<slug>-<hash>.webp): the site's host keeps serving the first file it saw under a name, so a
    // changed picture must have a new name (13 Dec 2026: the big-bloom repaint went up under the old names and stayed
    // invisible). Unchanged pictures keep their names; old files stay on the site, so cards already sent keep working.
    const fp = (...data: Buffer[]) => createHash("sha1").update(Buffer.concat(data)).digest("hex").slice(0, 8);
    const pics0 = { n: 0 };
    const sendPic = (key: string, one: Buffer, two: Buffer | null): string => {
      const name = key === "thumb" ? `thumb-${b.slug}-${fp(one)}.webp` : `${b.slug}-${key}-${fp(one, two ?? Buffer.alloc(0))}.webp`;
      const web = `/media/card/${name}`;
      if (put(`public${web}`, one)) pics0.n++;
      if (two && put(`public${web.replace(/\.webp$/, "@2x.webp")}`, two)) pics0.n++;
      return web;
    };
    const at: Record<string, string> = {};
    for (const view of WEB_VIEWS) {
      const x2 = path.join(dir, `${view}_cut2x.webp`);
      at[view] = sendPic(view, readFileSync(path.join(dir, `${view}_cut.webp`)), existsSync(x2) ? readFileSync(x2) : null);
    }
    if (existsSync(path.join(dir, "thumb.webp"))) at.thumb = sendPic("thumb", readFileSync(path.join(dir, "thumb.webp")), null);
    const json = siteBouquet(b, existing);
    for (const k of [...WEB_VIEWS, "thumb"] as const) if (at[k]) json[k] = at[k];
    // The close-up and the lifestyle photograph, when they were painted from this version.
    const photos = await sitePhotos(ws.dir, b.slug, v.n);
    for (const kind of Object.keys(PHOTOS) as PhotoKind[]) {
      const ph = photos[kind];
      if (ph) json[kind] = sendPic(kind, readFileSync(ph.x1), readFileSync(ph.x2));
    }
    const pics = pics0.n;
    const changed = put(jsonPath, Buffer.from(siteText(json)));
    plan.pictures += pics;
    if (!existing) plan.newBouquets.push(b.name);
    else if (changed || pics) plan.changedBouquets.push(b.name);
    sent.add(b.slug);
  }
  // The loose petals that fall when a card opens (Paul 13 Dec 2026: "they feel a bit fake now"): photographed petals per
  // colour family in workspace\bouquets\_petals\<family>\*.webp, sent under fingerprinted names with content/petals.json.
  const petalsDir = path.join(ws.dir, "bouquets", "_petals");
  if (existsSync(petalsDir)) {
    const families: Record<string, string[]> = {};
    for (const fam of readdirSync(petalsDir).filter((f) => /^[a-z][a-z-]{0,30}$/.test(f)).sort()) {
      const fdir = path.join(petalsDir, fam);
      if (!statSync(fdir).isDirectory()) continue;
      const list: string[] = [];
      for (const f of readdirSync(fdir).filter((x) => /\.webp$/i.test(x)).sort()) {
        const data = readFileSync(path.join(fdir, f));
        const web = `/media/petals/${fam}-${createHash("sha1").update(data).digest("hex").slice(0, 8)}.webp`;
        if (put(`public${web}`, data)) plan.pictures++;
        list.push(web);
      }
      if (list.length) families[fam] = list;
    }
    if (Object.keys(families).length) put("content/petals.json", Buffer.from(siteText({ families })));
  }
  const siteHas = (slug: string) => sent.has(slug) || onSite.has(`${SITE_BOUQUETS}/${slug}.json`);
  for (const w of listWeeks(ws.dir)) {
    const missing = w.bouquets.filter((s) => !siteHas(s));
    if (missing.length) plan.problems.push(`${w.week} ${w.name || ""}: ${missing.join(", ")} not on the website yet`);
    if (put(`${SITE_WEEKS}/${w.week}.json`, Buffer.from(siteText(w)))) plan.weeks.push(w.week);
  }
  const projects = ws.db.select({ id: projectTable.id, title: projectTable.title, artist: projectTable.artist }).from(projectTable).all();
  const songFiles = entries.filter((e) => e.path.startsWith(`${SITE_SONGS}/`) && e.path.endsWith(".json")).map((e) => e.path);
  for (const p of songFiles) {
    const j = parse(await site.read(p));
    if (!j) continue;
    const proj = projectFor(projects, j, path.basename(p, ".json"));
    if (!proj) continue;
    let list: string[] = [];
    try {
      list = songBouquets(ws, proj.id).filter(siteHas);
    } catch {
      continue;
    }
    const next = siteSongBouquets(j, list);
    if (next && put(p, Buffer.from(siteText(next)))) plan.songs.push(proj.title);
  }
  const what = [
    plan.newBouquets.length ? `${plan.newBouquets.length} new bouquet${plan.newBouquets.length > 1 ? "s" : ""}` : "",
    plan.changedBouquets.length ? `${plan.changedBouquets.length} changed` : "",
    plan.pictures ? `${plan.pictures} picture${plan.pictures > 1 ? "s" : ""}` : "",
    plan.weeks.length ? `${plan.weeks.length} week${plan.weeks.length > 1 ? "s" : ""}` : "",
    plan.songs.length ? `${plan.songs.length} song${plan.songs.length > 1 ? "s" : ""}' bouquets` : "",
  ].filter(Boolean).join(", ");
  const markSent = () => {
    for (const slug of sent) change(ws.dir, slug, (x) => (x.sentVersion = usable(x).n));
  };
  if (!files.length) {
    if (!o.preview) markSent();
    return { ...plan, status: "up-to-date", summary: "The website already has everything: nothing to send.", commitUrl: null };
  }
  if (o.preview) return { ...plan, status: "preview", summary: `Would send ${what}.`, commitUrl: null };
  const tree: { path: string; mode: "100644"; type: "blob"; sha: string }[] = [];
  for (const f of files) {
    const b = await gh.call<{ sha: string }>("POST", "/git/blobs", { content: f.data.toString("base64"), encoding: "base64" });
    tree.push({ path: f.path, mode: "100644", type: "blob", sha: b.sha });
  }
  const newTree = await gh.call<{ sha: string }>("POST", "/git/trees", { base_tree: base, tree });
  const commit = await gh.call<{ sha: string; html_url?: string }>("POST", "/git/commits", { message: `Lyric Studio: bouquets (${what})`, tree: newTree.sha, parents: [head] });
  await gh.call("PATCH", `/git/refs/heads/${encodeURIComponent(cfg.branch)}`, { sha: commit.sha, force: false });
  const commitUrl = commit.html_url ?? `https://github.com/${cfg.repo}/commit/${commit.sha}`;
  const summary = `Sent ${what}. The site is live with it in about a minute.`;
  writeLibrary(ws.dir, { ...readLibrary(ws.dir), lastSend: { at: new Date().toISOString(), summary, commitUrl } });
  markSent();
  return { ...plan, status: "sent", summary, commitUrl };
}

export type BouquetsPage = { bouquets: BouquetSummary[]; removed: RemovedBouquet[]; weeks: (Week & { changes: number })[]; library: Library; siteReady: boolean; nextWeek: string; sharpen: { count: number; usd: number; running: boolean }; animate: { videos: number; bouquets: number; usd: number; running: { total: number; done: number } | null } };
export function bouquetsPage(ws: Workspace, env: NodeJS.ProcessEnv = process.env): BouquetsPage {
  const { bouquets, removed } = listBouquets(ws);
  const weeks = listWeeks(ws.dir);
  const last = weeks[weeks.length - 1]?.week;
  const next = last ? addDays(last, 7) : nextMonday(new Date().toISOString().slice(0, 10));
  return {
    bouquets, removed,
    weeks: weeks.map((w, i) => ({ ...w, changes: i ? w.bouquets.filter((s) => !weeks[i - 1].bouquets.includes(s)).length : w.bouquets.length })),
    library: readLibrary(ws.dir), siteReady: !!websiteConfig(env).token, nextWeek: next,
    animate: (() => {
      const p = animateAllPlan(ws, ["opening", "loop"], "kling");
      return { videos: p.items.length, bouquets: new Set(p.items.map((x) => x.slug)).size, usd: p.usd, running: animateAllState() };
    })(),
    sharpen: (() => {
      const count = bouquets.filter((b) => b.webReady && !b.sharp).length;
      return { count, usd: Math.round(count * SHARPEN_USD * 100) / 100, running: isSharpeningAll() };
    })(),
  };
}
