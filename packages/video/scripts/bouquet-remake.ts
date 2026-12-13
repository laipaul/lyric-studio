// pnpm bouquet-remake <slug> "<flowers>|-" "<reference picture>|current" [--yes]: a bouquet's website pictures made
// again in the house style (big blooms since 13 Dec 2026) from a reference: a picture, or "current" = its own open
// cut-out of the version in use. "-" keeps its flowers text. The old house reference bouquets are not sent.
// Sets the flowers text and the reference, starts a new draft version (the locked one stays in use on the website),
// and paints open, half and closed with Nano Banana Pro plus their cutouts. Nothing is locked or sent: Paul looks at
// the new version in Lyric Studio → Bouquets, then Lock and Send to website as usual.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { openWorkspace, resolveWorkspaceDir } from "@lyric/db";

import { estimate, latest, usable } from "../src/bouquets";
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
  const cur = (() => { for (const f of ["open.png", "open_cut2x.webp", "open_cut.webp"]) { const p = path.join(bouquetDir(ws.dir, slug), `v${usable(b).n}`, f); if (existsSync(p)) return p; } return ""; })();
  const ref = picture === "current" ? cur : path.isAbsolute(picture) ? picture : path.join(bouquetDir(ws.dir, slug), picture);
  const text = flowers === "-" ? b.flowers : flowers;
  if (!existsSync(ref)) throw new Error(`No picture at ${ref}`);
  const views = ["open", "half", "closed"] as const;
  const e = estimate([...views], "pro", b.featured);
  console.log(`${b.name}: v${latest(b).n + (latest(b).status === "locked" ? 1 : 0)} from ${path.relative(ws.dir, ref)}`);
  console.log(`Flowers: ${text || "(none written: from the picture and the name)"}`);
  console.log(`${e.lines.join(", ")} = about $${e.usd.toFixed(2)}`);
  if (!keyFor("wavespeed")) throw new Error("No WAVESPEED_API_KEY in D:\\videomaker\\.env. Nothing was sent.");
  if (!yes) console.log("\nOnly checked, nothing was changed or sent. Run it again with --yes at the end.");
  else {
    if (text !== b.flowers) updateBouquet(ws.dir, slug, { flowers: text });
    // a copy: setReference keeps the old reference aside, and the current cut-out must not move
    setReference(ws.dir, slug, readFileSync(ref), `reference${path.extname(ref)}`);
    if (latest(readBouquet(ws.dir, slug)).status === "locked") newVersion(ws.dir, slug);
    const s = startMake(ws, slug, { views: [...views], model: "pro", capUsd: 1, styleRefs: false });
    console.log("Painting (usually 2 to 4 minutes)…");
    await runMake(ws.dir, slug, { views: s.views, model: "pro", styleRefs: false });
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
