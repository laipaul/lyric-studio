// pnpm bouquet-remake <slug> "<flowers>" "<reference picture>" [--yes]: a bouquet's website pictures made again from a
// new reference (13 Dec 2026: Garden roses becomes the roses-only arrangement Paul chose from the editorial test).
// Sets the flowers text and the reference, starts a new draft version (the locked one stays in use on the website),
// and paints open, half and closed with Nano Banana Pro plus their cutouts. Nothing is locked or sent: Paul looks at
// the new version in Lyric Studio → Bouquets, then Lock and Send to website as usual.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { openWorkspace, resolveWorkspaceDir } from "@lyric/db";

import { estimate, latest } from "../src/bouquets";
import { keyFor } from "../src/node/animate";
import { bouquetDir, newVersion, readBouquet, runMake, setReference, startMake, updateBouquet } from "../src/node/bouquets";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const envFile = path.join(root, ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile); // never overrides what is already set; the key is never printed

const args = process.argv.slice(2);
const yes = args.includes("--yes");
const [slug, flowers, picture] = args.filter((a) => a !== "--yes");
const ws = openWorkspace(resolveWorkspaceDir());
try {
  if (!slug || !flowers || !picture) throw new Error('usage: pnpm bouquet-remake <slug> "<flowers>" "<reference picture>" [--yes]');
  const b = readBouquet(ws.dir, slug);
  const ref = path.isAbsolute(picture) ? picture : path.join(bouquetDir(ws.dir, slug), picture);
  if (!existsSync(ref)) throw new Error(`No picture at ${ref}`);
  const views = ["open", "half", "closed"] as const;
  const e = estimate([...views], "pro", b.featured);
  console.log(`${b.name}: v${latest(b).n + (latest(b).status === "locked" ? 1 : 0)} from ${path.relative(ws.dir, ref)}`);
  console.log(`Flowers: ${flowers}`);
  console.log(`${e.lines.join(", ")} = about $${e.usd.toFixed(2)}`);
  if (!keyFor("wavespeed")) throw new Error("No WAVESPEED_API_KEY in D:\\videomaker\\.env. Nothing was sent.");
  if (!yes) console.log("\nOnly checked, nothing was changed or sent. Run it again with --yes at the end.");
  else {
    updateBouquet(ws.dir, slug, { flowers });
    setReference(ws.dir, slug, readFileSync(ref), path.basename(ref));
    if (latest(readBouquet(ws.dir, slug)).status === "locked") newVersion(ws.dir, slug);
    const s = startMake(ws, slug, { views: [...views], model: "pro", capUsd: 1 });
    console.log("Painting (usually 2 to 4 minutes)…");
    await runMake(ws.dir, slug, { views: s.views, model: "pro" });
    const after = readBouquet(ws.dir, slug);
    const job = after.job;
    if (job?.status !== "done") throw new Error(`The make stopped: ${job?.error ?? job?.status ?? "unknown"}`);
    console.log(`Done: v${latest(after).n} (draft), about $${job.usd.toFixed(2)}. Open Lyric Studio → Bouquets → ${after.name} to see it.`);
  }
} catch (error) {
  console.error(`\nError: ${(error as Error).message}`);
  process.exitCode = 1;
} finally {
  ws.close();
}
