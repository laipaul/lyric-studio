// Hide from website / Show on website (15 Dec 2026, Paul): only "published" changes, in one commit; the EP's page and
// its songs together; already hidden pages are not sent again.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { ffmpegBin, openWorkspace, project, type Workspace } from "@lyric/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createSong } from "../src/node";
import { setOnWebsite } from "../src/node/site-visibility";

const root = mkdtempSync(path.join(os.tmpdir(), "lyric-visibility-"));
let ws: Workspace;
const ids: Record<string, string> = {};

beforeAll(async () => {
  const inDir = path.join(root, "in");
  mkdirSync(inDir, { recursive: true });
  ws = openWorkspace(path.join(root, "workspace"));
  writeFileSync(path.join(inDir, "lyrics.txt"), "Hold on to me\n");
  for (const [title, hz] of [["About Tennessee", 330], ["Forget Me Not", 440], ["Single", 550]] as const) {
    const f = path.join(inDir, `${title}.wav`);
    execFileSync(ffmpegBin(), ["-y", "-v", "error", "-f", "lavfi", "-i", `sine=frequency=${hz}:duration=2`, f]);
    ids[title] = (await createSong(ws, { song: f, lyrics: path.join(inDir, "lyrics.txt"), ep: title === "Single" ? undefined : "10 Shades Of Love" })).id;
  }
  ws.db.update(project).set({ artist: "Life Lyrics" }).run();
}, 60_000);
afterAll(() => {
  ws?.close();
  rmSync(root, { recursive: true, force: true });
});

function fakeSite(files: Record<string, string>) {
  const sent: { path: string; json: Record<string, unknown> }[] = [];
  const messages: string[] = [];
  const blobs: Record<string, string> = {};
  let n = 0;
  const fetch = (async (url: string, init?: RequestInit) => {
    const u = String(url).replace("https://api.github.com/repos/laipaul/life-lyrics-website", "");
    const ok = (j: unknown) => new Response(JSON.stringify(j), { status: 200 });
    if (u.startsWith("/git/ref/heads/")) return ok({ object: { sha: "head" } });
    if (u.startsWith("/git/commits/head")) return ok({ tree: { sha: "base" } });
    if (u.startsWith("/git/trees/base")) return ok({ tree: Object.keys(files).map((p) => ({ path: p, type: "blob", sha: `sha:${p}` })) });
    if (u.startsWith("/git/blobs/sha:")) return ok({ content: Buffer.from(files[u.slice("/git/blobs/sha:".length)]).toString("base64"), encoding: "base64" });
    if (u === "/git/blobs") {
      blobs[`b${++n}`] = Buffer.from((JSON.parse(String(init!.body)) as { content: string }).content, "base64").toString("utf8");
      return ok({ sha: `b${n}` });
    }
    if (u === "/git/trees") {
      for (const e of (JSON.parse(String(init!.body)) as { tree: { path: string; sha: string }[] }).tree) sent.push({ path: e.path, json: JSON.parse(blobs[e.sha]) as Record<string, unknown> });
      return ok({ sha: "t" });
    }
    if (u === "/git/commits") {
      messages.push((JSON.parse(String(init!.body)) as { message: string }).message);
      return ok({ sha: "c", html_url: "https://github.com/x/commit/c" });
    }
    if (u.startsWith("/git/refs/heads/")) return ok({});
    return new Response("?", { status: 404 });
  }) as typeof globalThis.fetch;
  return { fetch, sent, messages };
}
const env = { WEBSITE_GITHUB_TOKEN: "t" } as NodeJS.ProcessEnv;

describe("hide from website", () => {
  it("an EP: its release page and its songs in one commit, only published changes; then nothing left to hide", async () => {
    const files = {
      "content/releases/10-shades-of-love.json": JSON.stringify({ title: "10 Shades Of Love", match: "10 Shades Of Love", published: true, intro: "Kept" }),
      "content/songs/about-tennessee.json": JSON.stringify({ title: "About Tennessee", slug: "about-tennessee", published: true, story: "Kept" }),
      "content/songs/forget-me-not.json": JSON.stringify({ title: "Forget Me Not", slug: "forget-me-not", published: false }),
      "content/songs/single.json": JSON.stringify({ title: "Single", slug: "single", published: true }),
    };
    const site = fakeSite(files);
    const preview = await setOnWebsite(ws, { ep: "10 shades of love" }, false, { preview: true }, { env, fetch: site.fetch });
    expect(preview.status).toBe("preview");
    expect(preview.items.map((i) => [i.kind, i.title, i.published])).toEqual([["ep", "10 Shades Of Love", true], ["song", "About Tennessee", true], ["song", "Forget Me Not", false]]);
    expect(site.sent).toEqual([]);
    const r = await setOnWebsite(ws, { ep: "10 Shades Of Love" }, false, {}, { env, fetch: site.fetch });
    expect(r.status).toBe("done");
    expect(site.messages).toHaveLength(1);
    expect(site.sent.map((s) => s.path)).toEqual(["content/releases/10-shades-of-love.json", "content/songs/about-tennessee.json"]);
    expect(site.sent[1].json).toEqual({ title: "About Tennessee", slug: "about-tennessee", published: false, story: "Kept" });
    expect(r.summary).toMatch(/Nothing was deleted/);
  });

  it("one song: shown again; already shown → nothing sent; not on the site → listed", async () => {
    const site = fakeSite({ "content/songs/forget-me-not.json": JSON.stringify({ title: "Forget Me Not", published: false }) });
    expect((await setOnWebsite(ws, { id: ids["Forget Me Not"] }, true, {}, { env, fetch: site.fetch })).status).toBe("done");
    expect(site.sent[0].json.published).toBe(true);
    const again = fakeSite({ "content/songs/forget-me-not.json": JSON.stringify({ title: "Forget Me Not", published: true }) });
    expect((await setOnWebsite(ws, { id: ids["Forget Me Not"] }, true, {}, { env, fetch: again.fetch })).status).toBe("up-to-date");
    expect(again.sent).toEqual([]);
    const none = await setOnWebsite(ws, { id: ids.Single }, false, { preview: true }, { env, fetch: fakeSite({}).fetch });
    expect(none).toMatchObject({ items: [], missing: ["Single"] });
  });
});
