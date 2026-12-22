// Publish (8 Dec 2026): how a Lyric Studio song becomes its page on the artist's website (lifelyricsmusic.com,
// GitHub laipaul/life-lyrics-website: content/songs/<slug>.json + public/media/). Pure: no files, no network
// (node/website.ts does those).
//
// What goes where (the site's fields):
//   title, release (the EP), lyrics ("*" hook stanzas become [Chorus]), links.spotify / links.apple / links.youtube
//   (Song Details → Links), behindTheScenes (written in Publish; the story is sent from Stories), cover, youtubeThumb, motion (the Canvas
//   loop: the page's moving background) and the first Reel's cover.
// The rules, per field (Paul, 8 Dec 2026: "never lose what I typed on the website"):
//   - empty in the app: the site keeps its own value;
//   - empty on the site, or still what the app sent last time: the app's value goes up;
//   - changed on the website since (or set there before the app ever sent it): a CONFLICT. Nothing is replaced
//     until Paul picks, per field, "Keep the website's" or "Use the app's".
// Media files go up only when they are new or the app's file changed since it was last sent.

export type SiteLinks = { spotify?: string; apple?: string; youtube?: string; [k: string]: unknown };
export type SiteSong = {
  title: string;
  slug: string;
  published?: boolean;
  release?: string;
  lyrics?: string;
  story?: string;
  storyStatus?: string;
  behindTheScenes?: string;
  cover?: string;
  motion?: string;
  youtubeThumb?: string;
  links?: SiteLinks;
  reels?: { url?: string; cover?: string; caption?: string }[];
  source?: Record<string, unknown>;
  [k: string]: unknown;
};

export type MediaFile = { path: string; hash: string }; // a local file and a hash of its content
export type SongForSite = {
  title: string;
  artist: string;
  instrumental?: boolean;
  ep?: string;
  track?: number; // its track number on the EP or album (Song Details): the site lists a release's songs in this order
  released?: string; // the release date, YYYY-MM-DD (Song Details): the site sorts songs newest first by it
  lyrics?: string | null; // the lyrics file's text
  links?: { service: string; url: string }[];
  story?: string;
  behindTheScenes?: string;
  cover?: MediaFile | null;
  youtubeThumb?: MediaFile | null;
  reelCover?: MediaFile | null;
  canvas?: MediaFile | null;
  singleCover?: MediaFile | null; // a song released first as a single: its own artwork (15 Dec 2026), the picture the song is shared with
  hasYoutubeVideo?: boolean; // a kept YouTube video in the app (its thumbnail may be missing)
  hasReelsVideo?: boolean;
  hasVocalStem?: boolean;
  lyricsSynced?: boolean; // the lyrics are timed (Prepare → Lyrics Sync): a stored alignment for the current lyrics
  // The 30-second preview and the lyrics that light up (12 Dec 2026): the song file and its lyric timing (previewPlan).
  preview?: { song: MediaFile; start: number; lrc: string } | null; // Suno's vocal stem is in the song folder (12 Dec 2026, Paul: in the checklist; it times the lyrics)
};

// What the app sent last time (kept in the song's .studio\website.json): per field a hash of the site's value the
// app wrote, and per media field a hash of the app's file it was made from.
export type LastSent = { text: Record<string, string>; media: Record<string, string> };
export const noLastSent = (): LastSent => ({ text: {}, media: {} });

export type MediaJob = { kind: "image" | "loop" | "preview" | "text"; src: string; dest: string; width: number; start?: number; text?: string }; // dest: path in the site repo; preview: 30 s of src from start; text: the file is `text`
export type Conflict = { field: string; label: string; site: string; app: string };
export type SitePlan = { slug: string; file: string; song: SiteSong; changes: string[]; media: MediaJob[]; conflicts: Conflict[]; isNew: boolean; sent: LastSent };

// The 30-second preview (12 Dec 2026, Paul: Publish makes it, "so I never have to ask"): it starts 0.8 s before the
// first hook line (marked "*" in the lyrics), else before the first line sung twice, else before the first line;
// and the lyrics that light up: the timed lines as an .lrc. null without timed lines.
export function previewPlan(lines: readonly { text: string; startMs: number }[], lyricsText: string, artist: string): { start: number; lrc: string } | null {
  const norm = (s: string) => s.replace(/^\s*\*\s*/, "").toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
  const timed = lines.filter((l) => l.text.trim() && Number.isFinite(l.startMs));
  if (!timed.length) return null;
  const hooks = new Set(lyricsText.split(/\r?\n/).filter((l) => /^\s*\*/.test(l)).map(norm));
  const count = new Map<string, number>();
  for (const l of timed) count.set(norm(l.text), (count.get(norm(l.text)) ?? 0) + 1);
  const at = timed.find((l) => hooks.has(norm(l.text))) ?? timed.find((l) => (count.get(norm(l.text)) ?? 0) > 1 && norm(l.text).length > 12) ?? timed[0];
  const start = Math.max(0, Math.round((at.startMs / 1000 - 0.8) * 10) / 10);
  const stamp = (ms: number) => `[${String(Math.floor(ms / 60000)).padStart(2, "0")}:${((ms % 60000) / 1000).toFixed(2).padStart(5, "0")}]`;
  const lrc = [`[ar:${artist}]`, ...timed.map((l) => stamp(l.startMs) + l.text.replace(/^\s*\*\s*/, "").trim())].join("\n") + "\n";
  return { start, lrc };
}

export const slugify = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/&/g, " and ").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// Lyric Studio marks hook lines with a leading "*". The site labels those stanzas [Chorus], and every later stanza
// that starts with the same line. (The same as the website's tools/import-lyric-studio.mjs.)
export function convertLyrics(raw: string): string {
  const stanzas = raw.replace(/\r/g, "").split(/\n\s*\n/)
    .map((s) => s.split("\n").map((l) => l.trim()).filter(Boolean))
    .filter((s) => s.length);
  const hookStarts = new Set<string>();
  const out: string[] = [];
  for (const st of stanzas) {
    if (/^\[.*\]$/.test(st[0])) { out.push(st.join("\n")); continue; }
    const starred = st[0].startsWith("*");
    const lines = st.map((l) => l.replace(/^\*\s*/, ""));
    const first = lines[0].toLowerCase();
    if (starred) hookStarts.add(first);
    const chorus = starred || hookStarts.has(first);
    out.push((chorus ? "[Chorus]\n" : "") + lines.join("\n"));
  }
  return out.join("\n\n");
}

// A short, stable hash of a text (FNV-1a, 2 x 32 bits): enough to tell "still what the app sent".
export function textHash(s: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x5bd1e995) >>> 0;
  }
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
}

const LINK_SERVICES: Record<"spotify" | "apple" | "youtube", string[]> = {
  spotify: ["spotify"],
  apple: ["applemusic", "apple", "itunes"],
  youtube: ["youtube"],
};
export function songLink(links: SongForSite["links"], key: keyof typeof LINK_SERVICES): string {
  return (links ?? []).find((l) => LINK_SERVICES[key].includes(String(l.service).toLowerCase()))?.url ?? "";
}

// The song's posted Reels (16 Dec 2026): its "Instagram Reel" links, as https://www.instagram.com/reel/<id>/ (an
// Instagram link that points at a Reel counts too). Same Reel twice: once.
export function reelId(url: string | undefined): string | null {
  const m = String(url ?? "").match(/instagr(?:am\.com|\.am)\/(?:[^/?#]+\/)?(?:reels?|p)\/([A-Za-z0-9_-]+)/i);
  return m ? m[1] : null;
}
export type SiteReel = { url?: string; cover?: string; caption?: string };
export type ReelSync = { reels: SiteReel[]; added: string[]; removed: SiteReel[]; pictures: string[] };
// The website's Reels made to match Lyric Studio's Reel links (22 Dec 2026): one Reel per link, in the links' order; a
// Reel already on the page keeps its caption and its own picture; a Reel shown with the song's cover (or a new one)
// takes picture(id) when there is one (a frame of the Reel video), else the song's cover. Every other Reel is removed.
export function syncReels(site: SiteReel[], links: string[], o: { songCover: string; title: string; picture?: (id: string, index: number) => string | null }): ReelSync {
  const out: ReelSync = { reels: [], added: [], removed: [], pictures: [] };
  const ids = links.map((u) => reelId(u)).filter((x): x is string => !!x);
  const generic = (c?: string) => !c || c === o.songCover || /^\/media\/covers\//.test(c);
  ids.forEach((id, i) => {
    const had = site.find((r) => reelId(r.url) === id);
    const url = `https://www.instagram.com/reel/${id}/`;
    let cover = had?.cover ?? "";
    if (generic(cover)) {
      const pic = o.picture?.(id, i) ?? null;
      if (pic && pic !== cover) {
        cover = pic;
        out.pictures.push(id);
      } else if (!cover) cover = o.songCover;
    }
    if (!had) out.added.push(id);
    // a Reel already on the page keeps its own fields (caption or none, its link as typed)
    out.reels.push(had ? { ...had, cover } : { url, cover, caption: `${o.title} · Reel` });
  });
  out.removed = site.filter((r) => { const id = reelId(r.url); return !id || !ids.includes(id); });
  return out;
}
export function reelLinks(links: SongForSite["links"]): string[] {
  const out: string[] = [];
  for (const l of links ?? []) {
    const s = String(l.service).toLowerCase();
    if (s !== "instagramreel" && s !== "instagram") continue;
    const id = reelId(l.url);
    if (id && !out.some((u) => reelId(u) === id)) out.push(`https://www.instagram.com/reel/${id}/`);
  }
  return out;
}

// ---- the checklist ----------------------------------------------------------------------------------------------

export type CheckLevel = "required" | "recommended" | "optional";
export type CheckItem = { id: string; label: string; done: boolean; level: CheckLevel; hint: string; tab: string | null }; // tab: where to fix it (null: here)

// What a song needs before it can be published (Paul, 8 Dec 2026): a cover, the lyrics, a Spotify link and at least
// one video (Canvas, Reels or YouTube); Apple Music and YouTube links are recommended; the story and behind the
// scenes are optional. 15 Dec 2026 (Paul: "when I click on Publish, you list the stuff to be done before Publish is
// allowed"): the Lyrics Sync is needed too (it makes the 30-second preview and the lyrics that light up), for a new
// page and for a page already live alike. The vocal stem stays recommended: without it the app times the lyrics on
// the vocals it separates itself (Demucs), so a song synced that way can publish. Instrumentals need neither.
export function publishChecklist(s: SongForSite): CheckItem[] {
  const video = !!(s.canvas || s.hasReelsVideo || s.reelCover || s.hasYoutubeVideo || s.youtubeThumb || songLink(s.links, "youtube"));
  const items: CheckItem[] = [
    { id: "cover", label: "Cover", done: !!s.cover, level: "required", hint: "Add the cover in Prepare → Assets.", tab: "assets" },
    ...(s.instrumental ? [] : [{ id: "lyrics", label: "Lyrics", done: !!s.lyrics?.trim(), level: "required" as const, hint: "Add the lyrics in Prepare → Assets.", tab: "assets" }]),
    { id: "spotify", label: "Spotify link", done: !!songLink(s.links, "spotify"), level: "required", hint: "Paste it in Prepare → Song Details → Links.", tab: "details" },
    { id: "video", label: "A Canvas, Reels or YouTube video", done: video, level: "required", hint: "Make one in Make, or put your own Canvas video in the song's folder as canvas.mp4 (it becomes the page's moving background).", tab: "generate" },
    ...(s.instrumental
      ? []
      : [
          { id: "vocalStem", label: "Vocal stem", done: !!s.hasVocalStem, level: "recommended" as const, hint: "Add Suno's vocal stem in Prepare → Assets: it times the lyrics that light up on the page.", tab: "assets" },
          { id: "lyricsSync", label: "Lyrics Sync", done: !!s.lyricsSynced, level: "required" as const, hint: "Time the lyrics in Prepare → Lyrics Sync: they make the 30-second preview and the lyrics that light up.", tab: "lyrics" },
        ]),
    { id: "apple", label: "Apple Music link", done: !!songLink(s.links, "apple"), level: "recommended", hint: "Paste it in Prepare → Song Details → Links.", tab: "details" },
    { id: "youtube", label: "YouTube link", done: !!songLink(s.links, "youtube"), level: "recommended", hint: "Paste the posted video's link in Prepare → Song Details → Links.", tab: "details" },
    { id: "story", label: "The story", done: !!s.story?.trim(), level: "optional", hint: "Write it in Stories (top menu): the inspiration in one sentence, then the story.", tab: null },
    { id: "behindTheScenes", label: "Behind the scenes", done: !!s.behindTheScenes?.trim(), level: "optional", hint: "How it was written, recorded or filmed.", tab: null },
  ];
  return items;
}
export const missingRequired = (items: CheckItem[]) => items.filter((i) => i.level === "required" && !i.done);

// "Do this next" at the top of Publish (15 Dec 2026, Paul): the song's steps in order, the first not done is the next.
// 1 vocal stem (recommended), 2 Lyrics Sync (needed to publish), 3 Publish, then reminders that never block: 4 the story,
// 5 bouquet lines, 6 the YouTube link. live: the live page's checklist (null while it is read, or without a token);
// published: the app has sent the page before.
export type NextStep = { id: string; label: string; done: boolean; blocks: boolean; hint: string; tab: string | null; href?: string };
export function nextSteps(checklist: CheckItem[], live: LiveItem[] | null, published: boolean): NextStep[] {
  const check = (id: string) => checklist.find((i) => i.id === id);
  const onLive = (id: string) => live?.find((i) => i.id === id);
  const steps: NextStep[] = [];
  for (const id of ["vocalStem", "lyricsSync"]) {
    const c = check(id);
    if (c) steps.push({ id, label: c.label, done: c.done, blocks: c.level === "required", hint: c.hint, tab: c.tab });
  }
  const pageLive = onLive("page");
  const missing = missingRequired(checklist);
  steps.push({
    id: "publish",
    label: "Publish",
    done: pageLive ? pageLive.done : published,
    blocks: true,
    hint: missing.length ? `First: ${missing.map((i) => i.label).join(", ")}.` : "Press Publish above: the page goes live once the website is built (usually 1 to 3 minutes).",
    tab: null,
  });
  const story = onLive("story");
  steps.push({ id: "story", label: "The story", done: story ? story.done : !!check("story")?.done, blocks: false, hint: story?.hint ?? "Write it in Stories (top menu).", tab: null, href: "/stories" });
  const bouquet = onLive("bouquet");
  steps.push({ id: "bouquet", label: "Bouquet lines", done: !!bouquet?.done, blocks: false, hint: "Pick the lines a bouquet can carry in Bouquets (top menu).", tab: null, href: "/bouquets" });
  const yt = check("youtube");
  steps.push({ id: "youtube", label: "YouTube link", done: !!yt?.done, blocks: false, hint: "Paste the posted video's link in Prepare → Song Details → Links, then Publish.", tab: "details" });
  return steps;
}

// ---- Ready for the website (12 Dec 2026, Paul: "maybe I need a checklist to go through") ------------------------
// What the LIVE page has, read from the site's own copy of the song (and its release, for the layered hero), so
// what was added on the website or by Claude counts too. Paul's list: a 30-second preview, lyrics that light up,
// a hero (layers or the cover), real Spotify / Apple Music / YouTube links, an Instagram link for each Reel, the
// story reviewed (Final), bouquet lines, the release date and track number, a video.
export type LiveSiteSong = Record<string, unknown> & { reels?: { url?: string }[]; links?: Record<string, string | undefined> };
export type LiveItem = { id: string; label: string; done: boolean; hint: string; tab: string | null; href?: string; pending?: boolean }; // pending: saved in the app, not on the live page yet (Publish sends it)

const isUrl = (v: unknown, host: RegExp) => typeof v === "string" && /^https?:\/\//.test(v.trim()) && host.test(v);
const filled = (v: unknown) => (typeof v === "string" ? !!v.trim() : Array.isArray(v) ? v.length > 0 : v != null && v !== false && typeof v === "object" ? Object.values(v).some(filled) : false);

// `app` (13 Dec 2026, Paul's YouTube link saved in Song Details but still open here): what the app already has. An item the
// live page lacks but the app has is "pending": saved, not on the website yet, so the hint says to click Publish.
export const PENDING_HINT = "Saved here, not on the website yet: click Publish.";
export function liveChecklist(site: LiveSiteSong | null, release: { layers?: unknown } | null, app?: Pick<SongForSite, "links" | "released" | "track">): LiveItem[] {
  const items = liveItems(site, release);
  if (!app) return items;
  const has: Record<string, boolean> = {
    spotify: /open\.spotify\.com\/(intl-[a-z]+\/)?track\//.test(songLink(app.links, "spotify")),
    apple: /music\.apple\.com\//.test(songLink(app.links, "apple")),
    youtube: /(youtube\.com|youtu\.be)\//.test(songLink(app.links, "youtube")),
    releaseDate: !!app.released?.trim(),
    track: Number(app.track) > 0,
  };
  return items.map((i) => (!i.done && has[i.id] ? { ...i, pending: true, hint: PENDING_HINT, tab: null, href: undefined } : i));
}

function liveItems(site: LiveSiteSong | null, release: { layers?: unknown } | null): LiveItem[] {
  if (!site) return [{ id: "page", label: "The song's page", done: false, hint: "Not on the website yet: publish it with the button above.", tab: null }];
  const links = site.links ?? {};
  const reels = Array.isArray(site.reels) ? site.reels : [];
  const reelsLinked = reels.filter((r) => isUrl(r?.url, /instagram\.com/)).length;
  const lines = (Array.isArray(site.lyricOptions) && site.lyricOptions.some((o) => filled((o as { lines?: unknown })?.lines))) || filled(site.personalLines);
  const hero = filled(site.layers) || filled(release?.layers);
  const video = filled(site.youtubeThumb) || filled(site.motion) || reels.length > 0 || isUrl(links.youtube, /youtu\.?be/);
  const items: LiveItem[] = [
    { id: "page", label: "The song's page is on the website", done: site.published !== false, hint: "It is hidden from the website: Show on website (Publish tab) brings it back.", tab: null },
    { id: "preview", label: "30-second preview", done: filled(site.preview), hint: "Publish makes it from the song (just before the first chorus) once the lyrics are timed in Prepare → Lyrics Sync: press Publish again.", tab: "lyrics" },
    { id: "syncedLyrics", label: "Lyrics that light up as they are sung", done: filled(site.syncedLyrics), hint: "Publish sends them with the preview once the lyrics are timed in Prepare → Lyrics Sync: press Publish again.", tab: "lyrics" },
    { id: "hero", label: "Hero picture", done: hero || filled(site.cover), hint: "Add the cover in Prepare → Assets.", tab: "assets" },
    // 15 Dec 2026, Paul ("this is a miss on my workflow checklist, add it so that we don't forget what I mean"): when Paul
    // says "cross-fade the cover" he means THIS, the moving cover: the cover split into layers that drift apart as you scroll.
    { id: "movingCover", label: "Moving cover (the cover's layers move as you scroll)", done: hero, hint: "Ask Claude to \"cross-fade the cover\": it splits the cover into 2–3 layers (about $0.05 each) and adds them to the website. On an EP, its songs with the EP cover share it.", tab: null },
    { id: "spotify", label: "Spotify link", done: isUrl(links.spotify, /open\.spotify\.com\/(intl-[a-z]+\/)?track\//), hint: "Paste the song's Spotify link (open.spotify.com/track/…) in Prepare → Song Details → Links, then Publish.", tab: "details" },
    { id: "apple", label: "Apple Music link", done: isUrl(links.apple, /music\.apple\.com\//), hint: "Paste the Apple Music link in Prepare → Song Details → Links, then Publish.", tab: "details" },
    { id: "youtube", label: "YouTube link", done: isUrl(links.youtube, /(youtube\.com|youtu\.be)\//), hint: "Paste the posted video's link in Prepare → Song Details → Links, then Publish.", tab: "details" },
    ...(reels.length ? [{ id: "reels", label: `Instagram link for each Reel (${reelsLinked} of ${reels.length})`, done: reelsLinked === reels.length, hint: "Paste each posted Reel's link in Prepare → Song Details → Links (it is recognised as an Instagram Reel), then Publish.", tab: "details" }] : []),
    { id: "story", label: "The story, reviewed", done: filled(site.story) && site.storyStatus === "final", hint: filled(site.story) ? "Read it and mark it Final in Stories." : "Write it in Stories (top menu).", tab: null, href: "/stories" },
    { id: "bouquet", label: "Bouquet lines (lyric options)", done: lines, hint: "Pick the lines a bouquet can carry in Bouquets (top menu).", tab: null, href: "/bouquets" },
    { id: "releaseDate", label: "Release date", done: filled(site.releaseDate), hint: "Set it in Prepare → Song Details, then Publish.", tab: "details" },
    ...(filled(site.release) ? [{ id: "track", label: "Track number", done: Number(site.track) > 0, hint: "Set it in Prepare → Song Details, then Publish.", tab: "details" }] : []),
    { id: "video", label: "A video (YouTube, Reel or Canvas)", done: video, hint: "Make one in Make, then Publish.", tab: "generate" },
  ];
  return items;
}

// The moving cover a song's page shows (15 Dec 2026, Paul: "so I can't see the hero in Lyric Studio?" → a view-only
// preview in Publish): the song's own layers, else its release's, as full addresses on the website. null: a flat cover.
// The effect of a moving cover (16 Dec 2026, Paul: "you still give the different choices per song because each song
// might need different effects"): one per song with its own layers, else its EP's, shared by the EP's songs. The site
// reads layers.effect first and falls back to titleFront / titleGhost (kept in the files). layers.float (water) is its
// own switch, not an effect.
export const COVER_EFFECTS = [
  { value: "rise", label: "Rise over", hint: "The title opens clear above the person's head, holds almost still while you scroll, and the person rises in front of it." },
  { value: "see-through", label: "See-through", hint: "The title sits behind the person; the hidden letters show faintly through." },
  { value: "front", label: "Title in front", hint: "The title stays on top of every layer, always readable." },
  { value: "sky", label: "Sky title", hint: "For wide landscapes: the title sits in the sky, the landscape drifts up under it." },
] as const;
export type CoverEffect = (typeof COVER_EFFECTS)[number]["value"];
export const isCoverEffect = (v: unknown): v is CoverEffect => COVER_EFFECTS.some((e) => e.value === v);
// The EPs' effects as Paul picked them (16 Dec 2026), used until an effect is chosen here or is on the site.
const EP_START: Record<string, CoverEffect> = {
  "perfect day": "rise", "best love songs 2025": "rise", "don't rush the truth": "rise", "in the mood for life": "rise", "let it be love": "rise",
  "love hunters & love stories": "rise", "misplaced space": "rise", "never forever": "rise", "never truly broken": "rise", "no blame no tears": "rise",
  "quiet heartbreaks": "rise", "silence always knows": "rise", "close enough to feel": "rise", "almost memories": "rise", "dreams of past days": "sky",
  "the night can wait": "rise",
};
const epKey = (t: string) => t.trim().toLowerCase().replace(/[\u2018\u2019]/g, "'");
// The effect a cover's layers show: their own effect, else (an EP) the agreed start, else what the older switches mean.
export function coverEffectOf(L: Record<string, unknown> | null | undefined, epTitle?: string | null): CoverEffect {
  if (L && isCoverEffect(L.effect)) return L.effect;
  if (epTitle && EP_START[epKey(epTitle)]) return EP_START[epKey(epTitle)];
  if (L?.titleGhost === true) return "see-through";
  if (L?.titleFront === true) return "front";
  if (L?.scene === "landscape") return "sky";
  return "rise";
}
export type MovingCover = {
  back: string; middle?: string; front: string; scene?: string; titleFront?: boolean; title: string; from: "song" | "release";
  effect: CoverEffect; // what the preview shows: the effect chosen here, else the site's
  onSite: CoverEffect; // what the website has now
  epTitle: string | null; // the EP whose cover it is (from "release")
};
export function movingCoverOf(site: Record<string, unknown> | null, release: { layers?: unknown; title?: string; match?: string } | null, siteUrl: string, songTitle: string, chosen: { song?: CoverEffect; ep?: CoverEffect } = {}): MovingCover | null {
  const own = site?.layers && typeof site.layers === "object" ? (site.layers as Record<string, unknown>) : null;
  const rel = release?.layers && typeof release.layers === "object" ? (release.layers as Record<string, unknown>) : null;
  const L = own && own.back && own.front ? own : rel && rel.back && rel.front ? rel : null;
  if (!L) return null;
  const url = (v: unknown) => (typeof v === "string" && v.trim() ? (/^https?:\/\//.test(v) ? v : `${siteUrl.replace(/\/$/, "")}/${v.replace(/^\//, "")}`) : undefined);
  return {
    back: url(L.back)!, middle: url(L.middle), front: url(L.front)!,
    scene: typeof L.scene === "string" ? L.scene : undefined, titleFront: L.titleFront === true,
    title: songTitle, from: L === own ? "song" : "release",
    ...(() => {
      const epTitle = L === own ? null : (release?.title ?? release?.match ?? null);
      const onSite = coverEffectOf(L, epTitle);
      return { onSite, effect: (L === own ? chosen.song : chosen.ep) ?? onSite, epTitle };
    })(),
  };
}

// ---- the site's page --------------------------------------------------------------------------------------------

export function newSiteSong(title: string, slug: string, artist: string): SiteSong {
  return {
    title, slug, published: true, release: "", releaseDate: "", language: "en", tagline: "",
    cover: "", motion: "", story: "", storyStatus: "draft", lyrics: "",
    links: { spotify: "", apple: "", youtube: "" }, youtubeThumb: "", reels: [], related: [],
    credits: `Music and lyrics: ${artist}`,
  };
}

const FIELD_LABEL: Record<string, string> = {
  release: "release", releaseDate: "release date", track: "track number", lyrics: "lyrics", story: "story", behindTheScenes: "behind the scenes",
  "links.spotify": "Spotify link", "links.apple": "Apple Music link", "links.youtube": "YouTube link",
  cover: "cover", youtubeThumb: "YouTube thumbnail", motion: "Canvas loop", reel: "Reel cover", singleCover: "single cover", preview: "30-second preview", syncedLyrics: "lyrics that light up",
};
export const fieldLabel = (f: string) => FIELD_LABEL[f] ?? f;

// The site's page after this song is published. `onSite(path)`: whether a file is in the site repo; `last`: what the
// app sent before; `replace`: the conflicting fields Paul chose to replace with the app's value.
export function planSiteSong(input: SongForSite, existing: SiteSong | null, onSite: (repoPath: string) => boolean, last: LastSent = noLastSent(), replace: ReadonlySet<string> = new Set()): SitePlan {
  const slug = existing?.slug || slugify(input.title);
  const song: SiteSong = existing ? structuredClone(existing) : newSiteSong(input.title, slug, input.artist);
  song.links = { ...(song.links ?? {}) };
  const changes: string[] = [];
  const conflicts: Conflict[] = [];
  const media: MediaJob[] = [];
  const sent: LastSent = { text: { ...last.text }, media: { ...last.media } };

  const get = (f: string): string => String((f.startsWith("links.") ? song.links![f.slice(6)] : song[f]) ?? "");
  const put = (f: string, v: string) => {
    if (f.startsWith("links.")) song.links![f.slice(6)] = v;
    else song[f] = v;
  };
  // One text field: see the rules at the top.
  const text = (f: string, app: string | undefined | null): boolean => {
    if (!app?.trim()) return false;
    const site = get(f);
    if (site === app) { sent.text[f] = textHash(app); return false; }
    if (!site.trim() || last.text[f] === textHash(site) || replace.has(f)) {
      put(f, app);
      sent.text[f] = textHash(app);
      changes.push(fieldLabel(f));
      return true;
    }
    conflicts.push({ field: f, label: fieldLabel(f), site, app });
    return false;
  };
  // One media field: the site's value is the file's address; ours is always /media/<folder>/<slug><suffix>.
  const file = (f: string, m: MediaFile | null | undefined, dest: string, kind: MediaJob["kind"], width: number, siteValue: string, set: (v: string) => void) => {
    if (!m) return;
    const ours = "/" + dest.replace(/^public\//, "");
    if (siteValue && siteValue !== ours && !replace.has(f)) {
      conflicts.push({ field: f, label: fieldLabel(f), site: siteValue, app: `the app's ${fieldLabel(f)} (${ours})` });
      return;
    }
    const known = last.media[f];
    // Already on the site at our address: sent again only when the app's file changed since (never sent by the app
    // before: the website's importer made it from the same file).
    const send = !onSite(dest) || (known !== undefined && known !== m.hash);
    if (send) media.push({ kind, src: m.path, dest, width });
    if (siteValue !== ours) set(ours);
    if (send || siteValue !== ours) changes.push(siteValue === ours ? `new ${fieldLabel(f)}` : fieldLabel(f));
    sent.media[f] = m.hash;
  };

  text("release", input.ep);
  text("releaseDate", /^\d{4}-\d{2}-\d{2}/.test(input.released ?? "") ? input.released!.slice(0, 10) : undefined); // 12 Dec 2026
  if (text("track", input.track ? String(input.track) : undefined)) song.track = Number(song.track); // 12 Dec 2026
  if (!input.instrumental && input.lyrics?.trim()) text("lyrics", convertLyrics(input.lyrics));
  for (const k of ["spotify", "apple", "youtube"] as const) text(`links.${k}`, songLink(input.links, k));
  // The story is not sent from here: Stories (node/stories.ts) is where it is written and sent (12 Dec 2026).
  text("behindTheScenes", input.behindTheScenes?.trim());
  file("cover", input.cover, `public/media/covers/${slug}.jpg`, "image", 1000, song.cover ?? "", (v) => (song.cover = v));
  // The single's own artwork (15 Dec 2026): the site shares the song with it (link preview, Say it cards); the page keeps the EP cover.
  file("singleCover", input.singleCover, `public/media/covers/${slug}-single.jpg`, "image", 1000, String(song.singleCover ?? ""), (v) => (song.singleCover = v));
  file("youtubeThumb", input.youtubeThumb, `public/media/video/${slug}-youtube.jpg`, "image", 1280, song.youtubeThumb ?? "", (v) => (song.youtubeThumb = v));
  file("motion", input.canvas, `public/media/video/${slug}-loop.mp4`, "loop", 540, song.motion ?? "", (v) => (song.motion = v));
  // The Reels list is the website's (the posted Reels' links are typed there): the app only gives the first Reel its cover.
  if (input.reelCover) {
    const reels = song.reels ?? [];
    if (!reels.length) song.reels = [{ url: "", cover: "", caption: "" }];
    const first = song.reels![0];
    if (!first.cover || first.cover === `/media/reels/${slug}-1.jpg`)
      file("reel", input.reelCover, `public/media/reels/${slug}-1.jpg`, "image", 720, first.cover ?? "", (v) => (first.cover = v));
  }
  // The posted Reels (16 Dec 2026): each app Reel link the page lacks fills the first Reel with no link (the app's
  // Reel cover keeps its place), else is added at the end with the song's cover until it has its own. The site's
  // Reels, covers and captions are never removed or changed.
  for (const url of reelLinks(input.links)) {
    const reels = (song.reels ??= []);
    if (reels.some((r) => reelId(r.url) === reelId(url))) continue;
    const empty = reels.find((r) => !String(r.url ?? "").trim());
    if (empty) empty.url = url;
    else reels.push({ url, cover: song.cover ?? "", caption: `${song.title || input.title} · Reel` });
    if (!changes.includes("Instagram Reel link")) changes.push("Instagram Reel link");
  }
  // Lyric Studio is the only source of Reels (22 Dec 2026, Paul: "songs without any reels still appear as reels"):
  // a Reel the song's links don't have (or one with no link) leaves the page; the rest follow the links' order.
  if (song.reels?.length) {
    const kept = syncReels(song.reels, reelLinks(input.links), { songCover: song.cover ?? "", title: song.title || input.title });
    if (kept.removed.length) {
      song.reels = kept.reels;
      changes.push(`Reels without a Lyric Studio link removed (${kept.removed.length})`);
    } else if (kept.reels.map((r) => r.url).join() !== song.reels.map((r) => r.url).join()) song.reels = kept.reels;
  }
  // The preview and the lyrics that light up (12 Dec 2026): made once, when the page has none (a hand-made one stays).
  if (input.preview && !input.instrumental) {
    const pv = input.preview;
    if (!String(song.preview ?? "").trim()) {
      const dest = `public/media/previews/${slug}.mp3`;
      if (!onSite(dest)) media.push({ kind: "preview", src: pv.song.path, dest, width: 0, start: pv.start });
      song.preview = "/" + dest.replace(/^public\//, "");
      song.previewStart = pv.start;
      changes.push(fieldLabel("preview"));
    }
    if (!String(song.syncedLyrics ?? "").trim()) {
      const dest = `public/media/lyrics/${slug}.lrc`;
      media.push({ kind: "text", src: "", dest, width: 0, text: pv.lrc });
      song.syncedLyrics = "/" + dest.replace(/^public\//, "");
      changes.push(fieldLabel("syncedLyrics"));
    }
  }
  const source = { lyricStudio: `${input.artist}/${input.title}` };
  if (JSON.stringify(song.source) !== JSON.stringify(source)) song.source = source;
  return { slug, file: `content/songs/${slug}.json`, song, changes, media, conflicts, isNew: !existing, sent };
}

// The site's JSON as the website keeps it (2-space indent, newline at the end).
export const siteJson = (song: SiteSong) => JSON.stringify(song, null, 2) + "\n";

// Plain words for what a publish did.
export function describeChanges(changes: string[], isNew: boolean): string {
  if (!changes.length) return isNew ? "a new page" : "nothing new";
  const list = changes.length === 1 ? changes[0] : `${changes.slice(0, -1).join(", ")} and ${changes.at(-1)}`;
  return isNew ? `a new page with ${list}` : list;
}
