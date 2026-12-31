// Browser test of Stories (12 Dec 2026; needs a studio build, FFmpeg and Playwright; nothing is sent anywhere):
//   npx tsx apps/studio/e2e/stories.e2e.ts
// The Stories page in the top menu: the EP's story first, then its songs, then singles; open one, write the
// inspiration, change the status (saved in the song's .studio\website.json); filters. STORIES_SHOTS=<folder> saves
// screenshots there. Import / Send to website are covered by packages/video/test/website.test.ts (a stand-in GitHub).
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { openWorkspace } from "@lyric/db";
import { createSong, songPathsById, writeRecipe, readRecipe } from "@lyric/video/node";

const root = mkdtempSync(path.join(os.tmpdir(), "lyric-e2e-stories-"));
const wsDir = path.join(root, "workspace");
const port = 3199;
const base = `http://127.0.0.1:${port}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ffmpeg = (...args: string[]) => execFileSync(process.env.FFMPEG_PATH ?? "ffmpeg", ["-y", "-v", "error", ...args]);
const shots = process.env.STORIES_SHOTS;
let failures = 0;
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures += 1;
};

async function main() {
  const lyrics = path.join(root, "lyrics.txt");
  writeFileSync(lyrics, "Hold on to me\n* You're beautiful\n");
  const ws = openWorkspace(wsDir);
  const ids: Record<string, string> = {};
  for (const [i, [title, ep]] of [["Wedding Day", "Perfect Day (The Wedding EP)"], ["Just Your Hand", "Perfect Day (The Wedding EP)"], ["Promise Me", ""]].entries()) {
    const song = path.join(root, `${title}.wav`);
    ffmpeg("-f", "lavfi", "-i", `sine=frequency=${330 + 110 * i}:duration=3`, song);
    const { id } = await createSong(ws, { song, lyrics, artist: "Life Lyrics", title });
    ids[title] = id;
    const paths = songPathsById(ws, id);
    if (ep) writeRecipe(paths.recipe!, { ...readRecipe(paths.recipe!), ep });
  }
  const files = new Map(Object.values(ids).map((id) => [id, path.join(songPathsById(ws, id).root, ".studio", "website.json")]));
  const wf = (id: string) => files.get(id)!;
  const put = (id: string, v: unknown) => (mkdirSync(path.dirname(wf(id)), { recursive: true }), writeFileSync(wf(id), JSON.stringify(v)));
  put(ids["Wedding Day"], { inspiration: "The morning she's getting ready for her wedding.", story: "Every wedding has a moment nobody photographs.\n\n> You don't have to be perfect. You only have to be you.", storyStatus: "final", sitePages: ["wedding-day"] });
  put(ids["Just Your Hand"], { inspiration: "Expressing the love before the I do.", story: "What would you say to the person you're about to marry?\n\n> You don't have to be who I dreamed you'd be, and who you are is enough for me.", storyStatus: "suggested", sitePages: ["just-your-hand"] });
  mkdirSync(path.join(wsDir, "stories", "eps"), { recursive: true });
  writeFileSync(path.join(wsDir, "stories", "eps", "Perfect Day (The Wedding EP).json"), JSON.stringify({ ep: "Perfect Day (The Wedding EP)", inspiration: "The story of the bride on the morning of her big day.", story: "I wanted to tell the story of a wedding day through the eyes of a bride.", storyStatus: "final" }));
  ws.close();
  if (shots) mkdirSync(shots, { recursive: true });

  const env: NodeJS.ProcessEnv = { ...process.env, WORKSPACE_DIR: wsDir, NEXT_TELEMETRY_DISABLED: "1" };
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
    await page.goto(`${base}/`);
    await page.click("[data-menu=Website]");
    await page.click("[data-menu-tile=Stories]");
    await page.waitForSelector("[data-stories-page]");
    check(true, "the Stories page opens from the top menu");
    const order = await page.$$eval("[data-story-item]", (e: Element[]) => e.map((x) => x.getAttribute("data-story-name")).join(" | "));
    check(order === "Perfect Day (The Wedding EP) | Just Your Hand | Wedding Day | Promise Me", `the EP first, then its songs, then singles (${order})`);
    const badge = async (name: string) => page.textContent(`[data-story-name="${name}"] [data-story-badge]`);
    check((await badge("Just Your Hand")) === "Suggestion to review" || (await badge("Just Your Hand")) === "Not sent yet", `a suggestion is marked (${await badge("Just Your Hand")})`);
    check((await badge("Promise Me")) === "No inspiration yet", "a song without a story asks for its sentence");
    check(await page.isDisabled("[data-stories-send]"), "Send to website is off without the token");

    await page.click(`[data-story-name="Just Your Hand"] [data-story-toggle]`);
    await page.waitForSelector(`[data-story-name="Just Your Hand"] [data-story-editor]`);
    await page.click(`[data-story-name="Just Your Hand"] [data-story-status=final]`);
    await page.waitForSelector(`[data-story-name="Just Your Hand"] [data-story-status=final][aria-pressed=true]`);
    check(JSON.parse(readFileSync(wf(ids["Just Your Hand"]), "utf8")).storyStatus === "final", "Final is saved with the song");
    check(!!(await page.$(`[data-story-name="Just Your Hand"] [data-jen-ask=suggest]`)), "Ask Jen is under the story");
    if (shots) await page.screenshot({ path: path.join(shots, "Stories page.png") });

    await page.click(`[data-story-name="Promise Me"] [data-story-toggle]`);
    await page.fill(`[data-story-name="Promise Me"] [data-story-input=inspiration]`, "A night on the Pont des Arts.");
    await page.click(`[data-story-name="Promise Me"] [data-story-input=story]`); // leaving the box saves it
    await page.waitForSelector(`[data-story-name="Promise Me"] [data-story-saved]`);
    check(JSON.parse(readFileSync(wf(ids["Promise Me"]), "utf8")).inspiration === "A night on the Pont des Arts.", "the inspiration is saved as typed");
    check((await badge("Promise Me")) === "Inspiration only", "then the song waits for its story");

    // The EP picker and an EP's name in the search show all its songs (12 Dec 2026, Paul: "search by EP or by song").
    await page.selectOption("[data-ep-filter]", "Perfect Day (The Wedding EP)");
    const inEp = await page.$$eval("[data-story-item]", (e: Element[]) => e.map((x) => x.getAttribute("data-story-name")).join(" | "));
    check(inEp === "Perfect Day (The Wedding EP) | Just Your Hand | Wedding Day", `the EP picker shows that EP and its songs (${inEp})`);
    if (shots) await page.screenshot({ path: path.join(shots, "Stories - EP picker.png") });
    await page.selectOption("[data-ep-filter]", "");
    await page.fill("[data-stories-page] input[placeholder^=Search]", "wedding ep");
    const byName = await page.locator("[data-story-item]").count();
    check(byName === 3, `typing the EP's name shows all its songs (${byName})`);
    await page.fill("[data-stories-page] input[placeholder^=Search]", "");
    await page.goto(`${base}/`);
    await page.waitForSelector("[data-ep-filter]");
    await page.selectOption("[data-ep-filter]", "Perfect Day (The Wedding EP)");
    await sleep(300);
    const libText = await page.innerText("main");
    check(!!libText?.includes("Wedding Day") && !!libText?.includes("Just Your Hand") && !libText?.includes("Promise Me"), "the Library's EP picker shows only that EP's songs");
    if (shots) await page.screenshot({ path: path.join(shots, "Library - EP picker.png") });
    await page.goto(`${base}/stories`);
    await page.waitForSelector("[data-stories-page]");

    await page.click("[data-stories-filter=write]");
    const toWrite = await page.locator("[data-story-item]").count();
    check(toWrite === 1, `To write shows only the songs without a story (${toWrite})`);
    await browser.close();
  } finally {
    server.kill();
  }
}

main()
  .catch((e) => {
    console.error(e);
    failures += 1;
  })
  .finally(() => {
    rmSync(root, { recursive: true, force: true });
    if (failures) {
      console.log(`${failures} check(s) failed`);
      process.exit(1);
    }
    console.log("all checks passed");
  });
