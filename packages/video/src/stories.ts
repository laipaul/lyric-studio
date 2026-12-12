// Stories (12 Dec 2026, Paul): the story behind each song and each EP, written in Lyric Studio and sent to the website
// (content/songs/<slug>.json and content/releases/<slug>.json: inspiration, story, storyStatus). Lyric Studio is the
// master; the website's admin only shows them. Pure: no files, no network (node/stories.ts does those).
//
// Paul gives one sentence of inspiration; the story is written from that sentence and the lyrics (by Claude, in his
// voice), then Paul approves it. Status:
//   suggested  a suggestion from Claude: kept off the site until Paul approves it
//   draft      shown on the site, still to check
//   final      approved

export const STORY_STATUSES = ["suggested", "draft", "final"] as const;
export type StoryStatus = (typeof STORY_STATUSES)[number];
export const STATUS_LABEL: Record<StoryStatus, string> = {
  suggested: "Suggestion from Claude",
  draft: "Draft",
  final: "Final",
};
export const STATUS_HINT: Record<StoryStatus, string> = {
  suggested: "Hidden on the website until you choose Draft or Final.",
  draft: "Shown on the website, still to check.",
  final: "Approved.",
};

export type StoryText = { inspiration: string; story: string; storyStatus: StoryStatus };
export const emptyStory = (): StoryText => ({ inspiration: "", story: "", storyStatus: "draft" });

export const asStatus = (v: unknown, fallback: StoryStatus = "draft"): StoryStatus =>
  (STORY_STATUSES as readonly string[]).includes(String(v)) ? (v as StoryStatus) : fallback;

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r/g, "").slice(0, max) : undefined);

// A change typed in Stories (only the fields given).
export function cleanPatch(raw: { inspiration?: unknown; story?: unknown; storyStatus?: unknown }): Partial<StoryText> {
  const p: Partial<StoryText> = {};
  const i = clean(raw.inspiration, 2000);
  const s = clean(raw.story, 20000);
  if (i !== undefined) p.inspiration = i;
  if (s !== undefined) p.story = s;
  if (raw.storyStatus !== undefined) p.storyStatus = asStatus(raw.storyStatus);
  return p;
}

// What the site has for a song or a release (its JSON's own fields).
export function fromSite(j: Record<string, unknown> | null | undefined): StoryText {
  return {
    inspiration: typeof j?.inspiration === "string" ? j.inspiration : "",
    story: typeof j?.story === "string" ? j.story : "",
    storyStatus: asStatus(j?.storyStatus),
  };
}

export const hasStory = (s: Partial<StoryText> | null | undefined) => !!(s?.inspiration?.trim() || s?.story?.trim());

// Import from website: the site's texts fill only what is EMPTY here (what Paul wrote here is never replaced). The
// status comes with the story.
export function mergeImport(local: StoryText, site: StoryText): { next: StoryText; took: ("inspiration" | "story")[] } {
  const next = { ...local };
  const took: ("inspiration" | "story")[] = [];
  if (!local.inspiration.trim() && site.inspiration.trim()) {
    next.inspiration = site.inspiration;
    took.push("inspiration");
  }
  if (!local.story.trim() && site.story.trim()) {
    next.story = site.story;
    next.storyStatus = site.storyStatus;
    took.push("story");
  }
  return { next, took };
}

// Send to website: the site's JSON with this story in it, or null when nothing changes. Empty texts here clear
// nothing on the site (a story is taken off by choosing "Suggestion from Claude", which hides it).
export function applyToSite<T extends Record<string, unknown>>(site: T, s: StoryText): T | null {
  const out: Record<string, unknown> = { ...site };
  if (s.inspiration.trim()) out.inspiration = s.inspiration.trim();
  if (s.story.trim()) {
    out.story = s.story.trim();
    out.storyStatus = s.storyStatus;
  }
  const keys = ["inspiration", "story", "storyStatus"];
  return keys.some((k) => out[k] !== site[k]) ? (out as T) : null;
}

// Where a song's or an EP's story stands, for the badges and filters.
export type StoryState = "empty" | "needs-story" | "to-review" | "not-sent" | "on-site" | "no-page";
// onSite null: not looked yet (before the first Import or Send).
export function storyState(s: StoryText, o: { onSite: boolean | null; sentHash?: string }): StoryState {
  if (!hasStory(s)) return "empty";
  if (!s.story.trim()) return "needs-story";
  if (o.onSite === false) return "no-page";
  if (o.sentHash !== storyHash(s)) return "not-sent";
  if (s.storyStatus === "suggested") return "to-review";
  return "on-site";
}

// A short, stable hash of the three fields (FNV-1a): "still what was sent".
export function storyHash(s: StoryText): string {
  const t = `${s.inspiration.trim()}\u0000${s.story.trim()}\u0000${s.story.trim() ? s.storyStatus : ""}`;
  let a = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) a = Math.imul(a ^ t.charCodeAt(i), 0x01000193) >>> 0;
  return a.toString(16).padStart(8, "0");
}

// The site's release file for an EP: the one whose "match" (the release name on the songs) or title is the EP's name.
export function matchesRelease(ep: string, j: Record<string, unknown>): boolean {
  const n = (v: unknown) => String(v ?? "").trim().toLowerCase();
  return !!ep.trim() && (n(j.match) === n(ep) || n(j.title) === n(ep));
}

// The site's song file for a Lyric Studio song: its source.lyricStudio is "<artist>/<title>", else the same slug.
export function matchesSong(artist: string, title: string, slug: string, j: Record<string, unknown>, fileSlug: string): boolean {
  const src = (j.source as { lyricStudio?: unknown } | undefined)?.lyricStudio;
  if (typeof src === "string") return src.toLowerCase() === `${artist}/${title}`.toLowerCase();
  return fileSlug === slug || j.slug === slug;
}

// ---- Ask Jen (12 Dec 2026, Paul: "link that into Stories") ------------------------------------------------------
// Jen (ChatGPT, OPENAI_API_KEY, the same as Sound Check) suggests a story from Paul's inspiration sentence and the
// lyrics, or critiques the story written. Paul's editorial rules (12 Dec 2026) are part of the prompt; the hard one:
// nothing about Paul beyond his sentence and the lyrics.
export type JenMode = "suggest" | "critique";
export type JenAnswer = { mode: JenMode; at: string; model: string; text: string; check?: string | null }; // check: quoteProblem of a suggestion
export type JenInput = {
  mode: JenMode;
  kind: "song" | "ep";
  title: string;
  ep?: string | null;
  inspiration: string;
  story: string;
  lyrics?: string | null; // a song's lyrics
  songs?: { title: string; inspiration: string; lyrics?: string | null }[]; // an EP's songs, in order
};

export const STORY_RULES = [
  "Write in the first person, in the songwriter's voice (Paul, who writes as Life Lyrics).",
  "80 to 150 words for a song (an EP may be a little longer).",
  "Open with an observation, a memory, a question or the original inspiration; do not start with \"I wanted to\".",
  "Explain the creative decisions behind the song where the material shows them (its structure, its point of view).",
  "Include at least one concrete, everyday detail taken from the lyrics.",
  "For an EP: the personal why behind it, not a track-by-track synopsis.",
  "End with a lyric quoted WORD FOR WORD, on its own paragraph starting with \"> \": a complete thought, one whole line or two lines that belong together (joined into one sentence, every word kept). Never stop a quote mid-sentence: no line that ends with a dash, a comma or \"...\" unless you also quote the line that finishes it.",
  "For an EP, take the closing quote from the song that carries the EP's ending or its main feeling.",
  "No promotional or search-engine language, no track numbers, no genre labels in the story.",
  "NEVER invent experiences, memories, people, places or intentions that are not in Paul's sentence or the lyrics. Keep what Paul experienced apart from what he imagined.",
  "Each song is the centre of its own world: the story is about the song and the people in it, not about the artist's career.",
];

const strip = (lyrics: string | null | undefined) => (lyrics ?? "").replace(/\r/g, "").split("\n").map((l) => l.replace(/^\*\s*/, "")).join("\n").trim();

export function jenStoryPrompt(i: JenInput): { system: string; user: string } {
  const system = "You are Jen, the artistic director of the music artist Life Lyrics (songwriter Paul). Life Lyrics writes cinematic love songs: brides, flowers, love. You are warm, honest and precise, and you write in plain words.";
  const what = i.kind === "ep" ? `the EP "${i.title}"` : `the song "${i.title}"${i.ep ? ` (from the EP ${i.ep})` : ""}`;
  const out: string[] = [];
  if (i.mode === "suggest") out.push(`Please write the story behind ${what} for its page on lifelyricsmusic.com. Answer with the story only, ready to paste: paragraphs separated by an empty line, no title, no notes before or after.`);
  else out.push(`Please critique the story behind ${what} written below, as its artistic director. Say what works, what does not, and give concrete line-level suggestions. Check it against the rules, and flag anything that is not supported by Paul's sentence or the lyrics (invented facts). If a rewrite helps, give it at the end under "Suggested version:".`);
  out.push(`\nTHE RULES\n${STORY_RULES.map((r) => `- ${r}`).join("\n")}`);
  out.push(`\nPAUL'S INSPIRATION (his own words, the only facts about him you may use)\n${i.inspiration.trim() || "(none given: write only from the lyrics, and say nothing about Paul)"}`);
  if (i.kind === "song") out.push(`\nLYRICS\n${strip(i.lyrics) || "(no lyrics in Lyric Studio)"}`);
  else for (const s of i.songs ?? []) out.push(`\nSONG: ${s.title}\nPaul's inspiration: ${s.inspiration.trim() || "(none)"}\n${strip(s.lyrics) || "(no lyrics)"}`);
  if (i.mode === "critique") out.push(`\nTHE STORY AS WRITTEN\n${i.story.trim()}`);
  else if (i.story.trim()) out.push(`\nTHE CURRENT STORY (for reference; write a better one)\n${i.story.trim()}`);
  return { system, user: out.join("\n") };
}

// The closing "> " quote of a story checked against the lyrics (12 Dec 2026: Jen ended The Night Can Wait with a line
// cut off at its dash). Null when it is fine; else what is wrong, in plain words.
const words = (t: string) =>
  t.toLowerCase().replace(/[\u2018\u2019\u02bc]/g, "'").replace(/[^a-z0-9'\s]+/g, " ").replace(/\s+/g, " ").trim();
export function quoteProblem(story: string, lyrics: (string | null | undefined)[]): string | null {
  const paras = story.replace(/\r/g, "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const last = paras[paras.length - 1] ?? "";
  if (!last.startsWith(">")) return "It does not end with a lyric quote.";
  const quote = last.split("\n").map((l) => l.replace(/^>\s?/, "")).join(" ").trim();
  if (!quote) return "The closing quote is empty.";
  const all = words(lyrics.map((l) => strip(l)).join("\n"));
  if (all && !` ${all} `.includes(` ${words(quote)} `)) return "The closing quote is not word for word from the lyrics.";
  if (/(\u2014|\u2013|-|,|;|:|\.\.\.|\u2026)["'\u201d\u2019]?$/.test(quote)) return "The closing quote stops mid-sentence: it needs the line that finishes it.";
  return null;
}

// The story out of Jen's answer: fences and a leading title dropped.
export function storyFromAnswer(text: string): string {
  return text.replace(/^```[a-z]*\n?|```$/g, "").replace(/^#+ .*\n+/, "").trim();
}
