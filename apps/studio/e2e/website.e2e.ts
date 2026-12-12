// Browser test (needs a studio build, FFmpeg and Playwright, as videos-post.e2e.ts): the Publish stage (8 Dec 2026).
// The rail's 5th stage; its checklist (what is missing opens the right tab), the story saved as typed, the one-time
// setup without a token, and the button off until the checklist is done.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { openWorkspace } from "@lyric/db";
import { findOrCreateSongProject, songPathsById } from "@lyric/video/node";

const root = mkdtempSync(path.join(os.tmpdir(), "lyric-e2e-website-"));
const wsDir = path.join(root, "workspace");
const port = 3241;
const base = `http://127.0.0.1:${port}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ffmpeg = process.env.FFMPEG_PATH ?? "ffmpeg";
let failures = 0;
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures += 1;
};

async function main() {
  const song = path.join(root, "Wedding Day.wav");
  execFileSync(ffmpeg, ["-y", "-v", "error", "-f", "lavfi", "-i", "sine=frequency=220:duration=6", song]);
  const ws = openWorkspace(wsDir);
  const sp = await findOrCreateSongProject(ws, song);
  const paths = songPathsById(ws, sp.project.id);
  writeFileSync(paths.lyricsTxt, "Morning light\n\n* And today is yours\n");
  ws.close();

  const env = { ...process.env, WORKSPACE_DIR: wsDir, NEXT_TELEMETRY_DISABLED: "1" };
  delete env.WEBSITE_GITHUB_TOKEN;
  const server = spawn(process.execPath, [path.join(path.dirname(require.resolve("next/package.json")), "dist", "bin", "next"), "start", "-p", String(port), "-H", "127.0.0.1"], {
    cwd: path.resolve(__dirname, ".."),
    env,
    stdio: "ignore",
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let playwright: any;
  try {
    playwright = require("playwright"); // eslint-disable-line @typescript-eslint/no-require-imports -- found through NODE_PATH, not a dependency
  } catch {
    throw new Error("Playwright is not installed here: this browser test runs in the cloud check.");
  }
  try {
    for (let i = 0; i < 120; i++) {
      if (await fetch(`${base}/api/health`).then((r) => r.ok).catch(() => false)) break;
      await sleep(500);
    }
    const browser = await playwright.chromium.launch();
    const page = await (await browser.newContext({ viewport: { width: 1400, height: 1000 } })).newPage();
    await page.goto(`${base}/songs/${sp.project.id}?tab=publish`);
    await page.waitForSelector("[data-publish-checklist]");
    const numbers = await page.$$eval("[data-rail] [data-stage-number]", (e: Element[]) => e.map((x) => x.textContent).join(","));
    check(numbers === "1,2,3,4,5" && !!(await page.$("[data-stage=publish][aria-current=step]")), `Publish is the rail's 5th stage, open (${numbers})`);
    const status = await page.textContent("[data-work-status=publish]");
    check(/3 to do/.test(status ?? ""), `the stage line counts what is needed (${status?.trim()})`);
    const state = await page.$$eval("[data-check]", (e: Element[]) => e.map((x) => `${x.getAttribute("data-check")}=${x.getAttribute("data-done")}`).join(" "));
    check(state === "cover=false lyrics=true spotify=false video=false apple=false youtube=false story=false behindTheScenes=false", `the checklist (${state})`);
    check(await page.isDisabled("[data-publish-button]"), "Publish is off (no token, checklist not done)");
    check(!!(await page.$("[data-publish-setup]")), "the one-time setup is shown");
    check(!!(await page.$("[data-publish-stories] a[href='/stories']")), "the story is written in Stories");
    await page.fill("[data-story-input=behindTheScenes]", "Written at the piano.");
    await page.click("[data-publish-stories]"); // leaving the box saves it
    await page.waitForSelector("[data-story-note=behindTheScenes]");
    const file = path.join(paths.root, ".studio", "website.json");
    check(existsSync(file) && JSON.parse(readFileSync(file, "utf8")).behindTheScenes === "Written at the piano.", "behind the scenes is saved with the song");
    await page.waitForSelector("[data-check=behindTheScenes][data-done=true]");
    check(true, "behind the scenes is ticked");
    if (process.env.E2E_SHOT) await page.screenshot({ path: process.env.E2E_SHOT, fullPage: true });
    await page.click("[data-check-fix=spotify]");
    await page.waitForSelector("[data-links]");
    check(!!(await page.$("[data-stage=prepare][aria-current=step]")), "Open on a missing link goes to Song Details");
    await browser.close();
  } finally {
    server.kill();
    rmSync(root, { recursive: true, force: true });
  }
  if (failures) throw new Error(`${failures} check(s) failed`);
  console.log("website e2e: all checks passed");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
