// Hide a song or a whole EP from the website, and show it again (15 Dec 2026, Paul: "then I need a button on Lyric
// Studio to do that", after taking Echoes Of Broken Hearts, 10 Shades Of Love and their songs off the site). Only the
// page's "published" switch changes (content/songs/<slug>.json, and the EP's content/releases/<slug>.json); nothing is
// deleted, in one commit. Publish keeps a hidden page hidden (planSiteSong starts from the site's own file).
import { project as projectTable, type Workspace } from "@lyric/db";

import { slugify } from "../website";
import { githubSite } from "./bouquets";
import { songEp } from "./project-settings";
import { github, songForSite, websiteConfig } from "./website";

export type VisibilityItem = { kind: "song" | "ep"; title: string; path: string; published: boolean };
export type VisibilityResult = { status: "preview" | "done" | "up-to-date"; visible: boolean; items: VisibilityItem[]; missing: string[]; summary: string; commitUrl: string | null; at: string | null };

const SONGS = "content/songs";
const RELEASES = "content/releases";
const parse = (b: Buffer | null) => {
  try {
    return b ? (JSON.parse(b.toString("utf8")) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

// The song's page address, as Publish uses it.
const siteSlug = (ws: Workspace, id: string, title: string) => {
  try {
    return songForSite(ws, id).slug;
  } catch {
    return slugify(title);
  }
};

// One song (id) or every song of an EP (ep): what the site has, and what would change.
export async function setOnWebsite(ws: Workspace, target: { id?: string; ep?: string }, visible: boolean, o: { preview?: boolean } = {}, deps: { env?: NodeJS.ProcessEnv; fetch?: typeof fetch; now?: () => Date } = {}): Promise<VisibilityResult> {
  const cfg = websiteConfig(deps.env);
  if (!cfg.token) throw new Error("No WEBSITE_GITHUB_TOKEN in D:\\videomaker\\.env yet (the same token as Publish): nothing was changed.");
  const all = ws.db.select().from(projectTable).all().filter((p) => p.artist === cfg.artist);
  const ep = target.ep?.trim() ?? "";
  const songs = target.id ? all.filter((p) => p.id === target.id) : all.filter((p) => (songEp(ws, p.id) ?? "").trim().toLowerCase() === ep.toLowerCase());
  if (!songs.length) throw new Error(target.id ? "Song not found." : `No song of ${cfg.artist} is on the EP ${ep}.`);
  const site = githubSite(cfg.token, cfg.repo, cfg.branch, deps.fetch);
  const { head, base } = await site.tree();
  const files: { item: VisibilityItem; json: Record<string, unknown>; raw: string }[] = [];
  const missing: string[] = [];
  const add = async (kind: VisibilityItem["kind"], title: string, p: string) => {
    const raw = await site.read(p);
    const json = parse(raw);
    if (!json) return false;
    files.push({ item: { kind, title: typeof json.title === "string" ? json.title : title, path: p, published: json.published !== false }, json, raw: raw!.toString("utf8") });
    return true;
  };
  if (ep && !target.id) {
    // The EP's page: the site joins a song to its release by the release's "match" (else its title).
    const rels = (await site.list(RELEASES)).filter((p) => p.endsWith(".json"));
    let found = false;
    for (const p of [`${RELEASES}/${slugify(ep)}.json`, ...rels]) {
      if (found) break;
      const j = parse(await site.read(p));
      if (j && String(j.match ?? j.title ?? "").trim().toLowerCase() === ep.toLowerCase()) found = await add("ep", ep, p);
    }
    if (!found) missing.push(`the EP page ${ep}`);
  }
  for (const s of songs) if (!(await add("song", s.title, `${SONGS}/${siteSlug(ws, s.id, s.title)}.json`))) missing.push(s.title);
  const change = files.filter((f) => f.item.published !== visible);
  const items = files.map((f) => f.item);
  const verb = visible ? "show" : "hide";
  const what = (n: number) => `${n} page${n === 1 ? "" : "s"}`;
  const notOn = missing.length ? ` Not on the website (nothing to ${verb}): ${missing.join(", ")}.` : "";
  if (o.preview) return { status: "preview", visible, items, missing, summary: change.length ? `Would ${verb} ${what(change.length)}: ${change.map((f) => f.item.title).join(", ")}.${notOn}` : `Nothing to change: ${visible ? "already shown" : "already hidden"}.${notOn}`, commitUrl: null, at: null };
  if (!change.length) return { status: "up-to-date", visible, items, missing, summary: `Nothing to change: ${visible ? "already shown" : "already hidden"}.${notOn}`, commitUrl: null, at: null };
  const gh = github(cfg.token, cfg.repo, deps.fetch);
  const entries: { path: string; mode: "100644"; type: "blob"; sha: string }[] = [];
  for (const f of change) {
    const text = JSON.stringify({ ...f.json, published: visible }, null, 2) + (f.raw.endsWith("\n") ? "\n" : "");
    const b = await gh.call<{ sha: string }>("POST", "/git/blobs", { content: Buffer.from(text, "utf8").toString("base64"), encoding: "base64" });
    entries.push({ path: f.item.path, mode: "100644", type: "blob", sha: b.sha });
  }
  const label = target.id ? change[0].item.title : `the EP ${ep}`;
  const tree = await gh.call<{ sha: string }>("POST", "/git/trees", { base_tree: base, tree: entries });
  const commit = await gh.call<{ sha: string; html_url?: string }>("POST", "/git/commits", { message: `Lyric Studio: ${verb} ${label} ${visible ? "on" : "from"} the website (${what(change.length)}; nothing deleted)`, tree: tree.sha, parents: [head] });
  await gh.call("PATCH", `/git/refs/heads/${encodeURIComponent(cfg.branch)}`, { sha: commit.sha, force: false });
  const commitUrl = commit.html_url ?? `https://github.com/${cfg.repo}/commit/${commit.sha}`;
  const at = (deps.now?.() ?? new Date()).toISOString();
  return { status: "done", visible, items: items.map((i) => (change.some((c) => c.item.path === i.path) ? { ...i, published: visible } : i)), missing, summary: `${visible ? "Shown" : "Hidden"}: ${change.map((f) => f.item.title).join(", ")}. Nothing was deleted.${notOn}`, commitUrl, at };
}
