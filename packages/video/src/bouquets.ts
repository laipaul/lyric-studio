// Bouquets (11 Dec 2026, Paul: "like characters, same principle, a card, generation tools"; "build everything there and
// exportable to my website, keep the website lean"). A bouquet is a recurring "character" of the Life Lyrics world: one
// card per bouquet, one picture (or just the flowers in words) in, a locked pack out:
//   closed  "Wrapped"         the love card before it opens   (website: cutout 810 x 910)
//   half    "Half-open"       the card opening                (website: cutout 810 x 910)
//   open    "Open"            the card open                   (website: cutout 810 x 910, and its 240 x 270 thumb)
//   closeup "Close-up"        the flowers up close, for Reels
//   held    "Held by the bride" a locked character holding it, for Reels
// The weekly collections (which ten bouquets the love-card composer offers each Monday) are made here too, and
// "Send to website" writes the bouquets, their pictures, the weeks and each song's signature bouquet to the site.
// This file is the pure part (no files, no network): the shapes, the house style prompts, the cost, the week builder
// and what the website receives. node/bouquets.ts keeps the folders, runs the generation and talks to GitHub.

export const BOUQUET_VERSION = 1;
export const WEB_VIEWS = ["closed", "half", "open"] as const; // the love card's three states, in the order they are made after "open"
export const VIEWS = [
  { id: "open", label: "Open", hint: "The love card, open. Made first: the other pictures are made from it." },
  { id: "half", label: "Half-open", hint: "The love card while it opens." },
  { id: "closed", label: "Wrapped", hint: "The love card before it opens." },
  { id: "closeup", label: "Close-up", hint: "The flowers up close, for Reels." },
  { id: "held", label: "Held by the bride", hint: "One of your locked characters holding this bouquet, for Reels." },
] as const;
export type ViewId = (typeof VIEWS)[number]["id"];
export type WebView = (typeof WEB_VIEWS)[number];
export const isView = (v: unknown): v is ViewId => VIEWS.some((x) => x.id === v);
export const isWebView = (v: unknown): v is WebView => (WEB_VIEWS as readonly string[]).includes(String(v));
export const PACK: ViewId[] = ["open", "half", "closed"]; // "Make pack": the website's three, open first

// The website's picture sizes (life-lyrics-website public/media/card).
export const CUT_SIZE = { width: 810, height: 910 };
export const THUMB_SIZE = { width: 240, height: 270 };
// The sharp copy for high-resolution phone screens (11 Dec 2026, Paul: "the quality is a bit blurry"): twice the size,
// <view>_cut2x.webp, made from an upscaled source (WaveSpeed's upscaler, then a fresh cutout).
export const CUT2_SIZE = { width: 1620, height: 1820 };
export const UPSCALE = { path: "wavespeed-ai/image-upscaler", usd: 0.01 };

// ---- models (WaveSpeed, Paul's key) -------------------------------------------------------------------------------
// Pro won the side-by-side on 11 Dec 2026 (Winter blue, Flash vs Pro); Seedream was refused as off-style.
export const MODELS = {
  pro: { id: "pro", label: "Nano Banana Pro", path: "google/nano-banana-pro/edit", resolution: "2k", usd: 0.126 },
  flash: { id: "flash", label: "Nano Banana 2", path: "google/nano-banana-2/edit", resolution: "1k", usd: 0.063 },
} as const;
export type ModelId = keyof typeof MODELS;
export type ModelChoice = ModelId | "auto" | "both";
export const CUTOUT = { path: "wavespeed-ai/image-background-remover", usd: 0.004 };
export const SHARPEN_USD = Math.round((UPSCALE.usd + CUTOUT.usd) * 3 * 1000) / 1000; // the three website pictures
// Featured bouquets get Pro, the others Nano Banana 2 (Paul, 11 Dec 2026).
export const autoModel = (featured: boolean): ModelId => (featured ? "pro" : "flash");
export const modelsFor = (choice: ModelChoice, featured: boolean): ModelId[] => (choice === "both" ? ["pro", "flash"] : choice === "auto" ? [autoModel(featured)] : [choice]);

// What a make costs before anything is sent: every view once per model, plus a cutout per website view.
export function estimate(views: ViewId[], choice: ModelChoice, featured: boolean): { usd: number; pictures: number; models: ModelId[]; lines: string[] } {
  const models = modelsFor(choice, featured);
  const pictures = views.length * models.length;
  const paint = views.length * models.reduce((s, m) => s + MODELS[m].usd, 0);
  const cuts = views.filter(isWebView).length * CUTOUT.usd;
  const usd = Math.round((paint + cuts) * 1000) / 1000;
  const lines = models.map((m) => `${views.length} × ${MODELS[m].label} (${MODELS[m].resolution.toUpperCase()}) at $${MODELS[m].usd.toFixed(3)}`);
  if (cuts) lines.push(`${views.filter(isWebView).length} × cutout at $${CUTOUT.usd.toFixed(3)}`);
  return { usd, pictures, models, lines };
}

// ---- videos (11 Dec 2026, Paul: "i need video too not static images") ----------------------------------------------
// Image-to-video on WaveSpeed from the pack's pictures, with a first and a last frame. The clips are not part of Lock
// (a locked version can still get clips) and are never sent to the website until Paul has seen them on the card.
export const CLIPS = [
  { id: "opening", label: "Opening", hint: "Wrapped to open: the moment the card is opened.", from: "closed", to: "open" },
  { id: "loop", label: "Loop", hint: "The open bouquet breathing, ends where it starts: for the card and Reels.", from: "open", to: "open" },
  { id: "held", label: "Held by the bride", hint: "The held picture in motion, for Reels.", from: "held", to: null },
] as const;
export type ClipKind = (typeof CLIPS)[number]["id"];
export const isClipKind = (v: unknown): v is ClipKind => CLIPS.some((x) => x.id === v);
// Prices: WaveSpeed's model pages, 11 Dec 2026 (720p). Kling 4.0 is the cheapest with a last frame.
export const VIDEO_MODELS = {
  kling: { id: "kling", label: "Kling 4.0", path: "kwaivgi/kling-v4.0/image-to-video", usdPerSecond: 0.1413 },
  "seedance-flash": { id: "seedance-flash", label: "Seedance 2.5 Flash", path: "bytedance/seedance-2.5-flash/image-to-video", usdPerSecond: 0.216 },
  seedance: { id: "seedance", label: "Seedance 2.5", path: "bytedance/seedance-2.5/image-to-video", usdPerSecond: 0.324 },
  // Google's video model (Nano Banana's sibling): 16:9 or 9:16 only, 4, 6 or 8 s; $0.20/s without sound.
  veo: { id: "veo", label: "Veo 3.1", path: "google/veo3.1/image-to-video", usdPerSecond: 0.2 },
} as const;
const VEO_SECONDS = [4, 6, 8];
export type VideoModelId = keyof typeof VIDEO_MODELS;
export const isVideoModel = (v: unknown): v is VideoModelId => typeof v === "string" && Object.hasOwn(VIDEO_MODELS, v);
export const CLIP_SECONDS = 5;
// The length a model really makes (Veo: 4, 6 or 8 s, the nearest at or above).
export const clipSeconds = (model: VideoModelId, seconds = CLIP_SECONDS) => (model === "veo" ? (VEO_SECONDS.find((s) => s >= seconds) ?? 8) : seconds);
export const clipCost = (model: VideoModelId, seconds = CLIP_SECONDS) => Math.round(VIDEO_MODELS[model].usdPerSecond * clipSeconds(model, seconds) * 100) / 100;
// The Opening in two steps through the half-open picture (11 Dec 2026, Paul: "the paper disappears like shrinking"):
// wrapped -> half-open, then half-open -> open, each a short video with both its frames fixed, joined into one. The
// paper has a picture to pass through, so the model cannot make it vanish. Each step is the model's shortest length.
// Kling 4.0 takes in-between pictures itself (keyframes), so its Opening stays one video of the usual length.
export const STEP_SECONDS: Record<VideoModelId, number> = { kling: 3, "seedance-flash": 4, seedance: 4, veo: 4 };
export type ClipSteps = 1 | 2;
const joined = (kind: ClipKind, model: VideoModelId, steps: ClipSteps) => kind === "opening" && steps === 2 && model !== "kling";
export const clipLength = (kind: ClipKind, model: VideoModelId, steps: ClipSteps = 1) => (joined(kind, model, steps) ? 2 * STEP_SECONDS[model] : clipSeconds(model));
export const clipPlanCost = (kind: ClipKind, model: VideoModelId, steps: ClipSteps = 1) => (joined(kind, model, steps) ? 2 * clipCost(model, STEP_SECONDS[model]) : clipCost(model));
// How the paper leaves in the Opening: "fall" is Paul's prompt (11 Dec 2026: only the outer paper moves, opens to the
// sides, then falls out of the bottom of the frame at full size); "unfold" folds it down into the collar of the open picture.
export const OPENING_STYLES = {
  fall: { id: "fall", label: "Paper falls away (Paul's prompt)" },
  unfold: { id: "unfold", label: "Paper folds down into the collar" },
} as const;
export type OpeningStyle = keyof typeof OPENING_STYLES;
export const isOpeningStyle = (v: unknown): v is OpeningStyle => typeof v === "string" && Object.hasOwn(OPENING_STYLES, v);
export type Clip = { kind: ClipKind; k: number; model: VideoModelId; file: string; poster: string; seconds: number; at: string; usd: number; requestId?: string; prompt?: string; heldBy?: string; steps?: ClipSteps; style?: OpeningStyle };

// The Opening is a real unwrap (11 Dec 2026, Paul: "the paper disappears like shrinking, so unnatural"; "the opening is
// fine with little animation, just to see the flowers move a little, just to feel real").
const PAPER = " The tissue is real paper with weight, soft creases and slight translucency; it keeps its full size: it never shrinks, fades, melts, dissolves or vanishes.";
const SETTLE = " The flowers, greenery, stems and ribbon stay steady: they only stir very slightly, to feel real; they do not grow, bloom or change.";
// What must not happen (Veo takes it as its negative prompt; the others read it at the end of the prompt).
export const OPENING_AVOID = "paper shrinking, dissolving, fading, retracting into the bouquet, passing through flowers or stems, or reappearing; ribbon untying; flowers morphing, growing or blooming; bouquet rotating; camera movement; hands; people; text";
export const clipNegative = (kind: ClipKind) => (kind === "opening" ? OPENING_AVOID : null);
function openingPrompt(style: OpeningStyle, step: 0 | 1 | 2): string {
  const start = "Locked camera. Start with the wrapped bouquet exactly as in the first frame. Keep the flowers, greenery, stems, ivory ribbon and the fitted inner wrap steady throughout. Animate only the wide translucent outer paper.";
  if (style === "fall") {
    const open = "The outer paper opens gently to both sides, bending along its existing creases. The edges flutter lightly like real tissue paper.";
    const fall = "The outer sheet peels forward, clear of the bouquet, then falls down and out through the bottom of the frame. The sheet keeps its full size as it folds and falls. Its trailing edge stays visible until it crosses the bottom of the frame, revealing the ribbon and stems behind it.";
    const hold = "Hold on the revealed bouquet, matching the framing and silhouette of the last frame.";
    if (step === 1) return `${start} ${open} End exactly as the last frame.`;
    if (step === 2) return `Locked camera. Start with the half-unwrapped bouquet exactly as in the first frame; keep the flowers, greenery, stems, ivory ribbon and the fitted inner wrap steady throughout; animate only the wide translucent outer paper. ${fall} Then: ${hold}`;
    return `${start} 0-2 seconds: ${open} 2-4 seconds: ${fall} 4-5 seconds: ${hold}`;
  }
  const peel = "the front sheets of tissue peel away from the top edge and fold slowly outward and down like large soft petals, revealing the flowers";
  if (step === 1) return `A florist's hand-tied bouquet wrapped in soft ivory tissue paper starts to unwrap by itself, as if by an invisible hand: ${peel}, until the paper rests exactly as in the last frame. Locked camera, one slow continuous natural movement.${PAPER}`;
  if (step === 2) return `A florist's hand-tied bouquet, its ivory tissue paper half unfolded, finishes unwrapping by itself: the remaining sheets fold further outward and down, one after another like large soft petals, and settle as a loose folded collar around the stems under the flowers, exactly as in the last frame. Locked camera, one slow continuous natural movement.${PAPER}`;
  return `A florist's hand-tied bouquet wrapped in soft ivory tissue paper unwraps by itself, as if by an invisible hand: ${peel}, one after another, and settle as a loose folded collar around the stems under the flowers, exactly as in the last frame. Locked camera, one slow continuous natural movement.${PAPER}`;
}
export function clipPrompt(kind: ClipKind, b: Pick<BouquetFile, "flowers">, step: 0 | 1 | 2 = 0, style: OpeningStyle = "fall", negativeApart = false): string {
  const flowers = b.flowers ? ` The bouquet: ${b.flowers}.` : "";
  const rules = " Plain flat very dark charcoal background throughout, no text, no logo, no extra objects. Photorealistic, elegant, romantic, true colours, no flicker, no morphing of the flowers into other flowers.";
  if (kind === "opening") return `${openingPrompt(style, step)}${SETTLE} No hands, no people.${flowers}${rules}${negativeApart ? "" : ` Avoid: ${OPENING_AVOID}.`}`;
  if (kind === "loop") return `The bouquet stays in place while it gently breathes: petals and leaves stir in a faint breeze, the long ivory silk ribbon sways softly, a very slow subtle camera drift. Calm and seamless: the clip ends exactly as it starts. No hands, no people.${flowers}${rules}`;
  return `The bride holds the bouquet close in front of her, breathes softly, a small natural sway, a gentle look down at the flowers and a slight smile, the ribbon moves a little. Slow, tender, cinematic, shallow depth of field, locked-off camera. She does not speak.${flowers} Photorealistic, true colours, no text.`;
}

// ---- the bouquet file -------------------------------------------------------------------------------------------

export const SEASONS = ["any", "winter", "christmas", "new-year", "valentine", "spring", "summer", "autumn"] as const;
export type Season = (typeof SEASONS)[number];
export const SEASON_LABEL: Record<Season, string> = { any: "Any time", winter: "Winter", christmas: "Christmas", "new-year": "New Year", valentine: "Valentine's", spring: "Spring", summer: "Summer", autumn: "Autumn" };

export type Try = { view: ViewId; k: number; model: ModelId | "website" | "own"; file: string; at: string; usd: number; requestId?: string; prompt?: string; heldBy?: string; label?: string };
export type Version = { n: number; status: "draft" | "locked"; created_at: string; locked_at?: string; tries: Try[]; chosen: Partial<Record<ViewId, number>>; clips?: Clip[]; chosenClips?: Partial<Record<ClipKind, number>>; removedClips?: (Clip & { removedAt: string; folder: string })[] };
export type Job = { status: "running" | "done" | "failed" | "interrupted"; label: string; current: string; started_at: string; finished_at?: string; error?: string; usd: number; pid: number; cleared?: boolean };
// A video being made (several can run at once, each its own job; 11 Dec 2026, Paul: "do i have to wait for each panel").
export type ClipJob = Job & { id: string; kind: ClipKind; model: VideoModelId; n: number; k: number };
export type Stats = { sends?: number; previews?: number; updated_at?: string }; // filled later by the site's best-seller counts

export type BouquetFile = {
  version: number;
  slug: string; // the website's id (also the folder name)
  name: string;
  meaning: string; // the sentiment shown under the name ("Tenderness")
  flowers: string; // what is in it, in words: the prompt
  petal: string; // the colour the card's petals and glow take (#rrggbb)
  featured: boolean; // gets Nano Banana Pro, and can lead a week
  favourite: boolean; // a returning favourite (two or three come back every week)
  active: boolean; // in the website's default set (shown in a week without an approved collection)
  season: Season;
  reference: string | null; // the picture it was made from (in the folder), if any
  heldBy: string | null; // the character card id last used for "Held by the bride"
  source: "studio" | "website";
  site: Record<string, unknown>; // the website's own fields that Lyric Studio does not manage (week, order), kept as they are
  stats?: Stats;
  sentVersion?: number; // the version the website has (set by Import and Send to website)
  created_at: string;
  versions: Version[];
  job?: Job;
  clipJobs?: ClipJob[];
};

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
export const isColour = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
export const slugify = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, " and ").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// A bouquet.json as it is read: anything missing gets a plain default (a hand-edited file never blocks the page).
export function checkBouquet(raw: unknown, fallbackSlug = ""): BouquetFile {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const versions = Array.isArray(r.versions) ? (r.versions as Version[]).filter((v) => v && Number.isInteger(v.n)).map((v) => ({ ...v, tries: Array.isArray(v.tries) ? v.tries : [], chosen: v.chosen && typeof v.chosen === "object" ? v.chosen : {} })) : [];
  return {
    version: BOUQUET_VERSION,
    slug: slugify(text(r.slug, 80)) || fallbackSlug,
    name: text(r.name, 80) || fallbackSlug,
    meaning: text(r.meaning, 40),
    flowers: text(r.flowers, 400),
    petal: isColour(r.petal) ? r.petal.toLowerCase() : "#efe6d6",
    featured: r.featured === true,
    favourite: r.favourite === true,
    active: r.active === true,
    season: SEASONS.includes(r.season as Season) ? (r.season as Season) : "any",
    reference: typeof r.reference === "string" && r.reference ? r.reference : null,
    heldBy: typeof r.heldBy === "string" && r.heldBy ? r.heldBy : null,
    source: r.source === "website" ? "website" : "studio",
    site: r.site && typeof r.site === "object" && !Array.isArray(r.site) ? (r.site as Record<string, unknown>) : {},
    ...(r.stats && typeof r.stats === "object" ? { stats: r.stats as Stats } : {}),
    ...(Number.isInteger(r.sentVersion) ? { sentVersion: r.sentVersion as number } : {}),
    created_at: typeof r.created_at === "string" ? r.created_at : "",
    versions: versions.length ? versions : [{ n: 1, status: "draft", created_at: typeof r.created_at === "string" ? r.created_at : "", tries: [], chosen: {} }],
    ...(r.job && typeof r.job === "object" ? { job: r.job as Job } : {}),
    ...(Array.isArray(r.clipJobs) ? { clipJobs: (r.clipJobs as ClipJob[]).filter((j) => j && typeof j.id === "string") } : {}),
  };
}

export const latest = (b: BouquetFile): Version => b.versions[b.versions.length - 1];
// The version in use: the newest locked one, else the newest.
export const usable = (b: BouquetFile): Version => [...b.versions].reverse().find((v) => v.status === "locked") ?? latest(b);
export const status = (b: BouquetFile): "locked" | "draft" => (b.versions.some((v) => v.status === "locked") ? "locked" : "draft");

// What a version still needs before it can be locked (the website's three states).
export function lockProblems(v: Version, hasCut: (view: WebView) => boolean): string[] {
  return WEB_VIEWS.filter((w) => !hasCut(w)).map((w) => `${VIEWS.find((x) => x.id === w)!.label} is not made yet`);
}

// ---- house style prompts ----------------------------------------------------------------------------------------
// Paul's house style (the 28 bouquets painted 11 Dec 2026 with the white peony and hellebore as style references):
// a loose, airy hand-tied garden bouquet, ivory tissue and a long ivory silk ribbon, on plain dark charcoal so the
// cutout is clean.
// Big blooms (Paul, 13 Dec 2026: "flowers are too small"; Garden roses is the benchmark): fewer, larger flowers packed
// close, the bouquet large but whole, with a dark margin all round so the cutout is complete (Garden roses v2 was
// cut off at the top and sides). Before: a loose, airy garden-style bouquet with trailing
// greenery and long stems, whose many small flowers read as dots on a phone.
export const HOUSE_STYLE =
  "Photorealistic luxury florist photograph: a full, generous, dome-shaped hand-tied bouquet of large, open focal flowers packed close together, the blooms big and clearly readable even when the picture is small, a few smaller accent flowers between them, only a little greenery tucked in, no long trailing vines or wispy stems. Seen from the front, upright and centred, the bouquet large in the picture but the whole of it inside the frame: a clear margin of plain dark background on every side, above the top flowers and beside the outer ones, no flower, petal, paper or ribbon touching or cut by the edge; the bouquet much wider than its short visible stems; a short ivory silk ribbon bow. Every flower fresh, just cut and at its peak: crisp, plump petals, no browning, no wilting, no faded or papery edges. Natural petal textures, soft directional light from the upper left. Plain flat very dark charcoal background, no table, no vase, no text, no shadow on the ground. Elegant, romantic, abundant: a gift someone would truly want to receive.";

export function promptFor(view: ViewId, b: Pick<BouquetFile, "flowers" | "name">, o: { hasReference?: boolean; heldByName?: string } = {}): string {
  const flowers = b.flowers || b.name;
  const same = "The exact same bouquet as in the first picture: the same flowers, colours, greenery, tissue and ribbon, the same size and position in the frame, the same plain dark charcoal background and the same light.";
  switch (view) {
    case "open":
      return `${HOUSE_STYLE} Wrapped low in soft translucent ivory tissue paper, the flowers fully visible and open. The bouquet: ${flowers}. Petal colours true to life.${o.hasReference ? " The flower kinds and colours follow the first picture; the arrangement, size of the blooms and style follow this description." : " A new bouquet, not a copy of the references."}`;
    case "half":
      // Paul, 13 Dec 2026: with the big-bloom style the half picture came out the same as the open one, so the card's
      // opening jumped from wrapped to open ("the paper just disappears"). The tissue must clearly cover half the flowers.
      return `${same} Now the bouquet is only half unwrapped: the soft translucent ivory tissue paper is pulled up high all around it like a cone, rising above the middle of the bouquet on every side, front included, so it covers the lower half of the flower heads, which show only as soft shapes and colours through the paper; only the top half of the blooms rises above the paper's gathered, softly crumpled edge. Clearly between fully wrapped and fully open. The flowers, ribbon, size and position in the frame stay exactly the same. Photorealistic, nothing else changes.`;
    case "closed":
      return `${same} Now the bouquet is completely wrapped: the soft translucent ivory tissue paper closes over the top and all around, the flowers only seen as soft shapes and colours through the paper, the ribbon bow and the stems below still visible. Photorealistic, nothing else changes.`;
    case "closeup":
      return `A close-up macro photograph of the flowers of this exact bouquet: the same flower kinds, colours and greenery, filling the frame, soft natural light, shallow depth of field, a hint of the ivory ribbon. Photorealistic, romantic, bridal. No text.`;
    case "held":
      return `Photorealistic wedding photograph: ${o.heldByName ? `${o.heldByName}, ` : ""}the bride from the second picture (the same face, hair and look) holds the bouquet from the first picture in both hands at waist height, the exact same flowers, colours, tissue and ivory ribbon. Waist-up, soft natural window light, a simple elegant bridal setting, shallow depth of field. Vertical 9:16 frame. No text.`;
  }
}

export const ASPECT: Record<ViewId, string> = { open: "4:5", half: "4:5", closed: "4:5", closeup: "1:1", held: "9:16" };

// ---- weekly collections -----------------------------------------------------------------------------------------

export type Week = { week: string; name: string; story: string; approved: boolean; bouquets: string[] };
export const WEEK_SIZE = 10;
export const isMonday = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T12:00:00Z`).getUTCDay() === 1;
export const addDays = (d: string, n: number) => new Date(new Date(`${d}T12:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);
export function nextMonday(from: string): string {
  let d = from;
  while (!isMonday(d)) d = addDays(d, 1);
  return d;
}

export function checkWeek(raw: unknown, fallbackWeek = ""): Week {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const week = typeof r.week === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.week) ? r.week : fallbackWeek;
  const list = Array.isArray(r.bouquets) ? r.bouquets.filter((x): x is string => typeof x === "string" && !!x.trim()).map((x) => x.trim()) : [];
  return { week, name: text(r.name, 60), story: text(r.story, 200), approved: r.approved === true, bouquets: [...new Set(list)].slice(0, WEEK_SIZE) };
}

// The season of a week (its Monday), for the arc of the collections: Christmas, New Year, Valentine's, spring...
export function seasonOf(week: string): Season[] {
  const [, m, d] = week.split("-").map(Number);
  const md = m * 100 + d;
  if (md >= 1201 && md <= 1227) return ["christmas", "winter"];
  if (md >= 1228 || md <= 110) return ["new-year", "winter"];
  if (md >= 201 && md <= 216) return ["valentine", "winter"];
  if (m === 12 || m === 1 || m === 2) return ["winter"];
  if (m >= 3 && m <= 5) return ["spring"];
  if (m >= 6 && m <= 8) return ["summer"];
  return ["autumn"];
}

// How far apart two colours look (0 = the same, about 1.7 = black against white), for "the second and third must look
// clearly different from the first" on a phone.
export function colourDistance(a: string, b: string): number {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const [x, y] = [rgb(isColour(a) ? a : "#888888"), rgb(isColour(b) ? b : "#888888")];
  return Math.sqrt(x.reduce((s, v, i) => s + (v - y[i]) ** 2, 0));
}

export const SENTIMENTS_TO_COVER = [/friend/i, /tender/i, /joy|happ/i]; // every week still says these (Paul, 11 Dec 2026)

export type SuggestInput = {
  week: string; // the Monday
  bouquets: Pick<BouquetFile, "slug" | "name" | "meaning" | "petal" | "featured" | "favourite" | "season" | "stats">[]; // only the ones that can be shown (a locked open picture)
  previous: string[]; // last week's ten
  recentFeatured: string[]; // the featured bouquets of the last weeks (not repeated for 4 weeks)
};

// Builds a week the way Paul set the rules (11 Dec 2026): ten bouquets; the first is the featured one (fits the
// season, not featured in the last four weeks); the second and third look clearly different from it; two or three
// returning favourites (the best sellers first once the site counts them); friendship, tenderness and joy still
// covered; at least five changes from the previous week. Deterministic: the same input gives the same week.
export function suggestWeek(input: SuggestInput): { bouquets: string[]; name: string; story: string; notes: string[] } {
  const notes: string[] = [];
  const pool = input.bouquets;
  const bySlug = new Map(pool.map((b) => [b.slug, b]));
  const seasons = seasonOf(input.week);
  const seasonal = (b: SuggestInput["bouquets"][number]) => (seasons.includes(b.season) ? 2 : b.season === "any" ? 1 : 0);
  const sends = (b: SuggestInput["bouquets"][number]) => b.stats?.sends ?? 0;
  const seed = Number(input.week.replace(/-/g, "")) || 1;
  const rotate = <T>(list: T[], by: number) => (list.length ? [...list.slice(by % list.length), ...list.slice(0, by % list.length)] : list);
  const weekNo = Math.floor(new Date(`${input.week}T12:00:00Z`).getTime() / (7 * 86400000));

  // 1. The featured bouquet.
  const featuredPool = pool.filter((b) => b.featured && !input.recentFeatured.includes(b.slug));
  const candidates = (featuredPool.length ? featuredPool : pool.filter((b) => !input.recentFeatured.includes(b.slug))).slice().sort((a, b) => seasonal(b) - seasonal(a) || a.slug.localeCompare(b.slug));
  const best = candidates.filter((b) => seasonal(b) === seasonal(candidates[0] ?? b));
  const lead = rotate(best, weekNo)[0] ?? pool[0];
  if (!lead) return { bouquets: [], name: "", story: "", notes: ["No bouquet has its open picture yet."] };
  const picked: string[] = [lead.slug];
  // One bouquet per name (the site keeps older copies of some, e.g. two "White peonies").
  const nameOf = (slug: string) => (bySlug.get(slug)?.name ?? slug).trim().toLowerCase();
  const add = (slug: string) => picked.length < WEEK_SIZE && !picked.includes(slug) && bySlug.has(slug) && !picked.some((p) => nameOf(p) === nameOf(slug)) && picked.push(slug);
  const favNames = new Set(pool.filter((b) => b.favourite).map((b) => b.name.trim().toLowerCase()));
  const isFav = (slug: string) => !!bySlug.get(slug)?.favourite || favNames.has(nameOf(slug));

  // 2. Second and third: clearly different colours from the lead (and from each other).
  const contrast = pool.filter((b) => b.slug !== lead.slug).map((b) => ({ b, d: colourDistance(b.petal, lead.petal) })).sort((x, y) => y.d - x.d || seasonal(y.b) - seasonal(x.b) || x.b.slug.localeCompare(y.b.slug));
  const second = contrast.find((c) => c.d >= 0.35)?.b ?? contrast[0]?.b;
  if (second) add(second.slug);
  const third = contrast.find((c) => c.b.slug !== second?.slug && c.d >= 0.35 && colourDistance(c.b.petal, second?.petal ?? lead.petal) >= 0.3)?.b ?? contrast.find((c) => c.b.slug !== second?.slug)?.b;
  if (third) add(third.slug);

  // 3. Two or three returning favourites (best sellers first, then a rotation so each comes back in turn).
  const favourites = pool.filter((b) => b.favourite).sort((a, b) => sends(b) - sends(a) || a.slug.localeCompare(b.slug));
  const anySends = favourites.some((b) => sends(b) > 0);
  const favs = anySends ? favourites.slice(0, 3) : rotate(favourites, weekNo).slice(0, Math.min(3, favourites.length));
  for (const b of favs) if (picked.filter(isFav).length < 3) add(b.slug); // three at most, the top row's included

  // 4. Cover friendship, tenderness and joy.
  for (const re of SENTIMENTS_TO_COVER) {
    if (picked.some((s) => re.test(bySlug.get(s)?.meaning ?? ""))) continue;
    const hit = rotate(pool.filter((b) => re.test(b.meaning) && !picked.includes(b.slug) && !isFav(b.slug)), seed)[0];
    if (hit) add(hit.slug);
  }

  // 5. Fill: the season first, then what was NOT in last week (so at least five change), in a rotation.
  const prev = new Set(input.previous);
  const rest = pool.filter((b) => !picked.includes(b.slug)).sort((a, b) => Number(prev.has(a.slug)) - Number(prev.has(b.slug)) || seasonal(b) - seasonal(a) || a.slug.localeCompare(b.slug));
  const fresh = rest.filter((b) => !prev.has(b.slug));
  for (const b of [...rotate(fresh, weekNo), ...rest.filter((b) => prev.has(b.slug))]) if (!isFav(b.slug)) add(b.slug);

  const changes = picked.filter((s) => !prev.has(s)).length;
  if (input.previous.length && changes < 5) notes.push(`Only ${changes} changes from last week: add more bouquets to have five.`);
  if (picked.length < WEEK_SIZE) notes.push(`Only ${picked.length} bouquets have their pictures: a week shows ten.`);
  const season = seasons[0];
  return {
    bouquets: picked,
    name: lead.name,
    story: `${lead.meaning ? `${lead.meaning}: ` : ""}${season === "christmas" ? "flowers for the season of giving" : season === "new-year" ? "flowers for a new beginning" : season === "valentine" ? "flowers to say it this Valentine's" : `this week's flowers, chosen around ${lead.name.toLowerCase()}`}.`,
    notes,
  };
}

// What changes from one week to the next (shown on the week, Paul's rule: at least five).
export const weekChanges = (week: string[], previous: string[]) => week.filter((s) => !previous.includes(s)).length;

// ---- the website ------------------------------------------------------------------------------------------------

export const SITE_BOUQUETS = "content/bouquets";
export const SITE_WEEKS = "content/weekly";
export const SITE_SONGS = "content/songs";
export const SITE_MEDIA = "public/media/card";
export const webPath = (file: string) => `/media/card/${file}`; // the site's own path for a picture
export const mediaNames = (slug: string) => ({ open: `${slug}-open.webp`, half: `${slug}-half.webp`, closed: `${slug}-closed.webp`, thumb: `thumb-${slug}.webp` });
// The two photographs made from the master cut-out (Paul, 13 Dec 2026: three formats, one arrangement): the luxury
// close-up (bouquet choice, recipient's gallery) and the editorial lifestyle photograph (Say it page, Instagram).
// Portrait 4:5, each with a sharp "@2x" copy beside it.
export const PHOTOS = { close: { width: 480, height: 600 }, life: { width: 720, height: 900 } } as const;
export type PhotoKind = keyof typeof PHOTOS;
export const photoNames = (slug: string) => ({ close: `${slug}-close.webp`, life: `${slug}-life.webp` });
// The newest editorial picture of a kind among a bouquet's editorial\ files (bouquet-editorial writes
// editorial_close_<k>.png and editorial_medium_<angle>_<k>.png); null when there is none.
export function newestEditorial(files: { name: string; mtime: number }[], kind: PhotoKind): { name: string; mtime: number } | null {
  const re = kind === "close" ? /^editorial_close_\d+\.png$/ : /^editorial_medium_[a-z]+_\d+\.png$/;
  return files.filter((f) => re.test(f.name)).sort((a, b) => b.mtime - a.mtime)[0] ?? null;
}

// The site's bouquet file: the site's own one kept (fields Lyric Studio does not manage), Lyric Studio's fields on top.
export function siteBouquet(b: BouquetFile, existing: Record<string, unknown> | null): Record<string, unknown> {
  const n = mediaNames(b.slug);
  const out: Record<string, unknown> = { ...(existing ?? {}), ...b.site };
  Object.assign(out, { name: b.name, slug: b.slug, meaning: b.meaning, active: b.active });
  if (b.flowers) out.flowers = b.flowers;
  out.petal = b.petal;
  out.featured = b.featured || undefined;
  Object.assign(out, { open: webPath(n.open), half: webPath(n.half), closed: webPath(n.closed), thumb: webPath(n.thumb) });
  // The site's field order (name, slug, meaning first), undefined dropped.
  const order = ["name", "slug", "meaning", "flowers", "active", "featured", "week", "order", "petal", "open", "half", "closed", "thumb"];
  const sorted: Record<string, unknown> = {};
  for (const k of [...order, ...Object.keys(out).filter((k) => !order.includes(k))]) if (out[k] !== undefined) sorted[k] = out[k];
  return sorted;
}
export const siteText = (o: unknown) => `${JSON.stringify(o, null, 2)}\n`;

// A song's lead bouquets on its page: Lyric Studio's list (the first is the signature bouquet, the one the card opens
// with) replaces the site's.
export function siteSongBouquets(song: Record<string, unknown>, list: string[]): Record<string, unknown> | null {
  if (!list.length) return null;
  const next = { ...song, giftBouquet: list[0], leadBouquets: list };
  return JSON.stringify(next) === JSON.stringify(song) ? null : next;
}

// The git blob id of a file (to send only pictures that changed).
export const gitBlobHeader = (size: number) => `blob ${size}\0`;
