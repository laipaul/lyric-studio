// Browser test of Bouquets (11 Dec 2026; needs a studio build, FFmpeg and Playwright; the painter is the stand-in:
// LYRIC_GENERATE_STUB, nothing is sent anywhere):
//   npx tsx apps/studio/e2e/bouquets.e2e.ts
// The Bouquets page in the top menu: Import from website (a small website folder, WEBSITE_DIR) brings the bouquets,
// the weeks and the song's bouquets; a new bouquet from a picture; Make pack with both models; Lock; the weekly
// collections (Plan the next Monday, Save); the song's bouquets on Prepare → Assets.
// BOUQUETS_SITE=<a website folder> imports that site instead (the real one, for screenshots); BOUQUETS_SHOTS=<folder>
// saves screenshots there.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { openWorkspace } from "@lyric/db";
import { createSong, readRecipe, songPathsById } from "@lyric/video/node";

const root = mkdtempSync(path.join(os.tmpdir(), "lyric-e2e-bouquets-"));
const wsDir = path.join(root, "workspace");
const port = 3197;
const base = `http://127.0.0.1:${port}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ffmpeg = (...args: string[]) => execFileSync(process.env.FFMPEG_PATH ?? "ffmpeg", ["-y", "-v", "error", ...args]);
const shots = process.env.BOUQUETS_SHOTS;
let failures = 0;
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures += 1;
};

function smallSite(dir: string) {
  for (const d of ["content/bouquets", "content/weekly", "content/songs", "public/media/card"]) mkdirSync(path.join(dir, d), { recursive: true });
  for (const [slug, name, colour] of [["2026-w50-white-peony", "White peonies", "white"], ["red-rose", "Red roses", "red"], ["sun", "Little sunflowers", "yellow"]]) {
    for (const s of ["open", "half", "closed"]) ffmpeg("-f", "lavfi", "-i", `color=c=${colour}:s=81x91`, "-frames:v", "1", path.join(dir, `public/media/card/${slug}-${s}.webp`));
    ffmpeg("-f", "lavfi", "-i", `color=c=${colour}:s=24x27`, "-frames:v", "1", path.join(dir, `public/media/card/thumb-${slug}.webp`));
    writeFileSync(path.join(dir, `content/bouquets/${slug}.json`), JSON.stringify({ name, slug, meaning: "Joy", active: true, petal: "#efe6d6", open: `/media/card/${slug}-open.webp`, half: `/media/card/${slug}-half.webp`, closed: `/media/card/${slug}-closed.webp`, thumb: `/media/card/thumb-${slug}.webp` }));
  }
  writeFileSync(path.join(dir, "content/weekly/2026-12-14.json"), JSON.stringify({ week: "2026-12-14", name: "Winter Light", story: "Whites", approved: true, bouquets: ["2026-w50-white-peony", "red-rose", "sun"] }));
  writeFileSync(path.join(dir, "content/songs/wedding-day.json"), JSON.stringify({ title: "Wedding Day", slug: "wedding-day", giftBouquet: "2026-w50-white-peony", leadBouquets: ["2026-w50-white-peony", "red-rose"], source: { lyricStudio: "Life Lyrics/Wedding Day" } }));
}

async function main() {
  const lyrics = path.join(root, "lyrics.txt");
  writeFileSync(lyrics, "Hold on to me\n* You're beautiful\n");
  const song = path.join(root, "Wedding Day.wav");
  ffmpeg("-f", "lavfi", "-i", "sine=frequency=330:duration=4", song);
  const ws = openWorkspace(wsDir);
  const { id } = await createSong(ws, { song, lyrics, artist: "Life Lyrics", title: "Wedding Day" });
  ws.close();
  const site = process.env.BOUQUETS_SITE ?? path.join(root, "site");
  if (!process.env.BOUQUETS_SITE) smallSite(site);
  const photo = process.env.BOUQUETS_PHOTO ?? path.join(root, "my bouquet.jpg");
  if (!existsSync(photo)) ffmpeg("-f", "lavfi", "-i", "color=c=0x1c1a1c:s=400x500", "-vf", "drawbox=x=100:y=80:w=200:h=260:color=0x9fb8e0:t=fill", "-frames:v", "1", photo);
  if (shots) mkdirSync(shots, { recursive: true });

  const env: NodeJS.ProcessEnv = { ...process.env, WORKSPACE_DIR: wsDir, WEBSITE_DIR: site, NEXT_TELEMETRY_DISABLED: "1", LYRIC_GENERATE_STUB: "1" };
  delete env.WEBSITE_GITHUB_TOKEN;
  const server = spawn(process.execPath, [path.join(path.dirname(require.resolve("next/package.json")), "dist", "bin", "next"), "start", "-p", String(port), "-H", "127.0.0.1"], { cwd: path.resolve(__dirname, ".."), env, stdio: "ignore" });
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
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const shot = async (name: string, full = false) => shots && (await page.screenshot({ path: path.join(shots, `${name}.png`), fullPage: full }));

    await page.goto(`${base}/`);
    await page.getByRole("link", { name: "Bouquets" }).click();
    await page.waitForSelector("[data-bouquets-page]");
    check(true, "the Bouquets page opens from the top menu");

    // Import from website.
    await page.click("[data-bouquets-import]");
    await page.waitForSelector("[data-bouquets-note]", { timeout: 120_000 });
    const n = await page.locator("[data-bouquet]").count();
    check(n >= 3, `Import from website brings the bouquets (${n})`);
    check(/week/.test((await page.textContent("[data-bouquets-note]")) ?? ""), "and says what came in");
    await page.waitForTimeout(800);
    await shot("1 Bouquets page", false);

    // A new bouquet from a picture.
    await page.click("[data-new-bouquet]");
    await page.setInputFiles("[data-new-bouquet-dialog] input[type=file]", photo);
    await page.fill("[data-new-bouquet-dialog] input[aria-label=Name]", "Winter blue");
    await page.fill("[data-new-bouquet-dialog] input[aria-label=Meaning]", "Calm");
    await page.fill("[data-new-bouquet-dialog] textarea", "pale blue hydrangea, white roses and silver eucalyptus");
    await page.click("[data-create-bouquet]");
    await page.waitForSelector("[data-bouquet-page=winter-blue]");
    check(true, "a new bouquet opens its card");
    await page.selectOption("[data-bouquet-make] select", "both");
    check(/\$0\.58/.test((await page.textContent("[data-make-pack]")) ?? ""), "Make pack shows the cost first (both models: $0.58)");
    await page.click("[data-make-pack]");
    await page.waitForSelector("[data-bouquet-job=done]", { timeout: 120_000 });
    check((await page.locator("[data-tries=open] button").count()) === 2, "Compare both: two tries of the open bouquet, one per model");
    await page.waitForTimeout(500);
    await shot("2 Bouquet card - pack made");

    // The big viewer: click a picture; arrows, zoom, side by side; pictures to compare, one used as a try.
    await page.click("[data-view-big=open]");
    await page.waitForSelector("[data-picture-viewer]");
    const title = async () => (await page.textContent("[data-viewer-title]")) ?? "";
    check(/Open · in use/.test(await title()), "clicking the open bouquet shows it full screen");
    await page.keyboard.press("ArrowRight");
    check(/Open · Nano Banana/.test(await title()), "→ goes to the next picture (a try)");
    await page.keyboard.press("+");
    check(((await page.textContent("[data-viewer-zoom]")) ?? "") === "140%", "+ zooms in");
    await page.click("[data-viewer-split]");
    check((await page.locator("[data-viewer-pane]").count()) === 2, "Side by side shows two pictures");
    check(new Set(await page.locator("[data-viewer-pane] img").evaluateAll((x: HTMLImageElement[]) => x.map((i) => i.src))).size === 2, "and two different ones");
    await shot("5 Viewer - side by side");
    await page.keyboard.press("Escape");
    check((await page.locator("[data-picture-viewer]").count()) === 0, "Esc closes the viewer");
    const pics = ["WaveSpeed Nano Banana Pro.png", "Seedream 4.5.jpg"].map((f, i) => {
      const p = path.join(root, f);
      ffmpeg("-f", "lavfi", "-i", `color=c=${i ? "0x8899cc" : "0xaabbee"}:s=200x250`, "-frames:v", "1", p);
      return p;
    });
    await page.setInputFiles("[data-bouquet-compare] input[type=file]", pics);
    await page.waitForFunction(() => document.querySelectorAll("[data-compare-pictures] button").length === 2);
    check(true, "Add pictures puts two pictures to compare on the card");
    await page.click("[data-compare-side-by-side]");
    check(/Seedream 4\.5.*WaveSpeed Nano Banana Pro/.test(await title()), "Side by side starts with the pictures to compare");
    await page.click("[data-viewer-pane='0'] [data-viewer-action]");
    await page.waitForSelector("[data-bouquet-job=done]", { timeout: 60_000 });
    await page.waitForFunction(() => document.querySelectorAll("[data-tries=open] button").length === 3);
    check(true, "Use as the open bouquet makes a compare picture a try, in use");
    await page.click("[data-bouquet-lock]");
    await page.waitForSelector("[data-bouquet-status=locked]");
    check(true, "Lock v1");

    // The song's bouquets (imported from the site's page) on Prepare → Assets.
    await page.goto(`${base}/songs/${id}?tab=assets`);
    await page.waitForSelector("[data-song-bouquets]");
    check((await page.locator("[data-song-bouquet]").count()) >= 2, "the song's bouquets came in with the import");
    await page.selectOption("[data-song-bouquets] select", "winter-blue");
    await page.click("[data-song-bouquets] button:has-text('Add')");
    await page.waitForSelector("[data-song-bouquet=winter-blue]");
    await page.locator("[data-song-bouquets]").scrollIntoViewIfNeeded();
    if (shots) await page.locator("[data-song-bouquets]").screenshot({ path: path.join(shots, "4 Song Assets - bouquets.png") });
    const w = openWorkspace(wsDir);
    check((readRecipe(songPathsById(w, id).recipe).bouquets ?? []).includes("winter-blue"), "song.json keeps the song's bouquets");
    w.close();

    // Weekly collections: plan the next Monday by the rules, save it.
    await page.goto(`${base}/bouquets`);
    await page.click("[data-bouquets-tab=weeks]");
    await page.click("[data-week-plan]");
    await page.waitForSelector("[data-week-editor]");
    check((await page.locator("[data-week-item]").count()) >= 3, "Plan the next Monday suggests a week");
    await page.waitForTimeout(500);
    await shot("3 Weekly collections - planning", true);
    await page.click("[data-week-save]");
    await page.waitForSelector("[data-week-editor]", { state: "detached" });
    check((await page.locator("[data-week]").count()) >= 2, "the week is saved");

    await browser.close();
  } finally {
    server.kill();
    rmSync(root, { recursive: true, force: true });
  }
  if (failures) throw new Error(`${failures} check(s) failed`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
