// The Publish checklist of every song of the website's artist at once (15 Dec 2026, Paul: "by EP or song it'll be good
// to see what's missing by clicking on a Status or Checklist icon on that song card"). The same rules as the Publish
// tab (src/website.ts publishChecklist, liveChecklist and nextSteps), so the Library's icon, the EP list and the
// Publish lock always agree. The live pages are read once from the website's repo (read only); without a token the
// reminders come from the app alone.
import { project as projectTable, type Workspace } from "@lyric/db";

import { liveChecklist, missingRequired, nextSteps, publishChecklist, type CheckItem, type LiveSiteSong, type NextStep } from "../website";
import { githubSite } from "./bouquets";
import { lyricsTimed, readWebsiteFile, songForSite, websiteConfig, type LyricsTimed } from "./website";

export type SongChecks = { id: string; title: string; ep: string | null; track: number | null; live: boolean; hidden: boolean; missing: CheckItem[]; reminders: number; steps: NextStep[] }; // missing: what blocks Publish; hidden: the site has the page with published:false (Hide from website)

const inBatches = async <T, R>(list: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> => {
  const out: R[] = [];
  for (let i = 0; i < list.length; i += n) out.push(...(await Promise.all(list.slice(i, i + n).map(fn))));
  return out;
};

export async function publishChecks(ws: Workspace, deps: { fetch?: typeof fetch; env?: NodeJS.ProcessEnv; timed?: LyricsTimed } = {}): Promise<SongChecks[]> {
  const cfg = websiteConfig(deps.env);
  const timed = deps.timed ?? lyricsTimed;
  const projects = ws.db.select().from(projectTable).all().filter((p) => p.artist === cfg.artist);
  const site = cfg.token ? githubSite(cfg.token, cfg.repo, cfg.branch, deps.fetch) : null;
  const onSite = site ? new Set(await site.list("content/songs").catch(() => [] as string[])) : null;
  return inBatches(projects, 8, async (p) => {
    let plain;
    try {
      plain = songForSite(ws, p.id);
    } catch {
      return null; // a song whose folder is missing: not checked here
    }
    const song = plain.instrumental || !plain.lyrics ? plain : { ...plain, lyricsSynced: await timed(ws, p.id).catch(() => false) };
    const checklist = publishChecklist(song);
    const file = `content/songs/${plain.slug}.json`;
    let live: ReturnType<typeof liveChecklist> | null = null;
    let hidden = false;
    if (site && onSite) {
      const raw = onSite.has(file) ? await site.read(file).catch(() => null) : null;
      const json = raw ? (JSON.parse(raw.toString("utf8")) as LiveSiteSong) : null;
      hidden = !!json && (json as { published?: unknown }).published === false;
      live = liveChecklist(json, null, song);
    }
    const steps = nextSteps(checklist, live, !!readWebsiteFile(ws, p.id).last);
    const pageLive = !!live?.find((i) => i.id === "page" && i.done);
    return {
      id: p.id,
      title: p.title,
      ep: song.ep ?? null,
      track: Number(song.track) > 0 ? Number(song.track) : null,
      live: pageLive,
      hidden,
      missing: missingRequired(checklist),
      reminders: steps.filter((s) => !s.blocks && !s.done).length,
      steps,
    } satisfies SongChecks;
  }).then((r) => r.filter((x): x is SongChecks => !!x));
}
