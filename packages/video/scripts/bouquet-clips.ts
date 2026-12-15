// pnpm bouquet-clips [slug ...] [--branch <name>] [--dry]: a beat-cut clip for every bouquet line of the website's song
// pages (all pages with bouquet lines, or the slugs given), written to the site in one commit
// (src/node/bouquet-clips.ts). --dry: plans the cuts, makes and sends nothing.
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { openWorkspace, resolveWorkspaceDir } from "@lyric/db";

import { makeBouquetClips } from "../src/node/bouquet-clips";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const envFile = process.env.LYRIC_ENV_FILE || path.join(root, ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile); // never overrides what is already set; the token is never printed

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const bi = args.indexOf("--branch");
const branch = bi >= 0 ? args[bi + 1] : undefined;
const slugs = args.filter((a, i) => a !== "--dry" && a !== "--branch" && (bi < 0 || i !== bi + 1));
const ws = openWorkspace(resolveWorkspaceDir());
try {
  const r = await makeBouquetClips(ws, slugs, { dryRun: dry }, { branch });
  for (const s of r.songs) {
    console.log(`\n${s.title} (${s.slug})${s.same ? `, ${s.same} unchanged` : ""}`);
    for (const m of s.made) console.log(`  ${m.clip.from.toFixed(2)} → ${m.clip.to.toFixed(2)}  sung at ${m.at.toFixed(2)}  (${(m.clip.to - m.clip.from).toFixed(1)} s)  ${m.lines.replace(/\n/g, " / ")}`);
    for (const k of s.skipped) console.log(`  SKIPPED: ${k.why}: ${k.lines.replace(/\n/g, " / ")}`);
  }
  console.log(`\n${r.summary} Branch ${r.branch}.${r.commitUrl ? ` ${r.commitUrl}` : dry ? " (dry run: nothing sent)" : " Nothing to send."}`);
} finally {
  ws.close();
}
