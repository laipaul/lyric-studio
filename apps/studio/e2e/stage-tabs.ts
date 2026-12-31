// The song page (31 Dec 2026): five stages, Song | Clips | Edit | Review | Publish, each with its tabs. Song: Assets · Lyrics
// Sync · Song Details; Clips: Creation; Edit: Storyboard · Shape · Make · Compare looks; Review: Videos · Post. The tab ids
// stay (assets, lyrics, details, clips = Storyboard, production = Creation, shape, generate).
// "Storyboard" here still means the Shape page (older tests); Edit → Storyboard is "Clips".
const STAGE_OF: Record<string, string> = { Assets: "song", Files: "song", Audio: "song", Lyrics: "song", "Lyrics Sync": "song", Details: "song", Texts: "song", "Song Details": "song", Creation: "clips", Clips: "edit", Style: "shape", Storyboard: "shape", Shape: "shape", Generate: "make", Make: "make", Videos: "review", Post: "review" };
const TAB_ID: Record<string, string> = { Assets: "assets", Files: "assets", Audio: "assets", Lyrics: "lyrics", "Lyrics Sync": "lyrics", Details: "details", Texts: "details", "Song Details": "details", Clips: "clips", Creation: "production", Videos: "videos", Post: "post" };

// A stage; "shape" and "make" (stages of their own before 31 Dec 2026) are tabs of Edit.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function openStage(page: any, stage: string): Promise<void> {
  if (stage !== "shape" && stage !== "make") return void (await page.click(`[data-stage=${stage}]`));
  await page.click("[data-stage=edit]");
  await page.click(stage === "shape" ? "[data-stage-tab=shape]" : "[data-make-tab=videos]");
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function openTab(page: any, tab: string): Promise<void> {
  await openStage(page, STAGE_OF[tab]);
  if (tab === "Generate" || tab === "Make") {
    await page.waitForSelector("[data-make-chips]");
    return;
  }
  if (STAGE_OF[tab] === "shape") {
    await page.waitForSelector("[data-shape]");
    return;
  }
  await page.click(STAGE_OF[tab] === "review" ? `[data-review-tab=${TAB_ID[tab]}]` : `[data-stage-tab=${TAB_ID[tab]}]`);
}

// Opens where a setting lives now (N1). Shape's tabs: look, part, pace, shots (old names: clips -> shots, auto -> part,
// theme -> look). The song's settings moved out of Shape: "song" / "details" -> Song → Song Details, "tempo" -> Song →
// Lyrics Sync, "collections" -> Edit → Storyboard, "make" -> Make → Make (the chips). The theme editor (fonts, effects, colour):
// Look → Edit theme (nothing is saved until saveTheme below); "fonts" also unfolds "Choose each font".
const SHAPE_TAB: Record<string, string> = { look: "look", theme: "look", part: "part", auto: "part", pace: "pace", shots: "shots", clips: "shots" };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function openPanel(page: any, id: string): Promise<void> {
  if (id === "song" || id === "details") {
    await openTab(page, "Details");
    await page.waitForSelector("[data-style-block=details]");
    return;
  }
  if (id === "tempo") {
    await openTab(page, "Lyrics");
    await page.waitForSelector("[data-style-block=timing]");
    return;
  }
  if (id === "collections") {
    // 11 Nov 2026: the shared collections are in the story line (cards), no longer checkboxes.
    await openTab(page, "Clips");
    await page.waitForSelector("[data-story-line]");
    return;
  }
  if (id === "make") {
    await openStage(page, "make");
    await page.waitForSelector("[data-make-chips]"); // the song's platforms and versions (11 Nov 2026)
    return;
  }
  const look = ["fonts", "effects", "colour"].includes(id);
  if (!(await page.$("[data-stage-tab=shape][aria-selected=true]"))) await openStage(page, "shape");
  // 11 Nov 2026: Shape's tabs are Settings | Shots; look / part / pace are folding sections of Settings.
  const section = look ? "look" : SHAPE_TAB[id];
  const tab = section === "shots" ? "shots" : "settings";
  if (look && (await page.$("[data-theme-editors]"))) return void (id === "fonts" && (await unfoldFonts(page)));
  if (!(await page.$(`[data-shape-panel=${tab}]`))) await page.click(`[data-shape-tab=${tab}]`); // the tab stays selected under Theme / Text / Analysis: a click goes back to it
  await page.waitForSelector(`[data-shape-panel=${tab}]`);
  if (tab === "settings") {
    const toggle = await page.waitForSelector(`[data-settings-toggle=${section}]`); // the song's settings loaded (Shape remounts after another stage)
    if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
    await page.waitForSelector(`[data-style-block=${section}]`, { state: "visible" });
  }
  if (!look) return;
  await page.click("[data-look-edit-theme]");
  await page.waitForSelector("[data-theme-editors]");
  if (id === "fonts") await unfoldFonts(page);
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function unfoldFonts(page: any): Promise<void> {
  const toggle = await page.waitForSelector("[data-fine-tune]");
  if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
}

// Shape's panel (N1 polish): a tab is always selected and its panel always shows; it can only be collapsed (the button
// on its edge), so the viewer takes the width. Text / Theme / Analysis first go back to the tab (their ×).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function collapsePanel(page: any): Promise<void> {
  if (await page.isVisible("[data-panel-close]")) await page.click("[data-panel-close]");
  if (await page.isVisible("[data-panel-collapse]")) await page.click("[data-panel-collapse]");
  await page.waitForSelector("[data-panel-expand]");
}

// The theme editor's "Save": the draft goes into the song's theme; the editor closes.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function saveTheme(page: any): Promise<void> {
  await page.click("[data-theme-save]");
  await page.waitForSelector("[data-theme-editors]", { state: "detached" });
}

// Kept for older tests: where the tempo is (Song → Lyrics Sync since N1; it was in Automatic).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function unfoldStyle(page: any): Promise<void> {
  await openPanel(page, "tempo");
}

// A setting's ⋯ menu item (lock, reset, per platform, use for all my songs): opens the menu, then clicks it.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function menuItem(page: any, field: string, item: string): Promise<void> {
  await page.click(`[data-row-menu="${field}"]`);
  await page.click(`[role=menuitem][${item}]`);
}
