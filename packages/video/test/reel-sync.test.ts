// Sync Reels (22 Dec 2026, Paul): the website shows exactly the Reels Lyric Studio has links for, with a picture
// from the Reel video, in one commit; the music and the song's own files are never touched.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { openWorkspace, project as projectTable, type Workspace } from "@lyric/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { findOrCreateSongProject, readRecipe, songPathsById, writeRecipe } from "../src/node";
import { addSongReels } from "../src/node/assets";
import { syncSiteReels } from "../src/node/reel-sync";
import { syncReels } from "../src/website";
import { makeSong } from "./media-helpers";

const root = mkdtempSync(path.join(os.tmpdir(), "lyric-reelsync-"));
let ws: Workspace;
const env = { WEBSITE_GITHUB_TOKEN: "t" } as NodeJS.ProcessEnv;
const R = (id: string) => `https://www.instagram.com/reel/${id}/`;
const siteFiles: Record<string, string> = {
  "content/songs/wedding-day.json": JSON.stringify({
    title: "Wedding Day", slug: "wedding-day", cover: "/media/covers/wedding-day.jpg", source: { lyricStudio: "Life Lyrics/Wedding Day" },
    reels: [{ url: "", cover: "/media/reels/wedding-day-2.jpg", caption: "" }, { url: R("AAA"), cover: "/media/covers/wedding-day.jpg", caption: "Mine" }, { url: R("ZZZ"), cover: "/media/covers/wedding-day.jpg" }],
  }),
  "content/songs/wedding-day-intimate.json": JSON.stringify({ title: "Wedding Day (Intimate)", slug: "wedding-day-intimate", cover: "/media/covers/wdi.jpg", source: { lyricStudio: "Life Lyrics/Wedding Day" }, reels: [{ url: R("BBB"), cover: "/own-bbb.jpg" }] }),
  "content/songs/not-in-the-app.json": JSON.stringify({ title: "Not In The App", slug: "not-in-the-app", reels: [{ url: R("QQQ"), cover: "/x.jpg" }] }),
};
const calls: { method: string; url: string; body?: Record<string, unknown> }[] = [];
const fake: typeof fetch = async (input, init) => {
  const url = String(input);
  const method = init?.method ?? "GET";
  const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
  calls.push({ method, url, body });
  const ok = (j: unknown) => new Response(JSON.stringify(j), { status: 200 });
  const paths = Object.keys(siteFiles);
  if (url.endsWith("/git/ref/heads/main")) return ok({ object: { sha: "head" } });
  if (url.endsWith("/git/commits/head")) return ok({ tree: { sha: "base" } });
  if (url.includes("/git/trees/base")) return ok({ tree: paths.map((p, i) => ({ path: p, type: "blob", sha: `s${i}` })) });
  const m = url.match(/\/git\/blobs\/s(\d+)$/);
  if (m) return ok({ content: Buffer.from(siteFiles[paths[Number(m[1])]]).toString("base64"), encoding: "base64" });
  if (method === "POST" && url.endsWith("/git/blobs")) return ok({ sha: `b${calls.length}` });
  if (method === "POST" && url.endsWith("/git/trees")) return ok({ sha: "t" });
  if (method === "POST" && url.endsWith("/git/commits")) return ok({ sha: "c", html_url: "https://github.com/x/commit/c" });
  if (method === "PATCH") return ok({});
  return new Response("{}", { status: 404 });
};

beforeAll(async () => {
  ws = openWorkspace(path.join(root, "workspace"));
  const file = path.join(root, "Wedding Day.wav");
  makeSong(file, 2);
  const id = (await findOrCreateSongProject(ws, file)).project.id;
  ws.db.update(projectTable).set({ artist: "Life Lyrics" }).where(eq(projectTable.id, id)).run();
  const paths = songPathsById(ws, id);
  writeRecipe(paths.recipe!, { ...readRecipe(paths.recipe!), links: [{ service: "instagramReel", url: R("AAA") }, { service: "instagramReel", url: R("BBB") }] });
  const video = path.join(root, "Wedding Day Reel.mp4");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=pink:s=72x128:d=3", "-pix_fmt", "yuv420p", video]);
  addSongReels(ws, id, [{ file: video, name: "Wedding Day Reel.mp4" }]);
});
afterAll(() => {
  ws?.close();
  rmSync(root, { recursive: true, force: true });
});

describe("Sync Reels", () => {
  it("keeps only Lyric Studio's Reels, in its order, with captions and own pictures kept", () => {
    const r = syncReels(
      [{ url: "", cover: "/media/reels/a-1.jpg" }, { url: R("BBB"), cover: "/own.jpg", caption: "Kept" }, { url: R("AAA"), cover: "/media/covers/a.jpg" }, { url: R("OLD") }],
      [R("AAA"), R("BBB"), R("NEW")],
      { songCover: "/media/covers/a.jpg", title: "A", picture: (id) => (id === "AAA" ? "/media/reels/a-AAA.jpg" : null) },
    );
    expect(r.reels).toEqual([
      { url: R("AAA"), cover: "/media/reels/a-AAA.jpg" },
      { url: R("BBB"), cover: "/own.jpg", caption: "Kept" },
      { url: R("NEW"), cover: "/media/covers/a.jpg", caption: "A · Reel" },
    ]);
    expect(r.added).toEqual(["NEW"]);
    expect(r.removed).toHaveLength(2);
    expect(syncReels([{ url: R("X") }], [], { songCover: "", title: "A" }).reels).toEqual([]);
  });

  it("previews, then sends one commit: Reels without a link removed, a picture from the Reel video", async () => {
    const pv = await syncSiteReels(ws, { preview: true }, { env, fetch: fake, master: path.join(root, "no-master") });
    expect(pv.status).toBe("preview");
    expect(pv.rows).toEqual([{ title: "Wedding Day", page: "wedding-day", before: 3, after: 1, added: [], removed: 2, pictures: 1 }]);
    expect(pv.untouched).toEqual(["Not In The App"]);
    expect(calls.some((c) => c.method !== "GET")).toBe(false);

    const sent = await syncSiteReels(ws, {}, { env, fetch: fake, master: path.join(root, "no-master") });
    expect(sent.status).toBe("sent");
    expect(calls.filter((c) => c.method === "POST" && c.url.endsWith("/git/commits"))).toHaveLength(1);
    const tree = calls.find((c) => c.method === "POST" && c.url.endsWith("/git/trees"))!.body!.tree as { path: string }[];
    expect(tree.map((t) => t.path).sort()[0]).toMatch(/^content\/songs\/wedding-day\.json$/);
    expect(tree.some((t) => /^public\/media\/reels\/wedding-day-AAA-[0-9a-f]{8}\.jpg$/.test(t.path))).toBe(true);
    const json = calls.filter((c) => c.method === "POST" && c.url.endsWith("/git/blobs")).map((c) => Buffer.from(String(c.body!.content), "base64").toString("utf8")).find((t) => t.includes('"wedding-day"'))!;
    const reels = JSON.parse(json).reels;
    // BBB is already on the Intimate page: it stays there and is not copied to the main page
    expect(reels.map((x: { url: string }) => x.url)).toEqual([R("AAA")]);
    expect(reels[0].cover).toMatch(/^\/media\/reels\/wedding-day-AAA-/);
    expect(reels[0].caption).toBe("Mine");
  });
});
