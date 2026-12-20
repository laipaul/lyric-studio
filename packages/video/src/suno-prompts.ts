// Suno prompts (20 Dec 2026, Paul: "integrate into Lyric Studio all the prompts I need"). A library of reusable
// prompt pieces for Suno's Custom mode, in three kinds: Style (what goes in "Styles"), Exclude (Advanced Options →
// Exclude) and Section tags (the [Brackets] put in the lyrics). Pure rules here; the files in node/suno-prompts.ts
// (workspace\suno-prompts.json for the library, song.json "suno" for the prompt a song was made with).
// Suno's own help pages are short (Exclude: help.suno.com/en/articles/3161921, the sliders: .../6141377); the
// tag syntax ([Verse: whispered]) and the ~1,000-character Style box come from creator guides, and the app says so.

export const SUNO_KINDS = ["style", "exclude", "tag"] as const;
export type SunoKind = (typeof SUNO_KINDS)[number];
export const isSunoKind = (v: unknown): v is SunoKind => typeof v === "string" && (SUNO_KINDS as readonly string[]).includes(v);

// One entry: a style block ("solo concert grand piano, warm full low end, ..."), an exclude list
// ("shouting, oversinging, ...") or one section tag ("[Outro – whispered]").
export type SunoPrompt = { id: string; kind: SunoKind; name: string; text: string; group?: string; note?: string };
export type SunoLibrary = { prompts: SunoPrompt[]; removed: SunoPrompt[] };

// The sliders of Custom mode, as percentages. Audio Influence only shows with an audio upload (a cover, Add vocals,
// Add instrumental): Paul works at about 90%, so the upload carries the sound and the Style text mainly steers the voice.
export type SunoSliders = { weirdness?: number; styleInfluence?: number; audioInfluence?: number; variety?: number };
// The prompt a song was made with (song.json "suno"), or the scratch prompt on the Suno page.
export type SunoSongPrompt = { style: string; exclude: string; lyrics: string; sliders: SunoSliders; model?: string; picked?: string[]; workflow?: SunoWorkflow; vocalGender?: "female" | "male"; maxMode?: boolean };

// How the song is made in Suno (help.suno.com): a new song from the Create form, a Cover of a song or an upload
// (keeps the melody, new style), Add Vocals over an instrumental, an Extend, or with a Voice (your own voice).
export const SUNO_WORKFLOWS = ["create", "upload", "cover", "add-vocals", "extend", "voice"] as const;
export type SunoWorkflow = (typeof SUNO_WORKFLOWS)[number];
export const WORKFLOW_LABEL: Record<SunoWorkflow, string> = {
  create: "New song (Create)",
  upload: "From an audio upload",
  cover: "Cover (new style, same melody)",
  "add-vocals": "Add Vocals to an instrumental",
  extend: "Extend a song",
  voice: "With a Voice (your own voice)",
};
const UPLOAD_FLOWS: SunoWorkflow[] = ["upload", "cover", "add-vocals", "voice"];

// Suno's models in the model picker (help.suno.com/en/articles/13924737, Dec 2026). Every model before v6 is retired:
// old songs stay, new generations use v6.
export const SUNO_MODELS = ["v6.1", "v6.1-wild", "v6", "v6-wild", "v6-mini"] as const;
export const MODEL_HELP: Record<string, string> = {
  "v6.1": "Newest: clearest vocals, best pronunciation, steady to the end, follows detailed prompts and [bracket] cues most closely.",
  "v6.1-wild": "v6.1 with more variety between takes and more diverse melodies; for exploring.",
  v6: "Precise and reliable for a sound you have in mind.",
  "v6-wild": "Less predictable, more varied.",
  "v6-mini": "Fast; the only model on the free plan.",
};

// Creator-reported limits (Suno does not publish them): the Style box takes about 1,000 characters, the lyrics about 5,000.
export const STYLE_LIMIT = 1000;
export const LYRICS_LIMIT = 5000;

export const SLIDER_HELP: { key: keyof SunoSliders; label: string; help: string }[] = [
  { key: "audioInfluence", label: "Audio Influence", help: "Only with an audio upload. High (Paul: about 90%) keeps the upload's sound and arrangement, so the Style text mainly steers the voice." },
  { key: "styleInfluence", label: "Style Influence", help: "Loose to Strong: how closely Suno follows the Style text. Strong when the Style is precise." },
  { key: "weirdness", label: "Weirdness", help: "Safe to Chaos. Suno: 50% is the normal, expected result; higher is more surprising and less coherent." },
  { key: "variety", label: "Variety", help: "v6: Suno rewrites your style tags to add variety. 0 keeps your Styles exactly as written." },
];

export const SUNO_TIPS = [
  "Models: v6.1 follows detailed prompts and [bracket] production cues most closely; the -wild models trade precision for variety. Models before v6 are retired.",
  "Max Mode costs more credits. Suno recommends it for songs over two minutes, covers that should stay close to the original, and steady vocals and style across a track.",
  "Vocal Gender is in Advanced Options; describe the voice itself in Styles (soft, gritty, breathy, …).",
  "Words from Suno's glossary steer well: legato, vibrato, falsetto, belt, crooning, crescendo, sparse, rubato, adagio. \"The more specific your musical vocabulary, the more control you have.\"",
  "A song can be up to 8 minutes on v6. Uploads: up to 8 minutes on Pro / Premier (60 s on the free plan).",
  "After generating: Reuse Prompt makes a new version with the same settings; Edit Lyrics changes words and keeps the song as the base; Replace Section redoes a part in the middle; Remaster (Subtle) cleans the mix and pronunciation but never changes lyrics or style.",
  "Style: 4 to 7 descriptors in this order: genre, tempo / energy, key instruments, vocal, production, mood. More than that and they compete.",
  "Say what you don't want in Exclude, not in Style: \"no drums\" in the Style box is unreliable.",
  "Section tags go on their own line above the lines they belong to. A colon adds directions to a section: [Verse 1: tender, conversational].",
  "Tags are not case sensitive. [End] helps Suno finish cleanly instead of fading or looping.",
  "With Audio Influence around 90%, describe the voice and the delivery: the upload already sets the instruments.",
];

// The library Lyric Studio starts with: the prompts from Paul's chat of 20 Dec 2026, then Suno's standard tags.
export const SEED_PROMPTS: SunoPrompt[] = [
  {
    id: "soulful-female-vocal",
    kind: "style",
    group: "Vocal",
    name: "Soulful female vocal (vocal-only brief)",
    text: "soulful female pop vocal, warm velvety chest voice, luminous head voice, gospel-tinged phrasing, seamless legato, vibrato blooming at phrase ends, soft breaths, tender conversational verses, chorus lift, controlled mixed belt only in final chorus, whispered intimate outro",
    note: "For Audio Influence around 90%: the upload sets the music, this steers the voice.",
  },
  {
    id: "concert-grand-piano",
    kind: "style",
    group: "Piano",
    name: "Concert grand piano",
    text: "solo concert grand piano, warm full low end, close-miked, natural hall reverb, sustain pedal resonance",
  },
  {
    id: "intimate-piano-ballad",
    kind: "style",
    group: "Genre",
    name: "Intimate piano ballad",
    text: "intimate piano ballad, slow tempo, emotional pop",
    note: "Life Lyrics' lane: intimate piano and acoustic.",
  },
  { id: "sparse-piano-vocals", kind: "style", group: "Suno glossary", name: "Sparse piano and vocals", text: "sparse piano and vocals", note: "Suno's glossary tip: specify the texture, sparse or dense." },
  { id: "slow-adagio-ballad", kind: "style", group: "Suno glossary", name: "Slow adagio ballad", text: "slow adagio ballad, rubato" },
  { id: "crescendo-chorus", kind: "style", group: "Suno glossary", name: "Crescendo into the chorus", text: "crescendo into powerful chorus", note: "Suno's glossary tip: use dynamics to shape the emotional intensity." },
  {
    id: "no-synth-pads",
    kind: "exclude",
    group: "Life Lyrics principle",
    name: "No synth pads (they mask the voice)",
    text: "synth pads, ambient pads, pad wash",
    note: "Paul's production principle (20 Dec 2026): a pad holds sound across 200 Hz-12 kHz and masks the voice's warmth, presence and air; without it the lyrics, breaths and vibrato come through.",
  },
  { id: "no-oversinging", kind: "exclude", group: "Vocal", name: "Vocal: no oversinging", text: "shouting, oversinging, long melisma, operatic vibrato, heavy runs" },
  { id: "acoustic-grand-only", kind: "exclude", group: "Piano", name: "Piano: acoustic grand only", text: "electric piano, synth piano, upright piano, honky-tonk, lo-fi, Rhodes" },
  // Paul's own section tags.
  { id: "tag-intro-grand-piano", kind: "tag", group: "Paul's tags", name: "Intro on solo grand piano", text: "[Intro: solo grand piano]" },
  { id: "tag-verse-tender", kind: "tag", group: "Paul's tags", name: "Tender, conversational verse", text: "[Verse 1: tender, conversational]" },
  { id: "tag-chorus-lift", kind: "tag", group: "Paul's tags", name: "Chorus that lifts", text: "[Chorus: lift]" },
  { id: "tag-final-chorus-belt", kind: "tag", group: "Paul's tags", name: "Final chorus, key change, belted", text: "[Final Chorus – Key Change, belted]" },
  { id: "tag-outro-whispered", kind: "tag", group: "Paul's tags", name: "Whispered outro", text: "[Outro – whispered]" },
  // Suno's standard structure tags.
  ...(
    [
      ["Intro", "[Intro]"],
      ["Verse 1", "[Verse 1]"],
      ["Verse 2", "[Verse 2]"],
      ["Pre-Chorus", "[Pre-Chorus]"],
      ["Chorus", "[Chorus]"],
      ["Bridge", "[Bridge]"],
      ["Final Chorus", "[Final Chorus]"],
      ["Outro", "[Outro]"],
      ["End", "[End]"],
    ] as const
  ).map(([name, text]) => ({ id: `tag-${slug(name)}`, kind: "tag" as const, group: "Structure", name, text })),
  // Suno's standard instrumental, voice and dynamics tags.
  ...(
    [
      ["Instrumental", "Instrumental break", "[Instrumental Break]"],
      ["Instrumental", "Piano solo", "[Piano Solo]"],
      ["Voice", "Whisper", "[Whisper]"],
      ["Voice", "Spoken word", "[Spoken Word]"],
      ["Voice", "Harmony", "[Harmony]"],
      ["Voice", "Female vocal", "[Female Vocal]"],
      ["Dynamics", "Key change", "[Key Change]"],
      ["Dynamics", "Crescendo", "[Crescendo]"],
      ["Dynamics", "Fade out", "[Fade Out]"],
    ] as const
  ).map(([group, name, text]) => ({ id: `tag-${slug(name)}`, kind: "tag" as const, group, name, text })),
];

function slug(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "prompt";
}

// A new id for a name, not used by any entry (removed ones included, so a Restore never clashes).
export function newPromptId(name: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const base = slug(name);
  let id = base;
  for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
  return id;
}

const oneLine = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

// A section tag is always one [bracketed] line: "Outro – whispered" becomes "[Outro – whispered]".
export function cleanTag(text: string): string {
  const t = text.replace(/\s+/g, " ").trim().replace(/^\[+|\]+$/g, "").trim();
  return t ? `[${t}]` : "";
}

export function cleanPrompt(raw: unknown): SunoPrompt | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (!isSunoKind(r.kind)) return null;
  const name = oneLine(r.name, 120);
  let text = typeof r.text === "string" ? r.text.trim().slice(0, 3000) : "";
  if (r.kind === "tag") text = cleanTag(text);
  else text = text.replace(/\s+/g, " ");
  const id = oneLine(r.id, 100);
  if (!id || !/^[a-z0-9][a-z0-9-]*$/.test(id) || !text) return null;
  const p: SunoPrompt = { id, kind: r.kind, name: name || text.slice(0, 60), text };
  const group = oneLine(r.group, 60);
  const note = oneLine(r.note, 400);
  if (group) p.group = group;
  if (note) p.note = note;
  return p;
}

// The library as kept: known entries, each id once; a library file without prompts starts from the seed.
export function cleanLibrary(raw: unknown): SunoLibrary {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  const seen = new Set<string>();
  const list = (v: unknown) => {
    const out: SunoPrompt[] = [];
    for (const x of Array.isArray(v) ? v : []) {
      const p = cleanPrompt(x);
      if (p && !seen.has(p.id)) (seen.add(p.id), out.push(p));
    }
    return out;
  };
  if (!r || !Array.isArray(r.prompts)) return { prompts: SEED_PROMPTS.map((p) => ({ ...p })), removed: [] };
  const prompts = list(r.prompts);
  return { prompts, removed: list(r.removed) };
}

// Descriptors of a comma list, trimmed, empty ones dropped.
const parts = (text: string) => text.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Joins comma lists into one, each descriptor once (case and punctuation ignored), in the order given.
export function joinLists(texts: string[]): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of texts)
    for (const p of parts(t)) {
      const k = key(p);
      if (k && !seen.has(k)) (seen.add(k), out.push(p));
    }
  return out.join(", ");
}

// Suno's Style box from the picked style blocks; its Exclude box from the picked exclude lists. A descriptor that is
// both wanted and excluded stays out of Exclude (the Style wins) and is named, so nothing contradicts itself.
export function composePrompt(library: SunoPrompt[], picked: string[]): { style: string; exclude: string; clashes: string[] } {
  const byId = new Map(library.map((p) => [p.id, p]));
  const chosen = picked.map((id) => byId.get(id)).filter((p): p is SunoPrompt => !!p);
  const style = joinLists(chosen.filter((p) => p.kind === "style").map((p) => p.text));
  const wanted = new Set(parts(style).map(key));
  const excludeAll = parts(joinLists(chosen.filter((p) => p.kind === "exclude").map((p) => p.text)));
  const clashes = excludeAll.filter((p) => wanted.has(key(p)));
  return { style, exclude: excludeAll.filter((p) => !wanted.has(key(p))).join(", "), clashes };
}

// Puts a section tag on its own line at the cursor: at the start of the line the cursor is on (a tag never splits
// a sung line), with a blank line before it when it starts a new section after text. Returns the new text and where
// the cursor goes (just after the tag's line).
export function insertTag(lyrics: string, at: number, tag: string): { text: string; cursor: number } {
  const t = cleanTag(tag);
  if (!t) return { text: lyrics, cursor: at };
  const pos = Math.max(0, Math.min(at, lyrics.length));
  const lineStart = lyrics.lastIndexOf("\n", pos - 1) + 1;
  const before = lyrics.slice(0, lineStart);
  const after = lyrics.slice(lineStart);
  const prevLine = before.replace(/\n$/, "").split("\n").pop() ?? "";
  const gap = before && prevLine.trim() && !/^\[.*\]$/.test(prevLine.trim()) ? "\n" : "";
  const insert = `${gap}${t}\n`;
  return { text: `${before}${insert}${after}`, cursor: before.length + insert.length };
}

// Section tags found in lyrics ([...] on a line of their own), for the count under the lyrics box.
export const tagsIn = (lyrics: string) => lyrics.split(/\r?\n/).map((l) => l.trim()).filter((l) => /^\[[^\]]+\]$/.test(l));

const pct = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : undefined);

export function cleanSliders(raw: unknown): SunoSliders {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out: SunoSliders = {};
  for (const k of ["weirdness", "styleInfluence", "audioInfluence", "variety"] as const) {
    const v = pct(r[k]);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

export function cleanSongPrompt(raw: unknown): SunoSongPrompt | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").slice(0, max) : "");
  const p: SunoSongPrompt = {
    style: text(r.style, 3000).replace(/\s+/g, " ").trim(),
    exclude: text(r.exclude, 3000).replace(/\s+/g, " ").trim(),
    lyrics: text(r.lyrics, 20000).replace(/\s+$/, ""),
    sliders: cleanSliders(r.sliders),
  };
  const model = oneLine(r.model, 40);
  if (model) p.model = model;
  if (Array.isArray(r.picked)) {
    const ids = [...new Set(r.picked.filter((x): x is string => typeof x === "string" && /^[a-z0-9][a-z0-9-]{0,99}$/.test(x)))];
    if (ids.length) p.picked = ids;
  }
  if (typeof r.workflow === "string" && (SUNO_WORKFLOWS as readonly string[]).includes(r.workflow)) p.workflow = r.workflow as SunoWorkflow;
  if (r.vocalGender === "female" || r.vocalGender === "male") p.vocalGender = r.vocalGender;
  if (r.maxMode === true) p.maxMode = true;
  const empty = !p.style && !p.exclude && !p.lyrics && !Object.keys(p.sliders).length && !p.model;
  return empty ? null : p;
}

// The Audio Influence Paul works with (20 Dec 2026).
export const DEFAULT_SLIDERS: SunoSliders = { audioInfluence: 90 };
export const DEFAULT_PROMPT: SunoSongPrompt = { style: "", exclude: "synth pads, ambient pads, pad wash", lyrics: "", sliders: { ...DEFAULT_SLIDERS }, workflow: "upload", model: "v6.1", vocalGender: "female" };

// Adds a block to a box (each descriptor once), keeping what Paul typed there.
export const addToList = (box: string, block: string) => joinLists([box, block]);

// Takes a block's descriptors out of a box again (case and punctuation ignored); everything else stays as typed.
export function removeFromList(box: string, block: string): string {
  const drop = new Set(parts(block).map(key));
  return parts(box).filter((p) => !drop.has(key(p))).join(", ");
}

// Descriptors that are both in Style and in Exclude: Suno gets contradicting orders.
export function clashesOf(style: string, exclude: string): string[] {
  const wanted = new Set(parts(style).map(key));
  return parts(exclude).filter((p) => wanted.has(key(p)));
}

// Whether all of a block's descriptors are in a box (the block shows as picked).
export function listHas(box: string, block: string): boolean {
  const have = new Set(parts(box).map(key));
  const want = parts(block).map(key);
  return want.length > 0 && want.every((k) => have.has(k));
}

// ---- the adviser (20 Dec 2026, Paul: "make it part of the Suno prompt adviser I need") ---------------------------
// Plain-word advice on the prompt being written, each with a one-click fix where there is a safe one. No network.

export type SunoAdvice = { id: string; level: "warn" | "tip"; text: string; fix?: { label: string; prompt: SunoSongPrompt } };

const INSTRUMENTS = /\b(piano|keys|guitars?|drums?|percussion|strings|violins?|cellos?|orchestra(l)?|synths?|bass|pads?|organ|harp|brass|horns?|sax(ophone)?|flute|ukulele|rhodes)\b/i;
const NEGATION = /^(no|without|avoid|not|never|minus)\s+(.+)$/i;
const STRUCTURE_TAG = /^\[\s*(intro|verse|pre-?chorus|chorus|final chorus|post-?chorus|bridge|hook|refrain|break|instrumental|interlude|outro|end)\b/i;

// Section tags for lyrics written without any: blocks are separated by blank lines; the block sung most often is the
// chorus (its last time [Final Chorus] when it comes 3 times or more), a repeated block always just before a chorus
// is the pre-chorus, the other blocks are verses, a block met once between choruses after the second verse is the
// bridge, a short last block (1-2 lines) is the outro. [Intro] goes on top and [End] at the bottom.
export function suggestTags(lyrics: string): string {
  const blocks = lyrics.replace(/\r\n/g, "\n").trim().split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  if (!blocks.length) return lyrics;
  const norm = (b: string) => b.toLowerCase().replace(/^\*\s*/gm, "").replace(/[^a-z0-9à-ÿ]+/g, " ").trim();
  const keys = blocks.map(norm);
  const count = new Map<string, number>();
  for (const k of keys) count.set(k, (count.get(k) ?? 0) + 1);
  const repeated = [...count].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1] || keys.indexOf(a[0]) - keys.indexOf(b[0]));
  const chorus = repeated[0]?.[0] ?? null;
  const isChorus = (i: number) => keys[i] === chorus;
  const pre = new Set(repeated.slice(1).map(([k]) => k).filter((k) => keys.every((x, i) => x !== k || isChorus(i + 1))));
  const chorusAt = keys.map((_, i) => i).filter(isChorus);
  const lastChorus = chorusAt.length >= 3 ? chorusAt[chorusAt.length - 1] : -1;
  let verse = 0;
  const labels = blocks.map((b, i) => {
    if (isChorus(i)) return i === lastChorus ? "[Final Chorus]" : "[Chorus]";
    if (pre.has(keys[i])) return "[Pre-Chorus]";
    if (repeated.some(([k]) => k === keys[i])) return "[Chorus]";
    const last = i === blocks.length - 1;
    if (last && i > 0 && b.split("\n").length <= 2) return "[Outro]";
    const choruses = chorusAt.filter((c) => c < i).length;
    if (verse >= 2 && choruses >= 2 && chorusAt.some((c) => c > i)) return "[Bridge]";
    verse += 1;
    return `[Verse ${verse}]`;
  });
  return ["[Intro]", "", ...blocks.flatMap((b, i) => [labels[i], b, ""]), "[End]"].join("\n");
}

export function adviseSuno(p: SunoSongPrompt): SunoAdvice[] {
  const out: SunoAdvice[] = [];
  const styleParts = parts(p.style);
  const ai = p.sliders.audioInfluence;

  if (p.style.length > STYLE_LIMIT)
    out.push({ id: "style-long", level: "warn", text: `The Styles box has ${p.style.length} characters; Suno takes about ${STYLE_LIMIT}. Shorten it, or the end may be cut off.` });

  // Life Lyrics production principle (Paul, 20 Dec 2026): no synth pads, they mask the voice (spectral masking).
  const pads = styleParts.filter((s) => /\bpads?\b|\bpad wash\b/i.test(s) && !NEGATION.test(s));
  if (pads.length)
    out.push({
      id: "synth-pads",
      level: "warn",
      text: `"${pads.join('", "')}": your production principle is no synth pads. A pad holds sound across the voice's whole range and masks its warmth, clarity and breath; without it the lyrics and vibrato come through.`,
      fix: { label: "Move to Exclude", prompt: { ...p, style: styleParts.filter((s) => !pads.includes(s)).join(", "), exclude: joinLists([p.exclude, "synth pads, ambient pads, pad wash"]) } },
    });
  else if (p.style.trim() && !/\bpads?\b/i.test(p.exclude))
    out.push({ id: "no-pads-excluded", level: "tip", text: "Your principle: no synth pads (they mask the voice). Exclude doesn't say so yet.", fix: { label: "Exclude synth pads", prompt: { ...p, exclude: joinLists([p.exclude, "synth pads, ambient pads, pad wash"]) } } });

  const negated = styleParts.filter((s) => NEGATION.test(s));
  if (negated.length) {
    const moved = negated.map((s) => s.replace(NEGATION, "$2").trim());
    out.push({
      id: "style-negation",
      level: "warn",
      text: `"${negated.join('", "')}" in Styles: Suno often reads a "no" as the word itself. Leave it out in Exclude instead.`,
      fix: { label: "Move to Exclude", prompt: { ...p, style: styleParts.filter((s) => !NEGATION.test(s)).join(", "), exclude: joinLists([p.exclude, moved.join(", ")]) } },
    });
  }

  const clashes = clashesOf(p.style, p.exclude);
  if (clashes.length)
    out.push({ id: "clash", level: "warn", text: `Both wanted and excluded: ${clashes.join(", ")}. Suno gets two opposite orders.`, fix: { label: "Keep them in Styles only", prompt: { ...p, exclude: removeFromList(p.exclude, clashes.join(", ")) } } });

  if (styleParts.length > 7)
    out.push({ id: "style-many", level: "tip", text: `${styleParts.length} descriptors in Styles. Creators find that beyond about 7 they start to compete, so put the ones that matter most first.` });

  if (ai !== undefined && ai >= 80) {
    const inst = styleParts.filter((s) => INSTRUMENTS.test(s));
    if (inst.length)
      out.push({ id: "audio-instruments", level: "tip", text: `At ${ai}% Audio Influence your upload sets the instruments, so ${inst.length === 1 ? "this descriptor does" : `these ${inst.length} descriptors do`} little (${inst.slice(0, 3).join("; ")}${inst.length > 3 ? "; …" : ""}). The voice words do the steering. Keep them only to hold on to the upload's sound.` });
    if (p.style && !/\b(vocal|voice|sing|sung|belt|whisper|falsetto|head voice|chest voice|choir|harmon)/i.test(p.style))
      out.push({ id: "audio-no-voice", level: "tip", text: `At ${ai}% Audio Influence the Styles box is your main way to shape the voice, and it says nothing about it yet. Add a vocal style (e.g. the soulful female vocal brief).` });
  }
  if (ai !== undefined && ai < 80 && ai > 0)
    out.push({ id: "audio-low", level: "tip", text: `Audio Influence ${ai}%: Suno follows your upload loosely. You usually work at about 90% to keep its sound.` });

  if (!p.style.trim() && (p.lyrics.trim() || p.exclude.trim())) out.push({ id: "style-empty", level: "tip", text: "Styles is empty: click a style block or type genre, voice and mood." });

  const flow = p.workflow;
  if (ai !== undefined && flow && !UPLOAD_FLOWS.includes(flow))
    out.push({ id: "audio-no-upload", level: "tip", text: "Audio Influence only shows when you start from audio (an upload, a Cover, Add Vocals or a Voice). For this workflow Suno ignores it." });
  if (flow === "add-vocals" && p.style && !INSTRUMENTS.test(p.style))
    out.push({ id: "add-vocals-describe", level: "tip", text: "Add Vocals: Suno's advice is to describe the existing instrumental as accurately as you can in Styles, plus the vocal you want. Its slider is called Audio Strength." });
  if (flow === "cover") out.push({ id: "cover", level: "tip", text: "A Cover keeps the melody and changes the style: put the new style in Styles. Suno says it can take a few tries; Max Mode helps a cover stay close to the original." });
  if (flow === "voice" && (ai === undefined || ai < 70)) out.push({ id: "voice-audio", level: "tip", text: "With a Voice, Suno advises setting Audio Influence fairly high." });
  if (flow === "extend") out.push({ id: "extend", level: "tip", text: "Extend replaces everything after the point you pick (music and lyrics). Type only the new lyrics, then Get Whole Song to stitch it." });
  if (p.sliders.variety !== undefined && p.sliders.variety > 0)
    out.push({ id: "variety", level: "tip", text: `Variety ${p.sliders.variety}%: Suno will rewrite your style tags. Set it to 0 to keep your Styles exactly as written.`, fix: { label: "Set Variety to 0", prompt: { ...p, sliders: { ...p.sliders, variety: 0 } } } });
  if (p.model && /^v?[1-5](\.|$)/i.test(p.model.trim())) out.push({ id: "old-model", level: "warn", text: `${p.model}: Suno retired every model before v6. New generations use v6 or v6.1.`, fix: { label: "Use v6.1", prompt: { ...p, model: "v6.1" } } });
  const gender = /\b(female|woman|girl)\b/i.test(p.style) ? "female" : /\b(male|man|boy)\b/i.test(p.style) ? "male" : null;
  if (gender && p.vocalGender && p.vocalGender !== gender)
    out.push({ id: "gender-clash", level: "warn", text: `Styles asks for a ${gender} vocal but Vocal Gender is set to ${p.vocalGender}.`, fix: { label: `Set Vocal Gender to ${gender}`, prompt: { ...p, vocalGender: gender } } });
  else if (gender && !p.vocalGender)
    out.push({ id: "gender-set", level: "tip", text: `Styles asks for a ${gender} vocal: also pick ${gender === "female" ? "Female" : "Male"} under Advanced Options → Vocal Gender.`, fix: { label: `Note Vocal Gender ${gender}`, prompt: { ...p, vocalGender: gender } } });
  const words = p.lyrics.split(/\s+/).filter((w) => w && !/^\[/.test(w)).length;
  if (!p.maxMode && (words > 250 || flow === "cover"))
    out.push({ id: "max-mode", level: "tip", text: `${flow === "cover" ? "A cover" : "A long song"}: Suno recommends Max Mode (more credits) for songs over two minutes and covers that should stay close to the original, for steady vocals and style.`, fix: { label: "Note Max Mode on", prompt: { ...p, maxMode: true } } });

  const lyrics = p.lyrics.trim();
  if (lyrics) {
    const tags = tagsIn(p.lyrics);
    if (!tags.length) out.push({ id: "lyrics-untagged", level: "tip", text: "The lyrics have no section tags. Tagging verses and choruses helps Suno build the song's shape.", fix: { label: "Tag the sections", prompt: { ...p, lyrics: suggestTags(p.lyrics) } } });
    else if (!tags.some((t) => /^\[\s*end\b/i.test(t))) out.push({ id: "lyrics-no-end", level: "tip", text: "No [End] tag: Suno may fade out, loop or add a section after your last line.", fix: { label: "Add [End]", prompt: { ...p, lyrics: `${p.lyrics.replace(/\s+$/, "")}\n\n[End]` } } });
    if (tags.length && !tags.some((t) => STRUCTURE_TAG.test(t))) out.push({ id: "lyrics-no-structure", level: "tip", text: "Your tags have no structure tags ([Verse], [Chorus], …). Suno uses them to know where the chorus lifts." });
    if (p.lyrics.length > LYRICS_LIMIT) out.push({ id: "lyrics-long", level: "warn", text: `The lyrics have ${p.lyrics.length} characters; Suno takes about ${LYRICS_LIMIT}.` });
  }
  return out;
}
