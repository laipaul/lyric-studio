// "Going live" (15 Dec 2026, Paul): live only once the deployed site has the commit, red after 10 minutes without it.
import { describe, expect, it } from "vitest";

import { commitOf, siteLiveState } from "../src/node/site-live";

const env = { WEBSITE_GITHUB_TOKEN: "t" } as NodeJS.ProcessEnv;
const fake = (live: string | null, compare: string, page = { ok: true, text: "<h1>Almost</h1>" }) =>
  (async (url: string | URL | Request) => {
    const u = String(url);
    if (u.includes("/version.json")) return live ? new Response(JSON.stringify({ commit: live, built: "2026-12-15T18:00:00Z" })) : new Response("", { status: 404 });
    if (u.includes("/compare/")) return new Response(JSON.stringify({ status: compare }));
    return new Response(page.text, { status: page.ok ? 200 : 404 });
  }) as typeof fetch;

describe("is a sent commit live?", () => {
  const now = () => new Date("2026-12-15T18:05:00Z");
  it("reads the commit from a commit link", () => {
    expect(commitOf("https://github.com/laipaul/life-lyrics-website/commit/1773d01abc")).toBe("1773d01abc");
    expect(commitOf(null)).toBeNull();
  });
  it("live: the same commit, or a later one, and the page has the title", async () => {
    expect((await siteLiveState("abc1234", { pageUrl: "https://lifelyricsmusic.com/songs/almost/", title: "Almost" }, { env, now, fetch: fake("abc1234", "identical") })).state).toBe("live");
    expect((await siteLiveState("abc1234", {}, { env, now, fetch: fake("def5678", "ahead") })).state).toBe("live");
  });
  it("pending while an older site is live, failed 10 minutes after sending", async () => {
    expect((await siteLiveState("abc1234", { since: "2026-12-15T18:00:00Z" }, { env, now, fetch: fake("0001111", "behind") })).state).toBe("pending");
    expect((await siteLiveState("abc1234", { since: "2026-12-15T17:50:00Z" }, { env, now, fetch: fake("0001111", "behind") })).state).toBe("failed");
    expect((await siteLiveState("abc1234", { since: "2026-12-15T18:00:00Z" }, { env, now, fetch: fake(null, "behind") })).state).toBe("pending");
  });
  it("the deployed commit is there but the page is not yet: pending", async () => {
    expect((await siteLiveState("abc1234", { pageUrl: "https://lifelyricsmusic.com/songs/almost/", title: "Almost" }, { env, now, fetch: fake("abc1234", "identical", { ok: false, text: "" }) })).state).toBe("pending");
  });
});
