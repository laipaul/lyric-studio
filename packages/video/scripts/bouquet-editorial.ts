// pnpm bouquet-editorial <slug> [<slug> ...] [--close|--medium [--angle=N]] [--yes]: the editorial still-life test (Paul, 13 Dec 2026).
// Repaints a bouquet's open picture as a dark-studio magazine still life (Nano Banana Pro edit, 4:5, Paul's three
// style references in scripts/bouquet-editorial/). The result goes to WORKSPACE_DIR\bouquets\<slug>\editorial\
// editorial_<k>.png, a new file each run: nothing existing is touched, the cut-outs stay as they are.
// Without --yes it only says what it would paint and what it costs. The key is WAVESPEED_API_KEY in D:\videomaker\.env.
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { resolveWorkspaceDir } from "@lyric/db";

import { MODELS, usable } from "../src/bouquets";
import { keyFor } from "../src/node/animate";
import { bouquetDir, readBouquet, waveSpeedPainter } from "../src/node/bouquets";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "..", "..");
const envFile = path.join(root, ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile); // never overrides what is already set; the key is never printed

export const EDITORIAL_PROMPT =
  "Re-photograph the bouquet from image 1 as a luxury magazine still life in the style of images 2 to 4. Keep exactly the " +
  "same flowers, colours, foliage, wrapping and ribbon as image 1; do not add or remove flower types. Dark studio: a pure " +
  "black to deep navy seamless background, no props, no table, no text. One soft directional light from the upper left, " +
  "like window light, falling gently across the petals; deep, natural shadows; the background stays dark around the " +
  "bouquet. Real photographic detail: petal veins and edges, dew-free natural petals, the sheen of the silk ribbon, crisp " +
  "focus on the flower heads with a gentle fall-off of focus towards the stems. The bouquet is large and fills most of " +
  "the frame, slightly tilted, cropped close at the stems. Natural, luminous and sharp; elegant, never glossy or kitsch. " +
  "Portrait frame 4:5." +
  " Every flower is fresh, just cut and at its peak, no browning or wilting.";

// Close crop (Paul chose it 13 Dec 2026 after the first test): the Garden roses framing, but every flower kept.
// Medium (Paul, 13 Dec 2026: "i prefer we see more of the flowers than tiny bits"): the whole bouquet head in frame.
export const FRAMING = {
  close:
    " Framing: move in close, so the flower heads fill most of the frame; the bouquet is tilted about 20 degrees, seen " +
    "slightly from the side, cropped by the frame edges at the top or one side, with only a hint of the wrapping and ribbon " +
    "at the bottom.",
  // Paul, 13 Dec 2026: the flowers are the star on a phone, but "we need to see the overall bouquet, not too close".
  medium:
    " Framing: the whole bouquet head is recognisable as one bouquet and fills about 85 to 90 percent of the frame, so " +
    "the blooms look large; its outer flowers may just touch the frame edges, but no flower is cut in half. Only a hint " +
    "of the wrapping and ribbon shows, the long stems are mostly out of the frame. No empty space around the bouquet.",
};
// Paul, 13 Dec 2026: "vary the angles, no same shot, it gets a bit boring". One series (same studio, same 85-90%
// framing), the camera and the light change per bouquet; the bouquets are given them in turn, in the order named, so
// neighbours in a row or week differ.
// Shot list (Paul, 13 Dec 2026: "think like a world class flower photographer, lifestyle living"): one motivated
// light, a quiet lifestyle touch, a chosen depth of field; same dark luxury mood and 85-90% framing across the series.
export const ANGLES = [
  { id: "window", text: "Shot: window hero. The bouquet stands upright, seen straight on at flower height, in a dark room; late-afternoon window light from the left falls across the petals, the right side sinks into shadow. 85 mm lens at f/2.8: the flowers crisp, the dark room behind melts away." },
  { id: "linen", text: "Shot: on linen. The bouquet lies on its side on softly crumpled ivory linen on a dark table, flower heads towards the upper right, seen from above at about 60 degrees; two or three fallen petals beside it; soft light from the right. 50 mm at f/4, everything gently sharp." },
  { id: "walnut", text: "Shot: three-quarter on old wood. The bouquet rests on the edge of an old dark walnut table, turned three-quarters, the silk ribbon trailing over the edge; a low warm raking light from the right picks out every petal edge. 85 mm at f/2: the front blooms razor sharp, the back flowers softly out of focus." },
  { id: "above", text: "Shot: into the blooms. The camera looks down into the open flower heads from above, the bouquet filling the frame like a painting; soft light from the upper left. 100 mm macro at f/5.6, petal texture and veins in sharp detail." },
  { id: "hand", text: "Shot: the gift. A woman's hand with a cream knit sleeve enters from the lower right and holds the stems, the bouquet tilted towards the camera; no face, only the hand and wrist, natural and relaxed, five fingers; soft window light from the left. 85 mm at f/2.5." },
  { id: "rim", text: "Shot: low with backlight. A low camera looks slightly up at the bouquet on a dark stone surface; light from behind and to the right draws a glowing rim around the petals and the ribbon, a gentle fill from the front. 85 mm at f/2.8." },
] as const;

// Paul, 13 Dec 2026: "some old flowers in it", "a bit sad and thin": the model aged petals for realism.
export const FRESH =
  " Every flower is fresh, just cut and at its peak: crisp, plump petals, no browning, no wilting, no faded or papery " +
  "edges, no drooping heads; the bouquet looks generous, full and full of life.";

export const closePrompt = (flowers: string, framing: keyof typeof FRAMING = "close", angle = "") =>
  "Re-photograph the bouquet from image 1 as a luxury magazine still life in the style of images 2 to 4. Keep exactly the same bouquet as image 1: every flower type, colour and amount of " +
  "greenery stays, nothing is replaced by roses or any other flower, nothing is added. Images 2 to 4 only show the " +
  "light, background, framing and mood: never take flowers from them." +
  (flowers ? ` The bouquet contains: ${flowers}. Every one of these must stay clearly visible.` : "") +
  FRAMING[framing] +
  (angle
    ? ` Photographed by a world-class flower photographer for a lifestyle magazine. ${angle} This shot's angle, light and setting replace those of the references; the mood stays theirs: dark, quiet, luxurious, the setting falling into deep shadow, no other objects than the shot names, no text.`
    : " Dark studio: a pure black to deep navy seamless background, no props, no table, no text. One soft directional " +
      "light, like window light, falling across the petals; deep, natural shadows. Crisp focus on the nearest flower " +
      "heads with a gentle fall-off of focus behind.") +
  FRESH +
  " Real photographic detail: petal veins and edges, natural petals without dew. Natural, luminous and sharp; elegant, never glossy or kitsch. Portrait frame 4:5.";

const REFS = ["ref1-pink-cream-roses-black.png", "ref2-white-roses-navy-diagonal-light.png", "ref3-blue-hydrangea-black.png"].map((f) => path.join(here, "bouquet-editorial", f));

// What is in a bouquet: its bouquet.json text, else flowers.json (written from the cut-outs for those without one).
const FLOWERS: Record<string, string> = JSON.parse(readFileSync(path.join(here, "bouquet-editorial", "flowers.json"), "utf8"));
const flowersOf = (slug: string) => readBouquet(wsDir, slug).flowers || FLOWERS[slug] || "";

const args = process.argv.slice(2);
const yes = args.includes("--yes");
const medium = args.includes("--medium"); // the whole bouquet head, tilted (Paul's choice after round 2)
const close = medium || args.includes("--close"); // the close, tilted crop (default: the first test's whole-bouquet framing)
const first = Number((args.find((a) => a.startsWith("--angle=")) ?? "--angle=1").slice(8)) - 1; // where the rotation starts
const slugs = args.filter((a) => !["--yes", "--close", "--medium"].includes(a) && !a.startsWith("--angle="));
const angleOf = (i: number): (typeof ANGLES)[number] | null => (medium ? ANGLES[(Math.max(0, first) + i) % ANGLES.length] : null);
const wsDir = resolveWorkspaceDir();

// The bouquet's own picture: the newest version's full open painting (a remade bouquet's draft counts: it is the
// master to be), else its sharp or plain cut-out, else the version in use.
function sourceOf(slug: string): string {
  const b = readBouquet(wsDir, slug);
  const order = [...[...b.versions].reverse(), usable(b)];
  for (const v of order)
    for (const f of ["open.png", "open_cut2x.webp", "open_cut.webp"]) {
      const p = path.join(bouquetDir(wsDir, slug), `v${v.n}`, f);
      if (existsSync(p)) return p;
    }
  throw new Error(`${slug}: no open picture found`);
}

try {
  if (!slugs.length) throw new Error("usage: pnpm bouquet-editorial <slug> [<slug> ...] [--yes]");
  for (const r of REFS) if (!existsSync(r)) throw new Error(`missing style reference ${r}`);
  const plan = slugs.map((s, i) => ({ slug: s, src: sourceOf(s), angle: angleOf(i)?.id ?? "", prompt: close ? closePrompt(flowersOf(s), medium ? "medium" : "close", angleOf(i)?.text) : EDITORIAL_PROMPT }));
  console.log(medium ? "Medium framing: the whole bouquet head at 85-90% of the frame, a different angle per bouquet, keeping every flower." : close ? "Close, tilted crop, keeping every flower." : "Whole-bouquet framing.");
  for (const p of plan) console.log(`${p.slug.padEnd(28)} ${p.angle.padEnd(14)}from ${path.relative(wsDir, p.src)}${close && !flowersOf(p.slug) ? "  (no flowers text: may drift)" : ""}`);
  console.log(`${plan.length} × ${MODELS.pro.label} (${MODELS.pro.resolution.toUpperCase()}) at $${MODELS.pro.usd.toFixed(3)} = about $${(plan.length * MODELS.pro.usd).toFixed(2)}`);
  const key = keyFor("wavespeed");
  if (!key) throw new Error("No WAVESPEED_API_KEY in D:\\videomaker\\.env. Nothing was sent.");
  if (!yes) console.log("\nOnly checked, nothing was sent. Run it again with --yes at the end to paint them.");
  else {
    const painter = waveSpeedPainter(key);
    let failed = 0;
    await Promise.all(plan.map(async (p) => {
      const dir = path.join(bouquetDir(wsDir, p.slug), "editorial");
      mkdirSync(dir, { recursive: true });
      const taken = new Set(readdirSync(dir));
      const base = medium ? `editorial_medium_${p.angle}` : close ? "editorial_close" : "editorial";
      let k = 1;
      while (taken.has(`${base}_${k}.png`)) k++;
      const dest = path.join(dir, `${base}_${k}.png`);
      try {
        await painter.paint("pro", p.prompt, [p.src, ...REFS], "4:5", dest);
        console.log(`Painted ${path.relative(wsDir, dest)}`);
      } catch (e) {
        failed++;
        console.error(`${p.slug}: ${(e as Error).message}`);
      }
    }));
    console.log(`\n${plan.length - failed} of ${plan.length} painted, about $${((plan.length - failed) * MODELS.pro.usd).toFixed(2)}.`);
    if (failed) process.exitCode = 1;
  }
} catch (error) {
  console.error(`\nError: ${(error as Error).message}`);
  process.exitCode = 1;
}
