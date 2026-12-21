// Stories & reflections: import from the website, a cover loaded here, Send to website in one commit (21 Dec 2026).
import { mkdtempSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { openWorkspace, type Workspace } from "@lyric/db";

import { importPieces, piecesPage, coverBytes, readPieces, saveCover, savePiece, sendPieces } from "../src/node/story-pieces";

const root = mkdtempSync(path.join(os.tmpdir(), "lyric-pieces-"));
let ws: Workspace;
const env = { WEBSITE_GITHUB_TOKEN: "t" } as NodeJS.ProcessEnv;
const siteFiles: Record<string, string> = {
  "content/stories/the-mountain-blessing.json": JSON.stringify({ title: "The Mountain Blessing", titleJa: "山の祝福", slug: "the-mountain-blessing", published: true, posted: "2025-11-17", episodes: [{ n: 1 }, { n: 2 }] }),
  "content/stories/tea-with-the-monk.json": JSON.stringify({ title: "Tea with the Monk", slug: "tea-with-the-monk", kind: "reflection", posted: "2025-11-24", published: false, caption: { en: "When the city becomes too loud," } }),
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

beforeAll(() => {
  ws = openWorkspace(path.join(root, "workspace"));
});
afterAll(() => ws?.db && undefined);

describe("stories & reflections in Lyric Studio", () => {
  it("imports the website's pieces, newest first, without anything to send", async () => {
    const r = await importPieces(ws, { env, fetch: fake });
    expect(r.added.sort()).toEqual(["Tea with the Monk", "The Mountain Blessing"]);
    expect(readPieces(ws).map((p) => p.slug)).toEqual(["tea-with-the-monk", "the-mountain-blessing"]);
    const page = piecesPage(ws, env);
    expect(page.pieces.map((p) => p.state)).toEqual(["hidden", "on-site"]);
    expect(page.pieces[1].episodeCount).toBe(2);
    expect(page.pieces[1]).not.toHaveProperty("episodes");
    expect((await sendPieces(ws, {}, { env, fetch: fake })).status).toBe("up-to-date");
    // Importing again keeps what is here.
    savePiece(ws, "tea-with-the-monk", { titleJa: "僧との茶会" });
    await importPieces(ws, { env, fetch: fake });
    expect(readPieces(ws)[0].titleJa).toBe("僧との茶会");
  });

  it("sends a new reflection with the cover loaded here, in one commit, and keeps the episodes of a series", async () => {
    savePiece(ws, null, { title: "The Meaning of Ikigai", kind: "reflection", posted: "2026-01-05", caption: { en: "Ikigai isn't something you find.", ja: "生きがいは、見つけるものではありません。" }, reelUrl: "https://www.instagram.com/reel/DTI3PfmiLX4/" });
    saveCover(ws, "the-meaning-of-ikigai", "Ikigai cover.jpg", Buffer.from("jpeg-bytes"));
    savePiece(ws, "the-mountain-blessing", { family: "命の詩" });
    expect(() => saveCover(ws, "the-meaning-of-ikigai", "x.gif", Buffer.from("x"))).toThrow(/JPG, PNG or WEBP/);
    const preview = await sendPieces(ws, { preview: true }, { env, fetch: fake });
    expect(preview.status).toBe("preview");
    expect(preview.pieces.sort()).toEqual(["Tea with the Monk", "The Meaning of Ikigai", "The Mountain Blessing"]);
    calls.length = 0;
    const r = await sendPieces(ws, {}, { env, fetch: fake });
    expect(r.status).toBe("sent");
    expect(calls.filter((c) => c.method === "POST" && c.url.endsWith("/git/commits"))).toHaveLength(1);
    const treeCall = calls.find((c) => c.method === "POST" && c.url.endsWith("/git/trees"))!;
    const paths = (treeCall.body!.tree as { path: string }[]).map((t) => t.path);
    expect(paths.some((p) => /^public\/media\/stories\/reflections\/the-meaning-of-ikigai-[0-9a-f]{8}\.jpg$/.test(p))).toBe(true);
    expect(paths).toContain("content/stories/the-meaning-of-ikigai.json");
    const blobs = calls.filter((c) => c.method === "POST" && c.url.endsWith("/git/blobs")).map((c) => Buffer.from(String(c.body!.content), "base64").toString("utf8"));
    const series = JSON.parse(blobs.find((b) => b.includes('"the-mountain-blessing"'))!);
    expect(series.episodes).toHaveLength(2);
    expect(series.family).toBe("命の詩");
    const ikigai = JSON.parse(blobs.find((b) => b.includes('"the-meaning-of-ikigai"'))!);
    expect(ikigai.reel.cover).toMatch(/^\/media\/stories\/reflections\/the-meaning-of-ikigai-/);
    expect(ikigai).not.toHaveProperty("coverFile");
    expect(ikigai.caption.ja).toBe("生きがいは、見つけるものではありません。");
    expect(piecesPage(ws, env).pieces.every((p) => p.state !== "not-sent")).toBe(true);
    expect(readFileSync(path.join(ws.dir, "stories", "pieces", "the-meaning-of-ikigai", "cover.jpg"), "utf8")).toBe("jpeg-bytes");
    // after Send the page still shows the cover from Lyric Studio, without waiting for the website
    expect(piecesPage(ws, env).pieces.find((p) => p.slug === "the-meaning-of-ikigai")!.localCover).toBe(true);
    expect(coverBytes(ws, "the-meaning-of-ikigai")!.bytes.toString("utf8")).toBe("jpeg-bytes");
  });

  it("will not send a piece shown on the website without a cover", async () => {
    savePiece(ws, null, { title: "The Name of the Crane", published: true });
    const r = await sendPieces(ws, {}, { env, fetch: fake });
    expect(r.status).toBe("blocked");
    expect(r.summary).toMatch(/cover picture/);
  });
});
