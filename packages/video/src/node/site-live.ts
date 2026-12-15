// "Going live" (15 Dec 2026, Paul: "well at the moment it says green after seconds"): a commit sent to the website is
// only live once Cloudflare has built and deployed it. Every build writes /version.json {commit, built} (website
// commit 5808164); the commit is live when the deployed one is that commit or comes after it (GitHub's compare, which
// the WEBSITE_GITHUB_TOKEN may read), and the page then answers with its title. Not live 10 minutes after sending:
// "The website didn't update" (the build failed or has not finished). Read only.
import { github, websiteConfig } from "./website";

export const LIVE_TIMEOUT_MS = 10 * 60_000;
export type LiveState = { state: "live" | "pending" | "failed"; liveCommit: string | null; built: string | null; buildsUrl: string };
export const commitOf = (commitUrl: string | null | undefined) => (commitUrl ?? "").match(/\/commit\/([0-9a-f]{7,40})/i)?.[1] ?? null;
const loose = (s: string) => s.toLowerCase().replace(/&#0?39;|&rsquo;|&apos;|['’]/g, "").replace(/&amp;/g, "and").replace(/[^a-z0-9]+/g, "");

export async function siteLiveState(commit: string, o: { since?: string | null; pageUrl?: string | null; title?: string | null } = {}, deps: { fetch?: typeof fetch; env?: NodeJS.ProcessEnv; now?: () => Date } = {}): Promise<LiveState> {
  const cfg = websiteConfig(deps.env);
  const f = deps.fetch ?? ((...a: Parameters<typeof fetch>) => globalThis.fetch(...a));
  const now = deps.now?.() ?? new Date();
  const buildsUrl = "https://dash.cloudflare.com/?to=/:account/workers/services/view/life-lyrics-website/production/builds";
  let liveCommit: string | null = null;
  let built: string | null = null;
  try {
    const r = await f(`${cfg.url}/version.json?t=${now.getTime()}`, { cache: "no-store" });
    if (r.ok) {
      const v = (await r.json()) as { commit?: string; built?: string };
      liveCommit = typeof v.commit === "string" && v.commit ? v.commit : null;
      built = typeof v.built === "string" ? v.built : null;
    }
  } catch {
    // the site or the network is down: not live yet
  }
  let contains = !!liveCommit && (liveCommit.startsWith(commit) || commit.startsWith(liveCommit));
  if (!contains && liveCommit && cfg.token) {
    try {
      const cmp = await github(cfg.token, cfg.repo, deps.fetch).call<{ status: string }>("GET", `/compare/${commit}...${liveCommit}`);
      contains = cmp.status === "ahead" || cmp.status === "identical";
    } catch {
      // unknown: not live yet
    }
  }
  if (contains && o.pageUrl && o.pageUrl.startsWith(`${cfg.url}/`)) {
    try {
      const page = await f(`${o.pageUrl}${o.pageUrl.includes("?") ? "&" : "?"}t=${now.getTime()}`, { cache: "no-store" });
      contains = page.ok && (!o.title || loose(await page.text()).includes(loose(o.title)));
    } catch {
      contains = false;
    }
  }
  if (contains) return { state: "live", liveCommit, built, buildsUrl };
  const late = !!o.since && now.getTime() - new Date(o.since).getTime() > LIVE_TIMEOUT_MS;
  return { state: late ? "failed" : "pending", liveCommit, built, buildsUrl };
}
