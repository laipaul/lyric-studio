// Pinned on the website (17 Dec 2026): reads the site's content/pins.json and what can be pinned (its EP and song
// pages) from GitHub, the master, and sends the calendar back in one commit. Only that one file changes.
// Pure rules: src/site-pins.ts.
import { project as projectTable, type Workspace } from "@lyric/db";

import { cleanPins, monthDay, pinsJson, pinsOn, START_PINS, type SitePins } from "../site-pins";
import { slugify } from "../website";
import { githubSite } from "./bouquets";
import { songEp } from "./project-settings";
import { github, songForSite, websiteConfig } from "./website";

export const PINS_FILE = "content/pins.json";
export type PinChoice = { ref: string; kind: "song" | "release"; title: string; sub: string; cover: string | null };
export type PinsView = { pins: SitePins; onSite: boolean; choices: PinChoice[]; siteUrl: string; today: string; showingNow: { refs: string[]; seasons: string[] } };
type Deps = { env?: NodeJS.ProcessEnv; fetch?: typeof fetch; now?: () => Date };

const parse = (b: Buffer | null) => {
  try {
    return b ? (JSON.parse(b.toString("utf8")) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

function site(deps: Deps) {
  const cfg = websiteConfig(deps.env);
  if (!cfg.token) throw new Error("No WEBSITE_GITHUB_TOKEN in D:\\videomaker\\.env yet (the same token as Publish): the website's pins cannot be read.");
  return { cfg, site: githubSite(cfg.token, cfg.repo, cfg.branch, deps.fetch), token: cfg.token };
}

export async function pinsView(ws: Workspace, deps: Deps = {}): Promise<PinsView> {
  const { cfg, site: s } = site(deps);
  const now = deps.now?.() ?? new Date();
  const raw = parse(await s.read(PINS_FILE));
  const choices: PinChoice[] = [];
  // EPs and albums: the site's release pages that are shown.
  for (const p of (await s.list("content/releases")).filter((x) => x.endsWith(".json"))) {
    const r = parse(await s.read(p));
    if (!r || r.published === false) continue;
    const slug = typeof r.slug === "string" && r.slug ? r.slug : p.slice(17, -5);
    const cover = typeof r.cover === "string" && r.cover ? (r.cover.startsWith("http") ? r.cover : `${cfg.url}${r.cover}`) : null;
    choices.push({ ref: `release:${slug}`, kind: "release", title: String(r.title ?? slug), sub: String(r.type ?? "EP"), cover });
  }
  // Songs: the site's song pages (one file per page address), named and pictured from the library here.
  const onSite = new Set((await s.list("content/songs")).filter((x) => x.endsWith(".json")).map((x) => x.slice(14, -5)));
  const local = new Map<string, { title: string; ep: string; cover: string | null }>();
  for (const p of ws.db.select().from(projectTable).all().filter((x) => x.artist === cfg.artist)) {
    let slug = slugify(p.title);
    try { slug = songForSite(ws, p.id).slug; } catch { /* the title's address */ }
    if (!local.has(slug)) local.set(slug, { title: p.title, ep: songEp(ws, p.id) ?? "", cover: p.cover_path ? `/api/files/${p.cover_path}` : null });
  }
  for (const slug of onSite) {
    const l = local.get(slug);
    choices.push({ ref: `song:${slug}`, kind: "song", title: l?.title ?? slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()), sub: l?.ep ? `Song · ${l.ep}` : "Song", cover: l?.cover ?? null });
  }
  choices.sort((a, b) => (a.kind === b.kind ? a.title.localeCompare(b.title) : a.kind === "release" ? -1 : 1));
  let pins: SitePins;
  try { pins = raw ? cleanPins(raw) : START_PINS; } catch { pins = START_PINS; }
  const known = new Set(choices.map((c) => c.ref));
  if (!raw) pins = { always: pins.always.filter((r) => known.has(r)), seasons: pins.seasons.map((x) => ({ ...x, pins: x.pins.filter((r) => known.has(r)) })) };
  const today = monthDay(now);
  return { pins, onSite: !!raw, choices, siteUrl: cfg.url, today, showingNow: pinsOn(pins, today) };
}

export async function sendPins(ws: Workspace, raw: unknown, deps: Deps = {}): Promise<{ status: "done" | "up-to-date"; summary: string; commitUrl: string | null; view: PinsView }> {
  const pins = cleanPins(raw);
  const { cfg, site: s, token } = site(deps);
  const text = pinsJson(pins);
  const view = await pinsView(ws, deps);
  const before = await s.read(PINS_FILE);
  if (before && before.toString("utf8") === text) return { status: "up-to-date", summary: "Already on the website.", commitUrl: null, view };
  const { head, base } = await s.tree();
  const gh = github(token, cfg.repo, deps.fetch);
  const b = await gh.call<{ sha: string }>("POST", "/git/blobs", { content: Buffer.from(text, "utf8").toString("base64"), encoding: "base64" });
  const tree = await gh.call<{ sha: string }>("POST", "/git/trees", { base_tree: base, tree: [{ path: PINS_FILE, mode: "100644", type: "blob", sha: b.sha }] });
  const n = pins.always.length + pins.seasons.reduce((t, x) => t + x.pins.length, 0);
  const commit = await gh.call<{ sha: string; html_url?: string }>("POST", "/git/commits", { message: `Lyric Studio: pinned on the website (${pins.seasons.length} season${pins.seasons.length === 1 ? "" : "s"}, ${n} pin${n === 1 ? "" : "s"})`, tree: tree.sha, parents: [head] });
  await gh.call("PATCH", `/git/refs/heads/${encodeURIComponent(cfg.branch)}`, { sha: commit.sha, force: false });
  return { status: "done", summary: "Sent: the website shows it in about a minute.", commitUrl: commit.html_url ?? `https://github.com/${cfg.repo}/commit/${commit.sha}`, view: { ...view, pins, onSite: true, showingNow: pinsOn(pins, view.today) } };
}
