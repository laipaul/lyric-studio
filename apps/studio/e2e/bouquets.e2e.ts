// Browser test of Bouquets (11 Dec 2026; needs a studio build, FFmpeg and Playwright; the painter is the stand-in:
// LYRIC_GENERATE_STUB, nothing is sent anywhere):
//   npx tsx apps/studio/e2e/bouquets.e2e.ts
// The Bouquets page in the top menu: Import from website (a small website folder, WEBSITE_DIR) brings the bouquets,
// the weeks and the song's bouquets; a new bouquet from a picture; Make pack with both models; Lock; the weekly
// collections (Plan the next Monday, Save); the song's bouquets on Song → Assets.
// BOUQUETS_SITE=<a website folder> imports that site instead (the real one, for screenshots); BOUQUETS_SHOTS=<folder>
// saves screenshots there. The website's pages for Preview on card / in the picker come from a small stand-in server, or
// from a built site (BOUQUETS_CARD_DIST=<life-lyrics-website\dist>).
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import http from "node:http";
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

// The website's love card and song page, as small as the patching needs (or a built site's files).
function cardSiteServer(port: number): http.Server {
  const dist = process.env.BOUQUETS_CARD_DIST;
  const TYPES: Record<string, string> = { html: "text/html", js: "text/javascript", css: "text/css", webp: "image/webp", jpg: "image/jpeg", png: "image/png", mp3: "audio/mpeg", svg: "image/svg+xml", woff2: "font/woff2" };
  return http
    .createServer((req, res) => {
      const p = decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname);
      if (dist) {
        let f = path.join(dist, p);
        if (existsSync(f) && statSync(f).isDirectory()) f = path.join(f, "index.html");
        if (!f.startsWith(dist) || !existsSync(f)) return void res.writeHead(404).end();
        res.writeHead(200, { "Content-Type": TYPES[f.split(".").pop() ?? ""] ?? "application/octet-stream" }).end(readFileSync(f));
        return;
      }
      if (p === "/songs/wedding-day/for/")
        return void res.writeHead(200, { "Content-Type": "text/html" }).end(`<!doctype html><html><head><title>Card</title></head><body><div data-giftpage><div class="g-closed"><button class="bq" data-open><img data-bq="closed"></button></div><div class="g-open" hidden><script type="application/json" class="bouquets">{"rose":{"n":"Garden roses","p":"#fff","closed":"/a.webp","half":"/a.webp","open":"/a.webp"}}</script><img class="g-flowers" data-bq="open"></div></div></body></html>`);
      if (p === "/songs/wedding-day/")
        return void res.writeHead(200, { "Content-Type": "text/html" }).end(`<!doctype html><html><head><title>Song</title></head><body><form><fieldset class="flowers"><script type="application/json" class="weekly">{"weeks":[],"fb":["rose"]}</script><div class="fl-row lead"><label class="fl" data-fl="rose"><input type="radio" name="flowers" value="rose"><img src="/a.webp"><b>Garden roses</b></label></div><details class="fl-more"><summary data-wk-more>See all</summary><div class="fl-row"></div></details></fieldset></form></body></html>`);
      res.writeHead(404).end();
    })
    .listen(port, "127.0.0.1");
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

  const cardServer = cardSiteServer(port + 1);
  const env: NodeJS.ProcessEnv = { ...process.env, WORKSPACE_DIR: wsDir, WEBSITE_DIR: site, NEXT_TELEMETRY_DISABLED: "1", LYRIC_GENERATE_STUB: "1", BOUQUET_CARD_SITE: `http://127.0.0.1:${port + 1}` };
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
    await page.click("[data-menu=Website]");
    await page.click("[data-menu-tile=Bouquets]");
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

    // Videos: the Opening and the Loop (the stand-in), shown on the card and in the big viewer with frame steps.
    for (const kind of ["opening", "loop"]) {
      check(/\$0\.71/.test((await page.textContent(`[data-make-clip=${kind}]`)) ?? ""), `${kind} video shows its cost first (Kling 4.0, 5 s: $0.71)`);
      await page.click(`[data-make-clip=${kind}]`);
      await page.waitForSelector(`[data-clip=${kind}] video`, { timeout: 120_000 });
    }
    check(true, "the Opening and the Loop videos are made and shown");
    await page.selectOption("[data-bouquet-videos] select", "veo");
    check(/\$1\.60/.test((await page.textContent("[data-make-clip=opening]")) ?? ""), "Veo 3.1 through the half-open picture: two 4 s videos joined, $1.60");
    await page.uncheck("[data-opening-steps]");
    check(/\$1\.20/.test((await page.textContent("[data-make-clip=opening]")) ?? ""), "straight from wrapped to open: one 6 s video, $1.20");
    await page.check("[data-opening-steps]");
    check((await page.inputValue("[data-opening-style]")) === "fall", "the Opening starts with Paul's prompt: the paper falls away");
    await page.click("[data-make-clip=opening]");
    await page.waitForSelector("[data-clip-takes=opening] button:nth-child(2)", { timeout: 60_000 }).catch(async (e: Error) => { console.log("JOB:", await page.textContent("[data-bouquet-job]").catch(() => "")); throw e; });
    const veo = await page.locator("[data-clip=opening] video").evaluate(async (v: HTMLVideoElement) => {
      if (!v.videoWidth) await new Promise((r) => v.addEventListener("loadedmetadata", r, { once: true }));
      return v.videoWidth / v.videoHeight;
    });
    check(veo > 0.7, `the Veo take is cropped back to the bouquet's shape (${veo.toFixed(2)}), not 9:16`);
    const joinedLen = await page.locator("[data-clip=opening] video").evaluate((v: HTMLVideoElement) => v.duration);
    check(joinedLen > 7.8 && joinedLen < 8.05, `the two steps are joined into one video (${joinedLen.toFixed(2)} s), the half-open frame shown once`);
    check(/Paper falls away.*through half-open, take 2/.test((await page.getAttribute("[data-clip-takes=opening] button:nth-child(2)", "title")) ?? ""), "the take says how it was made");
    await page.click("[data-unuse-clip=opening]");
    await page.waitForSelector("[data-reuse-clip=opening]");
    check((await page.locator("[data-clip=opening] video").count()) === 0, "Don't use this video: the card goes back to its pictures, the takes are kept");
    await page.click("[data-reuse-clip=opening]");
    await page.waitForSelector("[data-clip=opening] video");
    check(true, "and the newest take can be used again");
    const takesBefore = await page.locator("[data-clip-takes=opening] button").count();
    await page.click("[data-remove-clips=opening]");
    await page.click("[data-remove-clips-yes=opening]");
    await page.waitForSelector("[data-restore-clips]");
    check((await page.locator("[data-clip=opening] video").count()) === 0, "Remove videos takes every Opening take off the bouquet (kept aside in _removed)");
    await page.click("[data-restore-clips]");
    await page.waitForSelector("[data-clip=opening] video");
    check((await page.locator("[data-clip-takes=opening] button").count()) === takesBefore, `Restore brings them all back (${takesBefore} takes)`);
    await page.click("[data-view-big=clip-opening]");
    await page.waitForSelector("[data-viewer-video]");
    await page.click("[data-viewer-playpause]");
    const t0 = await page.locator("[data-viewer-video]").evaluate((v: HTMLVideoElement) => v.currentTime);
    await page.click("[data-viewer-frame-next]");
    await page.waitForTimeout(300);
    const t1 = await page.locator("[data-viewer-video]").evaluate((v: HTMLVideoElement) => v.currentTime);
    check(t1 > t0, "a frame forward moves the video on");
    await page.keyboard.press("Escape");

    // Videos at the same time: Make all starts each panel's video at once; they show in Tasks.
    await page.selectOption("[data-bouquet-videos] select", "kling");
    await page.click("[data-make-all-clips]");
    await page.waitForSelector("[data-clip-making]", { timeout: 10_000 }).catch(() => undefined);
    await page.click("button:has-text('Tasks')");
    check((await page.locator("[data-bouquet-task=winter-blue]").count()) >= 2, "Make all: the videos show in Tasks, each its own");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("[data-clip-making]"), undefined, { timeout: 120_000 });
    check((await page.locator("[data-clip-takes=loop] button").count()) === 2, "a second Loop take came in while the Opening was being made");

    // Sharp copies (the stand-in upscaler): 1620 x 1820 copies, shown on the card for sharp screens.
    await page.click("[data-make-sharp]");
    await page.waitForSelector("[data-sharp=yes]", { timeout: 120_000 });
    check(true, "Sharp copies are made");

    // Preview on card: the website's card with this bouquet, A and B side by side.
    await page.click("[data-preview-card]");
    await page.waitForSelector("[data-card-preview] [data-card-frame]");
    const frame = page.frameLocator("[data-card-frame]").first();
    await frame.locator(".g-flowers").first().waitFor({ state: "attached", timeout: 30_000 });
    const data = JSON.parse((await frame.locator("script.bouquets").textContent()) ?? "{}");
    check(String(data["winter-blue"]?.open ?? "").includes("/api/bouquets/winter-blue/file/"), "the card shows this bouquet's pictures from Lyric Studio");
    check((await frame.locator("video.studio-clip").count()) === 2, "and its Opening and Loop videos");
    // (the stand-in card has no site script to set the pictures: set one as the site would)
    await frame.locator("img.g-flowers").evaluate((im: HTMLImageElement) => im.setAttribute("src", JSON.parse(document.querySelector("script.bouquets")!.textContent!)["winter-blue"].open));
    await page.waitForTimeout(300);
    check(/_cut2x\.webp 2x/.test((await frame.locator("img.g-flowers").getAttribute("srcset")) ?? ""), "the card uses the sharp copy on sharp screens");
    await page.click("[data-card-compare]");
    check((await page.locator("[data-card-frame]").count()) === 2, "Compare with… shows A and B side by side");
    check((await page.locator("[data-card-variant=a] option[value='v1@2']").count()) === 1, "each Opening take can be chosen on the card");
    await page.waitForTimeout(1500);
    await shot("6 Preview on card - A and B");
    await page.goto(`${base}/bouquets/winter-blue`);
    await page.waitForSelector("[data-bouquet-page=winter-blue]");
    await page.click("[data-bouquet-lock]");
    await page.waitForSelector("[data-bouquet-status=locked]");
    check(true, "Lock v1");
    await page.goto(`${base}/bouquets`);
    await page.waitForSelector("[data-bouquet=winter-blue]");
    const tile = page.locator("li:has([data-bouquet=winter-blue])");
    check((await tile.locator("[data-has='Opening video'], [data-has='Loop video']").count()) === 2, "the tile shows its Opening and Loop videos");
    check((await tile.locator("[data-website=unsent]").count()) === 1, "and Not on website yet");
    await page.click("[data-bouquet-filter=video]");
    check((await page.locator("[data-bouquet]").count()) === 1, "the With videos filter shows only it");
    await shot("7 Bouquets - badges and filters");

    // A locked bouquet still gets its Reels pictures (close-up, held by the bride): they are not part of Lock.
    await page.goto(`${base}/bouquets/red-rose`);
    await page.waitForSelector("[data-bouquet-page=red-rose]");
    check((await page.locator("[data-empty-view=held]").count()) === 1 && (await page.locator("a[href='/characters']:has-text('Lock a character first')").count()) === 1, "Held by the bride on a locked bouquet: clickable, says to lock a character first");
    await page.click("[data-make-view=closeup]");
    await page.waitForSelector("[data-view=closeup] img", { timeout: 60_000 });
    check((await page.locator("[data-bouquet-status=locked]").count()) >= 1, "a close-up is made on the locked v1, which stays locked");

    // The song's bouquets (imported from the site's page) on Song → Assets.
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
    const planned = await page.locator("[data-week-preview]").last().getAttribute("data-week-preview");
    await page.click(`[data-week-preview="${planned}"]`);
    await page.waitForSelector("[data-picker-preview] [data-card-frame]");
    const picker = page.frameLocator("[data-card-frame]");
    await picker.locator("fieldset.flowers").waitFor({ state: "attached", timeout: 30_000 });
    const weekly = JSON.parse((await picker.locator("script.weekly").textContent()) ?? "{}");
    check(weekly.weeks?.[0]?.b?.length >= 3, "Preview in the picker shows the collection as this week's");
    check((await picker.locator("label.fl img[src*='/api/bouquets/']").count()) >= 3, "with the pictures from Lyric Studio");

    check((await page.locator("[data-animate-all]").count()) === 0, "Animate all is switched off");

    await browser.close();
  } finally {
    server.kill();
    cardServer.close();
    rmSync(root, { recursive: true, force: true });
  }
  if (failures) throw new Error(`${failures} check(s) failed`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
