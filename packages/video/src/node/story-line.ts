// Prepare → Storyboard (11 Nov 2026): the song's story line holds every clip the videos use, in one order: the song's
// own clips, clips of a shared collection chosen one by one (a small badge names the collection; removing one takes it
// out of this song only, never out of the collection) and "the app picks" cards (one card = a whole collection; its
// clips without a place of their own play at that place). Kept in clips.json ("order" with "collection:<name>" for a
// card, "picked": { collection: [clip names] }) and song.json "collections" (the collections the line uses, which
// Make syncs). Before 11 Nov 2026 a ticked collection mixed in all of its clips after the story line: such a song is
// shown, and saved once, as one card at the end of its line (its clips Shape had placed keep their places as picked
// clips), so its videos stay the same. No rendering code is imported here, so the studio's server can use it.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { makeThumbnail, type Workspace } from "@lyric/db";

import { folderClips, songClipsCollection, type ClipAsset } from "./assets";
import { assetLabels, NO_LABELS, type AssetLabels, type StoryEntry } from "../labels";
import { singerPlaces, type PlacePlan } from "../singer-places";
import { readStoryboard } from "./storyboard-read";
import { clipRoles, songSingingLines } from "./clip-roles";
import { SOURCE_FILE } from "./collection";
import { cardKey, cardOf, inClipOrder, isOmitted, readClipEdits, setClipOmit, withSongOrder, writeClipEdits, type ClipEdits } from "./clip-edits";
import { notesForClips, readClipNotes, setClipNote } from "./clip-notes";
import { collectionFolder } from "./collections";
import { songCollections } from "./project-settings";
import { readRecipe, writeRecipe } from "./recipe";
import { listCards } from "./characters/cards";
import { animateFor, readShotListFile, SHOTLIST_FILE, slotOf, type Slot } from "./shotlist";
import { shotLooks } from "./shot-looks";
import { sharedCollections, songPathsById } from "./song-folder";
import { songText } from "./textboard";
import { transitionNotes } from "./transition-notes";

export type StoryCard = { collection: string; clips: number; thumbs: string[] }; // "Flowers · app picks · N clips"
// A planned slot from the shot list (C2): its picture is made later (C3); Make skips it until then.
// look: the look a character wears in this shot (shot-looks.ts), its picture as thumb; lookProblem: in plain words.
export type SlotCard = { id: string; name: string; thumb: string | null; locked: boolean; look?: string; lookProblem?: string | null } | { id: null; name: string; thumb: null; locked: false; look?: string; lookProblem?: string | null };
export type StorySlot = Slot & { animateWith: string; animateIsDefault: boolean; cast: SlotCard[]; place: SlotCard | null; lineText: string | null };
// transitions: what the app changed so a dissolve with this clip never freezes a frame (node/transition-notes.ts).
// shot: the shot list item this clip fills (Creation → Production "Use for shot", 23 Nov 2026): the card keeps its story.
export type StoryItem = { key: string; clip?: ClipAsset & { collection?: string; transitions?: string[] }; card?: StoryCard; slot?: StorySlot; shot?: StorySlot & { number: number } };
export type SongStory = { items: StoryItem[]; collections: string[] };

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

async function collectionClips(ws: Workspace, name: string): Promise<ClipAsset[]> {
  if (!sharedCollections(ws).includes(name)) return [];
  return (await folderClips(ws, collectionFolder(ws, name), name)).clips;
}

function songRoot(ws: Workspace, projectId: string): { root: string; clips: string; recipe: string | null } {
  const paths = songPathsById(ws, projectId);
  if (paths.legacy || !paths.clips) throw new Error("This song has no folder yet: run the migration first (pnpm songs:migrate).");
  return { root: paths.root, clips: paths.clips, recipe: paths.recipe };
}

// song.json "collections": the collections the story line uses (picked clips or a card), in the order they appear.
function syncSongCollections(ws: Workspace, projectId: string, edits: ClipEdits): void {
  const { recipe: file } = songRoot(ws, projectId);
  const used: string[] = [];
  const add = (c: string) => !used.includes(c) && used.push(c);
  for (const e of edits.order) {
    const card = cardOf(e);
    if (card !== null) add(card);
    else for (const [c, names] of Object.entries(edits.picked ?? {})) if (names.some((n) => same(n, e))) add(c);
  }
  for (const c of Object.keys(edits.picked ?? {})) add(c);
  const before = songCollections(ws, projectId);
  if (JSON.stringify(before) === JSON.stringify(used)) return;
  const path0 = file ?? path.join(songPathsById(ws, projectId).root, "song.json");
  const recipe = readRecipe(path0);
  const { collections: _c, ...rest } = recipe;
  writeRecipe(path0, { ...rest, collections: used }); // an empty list too: no shared collections (also when inherited)
}

// The first time a song from before the picker is shown: each collection it uses without picked clips or a card
// becomes a card at the end of the line; the collection clips Shape had placed become picked clips at their place
// (the videos stay the same: those keep their rank, the others follow the line as before).
async function migrate(ws: Workspace, projectId: string, ownFiles: readonly string[]): Promise<ClipEdits> {
  const { root } = songRoot(ws, projectId);
  let edits = readClipEdits(root);
  const legacy = songCollections(ws, projectId).filter((c) => !edits.order.includes(cardKey(c)) && !edits.picked?.[c]?.length);
  if (!legacy.length) return edits;
  edits = withSongOrder(edits, ownFiles, inClipOrder(edits, ownFiles)); // every own clip has its place first
  const picked = { ...(edits.picked ?? {}) };
  const order = [...edits.order];
  for (const c of legacy) {
    const names = (await collectionClips(ws, c)).map((x) => x.name);
    const placed = order.filter((e) => cardOf(e) === null && !ownFiles.some((f) => same(f, e)) && names.some((n) => same(n, e)));
    if (placed.length) picked[c] = placed;
    order.push(cardKey(c));
  }
  return writeClipEdits(root, { ...edits, order, ...(Object.keys(picked).length ? { picked } : {}) });
}

// The story line as Prepare → Storyboard shows it (own clips come from songAssets; this adds the rest in place).
export async function songStory(ws: Workspace, projectId: string, ownAll: readonly ClipAsset[]): Promise<SongStory> {
  const { root, recipe } = songRoot(ws, projectId);
  // Singing takes and clips only for a Lyrics Sync line are not story moments: they never show here (their entries in clips.json stay).
  const roles = clipRoles(root, recipe, ownAll.map((c) => c.name));
  const own = ownAll.filter((c) => (roles.get(c.name) ?? "story") === "story");
  const ownNames = own.map((c) => c.name);
  const edits = await migrate(ws, projectId, ownNames);
  const notes = readClipNotes(root);
  const fits = transitionNotes(root);
  const withFits = <T extends { name: string }>(c: T) => (fits.has(c.name.toLowerCase()) ? { ...c, transitions: fits.get(c.name.toLowerCase())! } : c);
  const byCollection = new Map<string, ClipAsset[]>();
  const clipsOfCollection = async (c: string) => {
    if (!byCollection.has(c)) byCollection.set(c, await collectionClips(ws, c));
    return byCollection.get(c)!;
  };
  const items: StoryItem[] = [];
  const shotList = readShotListFile(path.join(root, SHOTLIST_FILE));
  const slots = shotList?.slots ?? [];
  const slotView = slots.length ? slotViews(ws, projectId) : null;
  // A clip that fills a shot keeps that shot's story (what happens, people, line, #tag) and its number.
  const numbered = [...slots].sort((a, b) => a.order - b.order);
  const shotOf = (clip: string): StoryItem["shot"] => {
    const id = Object.entries(shotList?.filled ?? {}).find(([, c]) => same(c, clip))?.[0];
    const slot = id ? slots.find((x) => x.id === id) : undefined;
    return slot && slotView ? { ...slotView(slot), number: numbered.indexOf(slot) + 1 } : undefined;
  };
  // The collections the line uses, loaded once (a card's clips, picked clips).
  for (const c of new Set([...edits.order.flatMap((e) => { const card = cardOf(e); return card !== null ? [card] : []; }), ...Object.keys(edits.picked ?? {})])) await clipsOfCollection(c);
  const entries = storyOrderEntries(edits, ownNames, slots.map((x) => x.id), (c, name) => byCollection.get(c)?.find((x) => same(x.name, name))?.name ?? null);
  for (const entry of entries) {
    if (entry.kind === "slot") {
      const slot = slots.find((x) => x.id === entry.id);
      if (slot && slotView) items.push({ key: entry.key, slot: slotView(slot) });
      continue;
    }
    if (entry.kind === "card") {
      const list = (byCollection.get(entry.collection) ?? []).filter((x) => !x.duplicateOf);
      const placed = list.filter((x) => edits.order.some((o) => same(o, x.name)));
      const rest = list.filter((x) => !placed.includes(x));
      items.push({ key: entry.key, card: { collection: entry.collection, clips: rest.length, thumbs: rest.flatMap((x) => (x.thumb ? [x.thumb] : [])).slice(0, 4) } });
      continue;
    }
    if (entry.kind === "own") {
      const mine = own.find((c) => same(c.name, entry.name))!;
      const shot = shotOf(mine.name);
      items.push({ key: mine.name, clip: withFits(mine), ...(shot ? { shot } : {}) });
      continue;
    }
    const asset = (byCollection.get(entry.collection) ?? []).find((x) => same(x.name, entry.name))!;
    const note = notesForClips(notes, [asset]).get(asset.name) ?? null;
    items.push({ key: asset.name, clip: withFits({ ...asset, collection: entry.collection, omit: isOmitted(edits, asset.name), note }) });
  }
  return { items, collections: songCollections(ws, projectId) };
}

// The story line's order (Prepare → Storyboard's cards, in order): clips.json "order" (planned slots, "the app picks"
// cards, own clips, clips picked from a collection), then the song's own clips without a place yet (as Make plays
// them). Names left from an older order (a removed clip or collection) are skipped. One function for the Storyboard's
// cards and the labels (songLabels), so both always count the same cards.
// inCollection(collection, name): the clip's file name in that collection, null when it is not there (any more).
export type OrderEntry =
  | { kind: "slot"; key: string; id: string }
  | { kind: "card"; key: string; collection: string }
  | { kind: "own"; key: string; name: string }
  | { kind: "picked"; key: string; name: string; collection: string };
export function storyOrderEntries(edits: ClipEdits, ownNames: readonly string[], slotIds: readonly string[], inCollection: (collection: string, name: string) => string | null): OrderEntry[] {
  const out: OrderEntry[] = [];
  const shown = new Set<string>();
  const ownInOrder = inClipOrder(edits, ownNames);
  for (const e of [...edits.order, ...ownInOrder.filter((n) => !edits.order.some((o) => same(o, n)))]) {
    const slotId = slotOf(e);
    if (slotId !== null) {
      const id = slotIds.find((x) => x.toLowerCase() === slotId.toLowerCase());
      if (id !== undefined) out.push({ kind: "slot", key: e, id });
      continue;
    }
    const card = cardOf(e);
    if (card !== null) {
      out.push({ kind: "card", key: e, collection: card });
      continue;
    }
    if (shown.has(e.toLowerCase())) continue;
    const mine = ownNames.find((n) => same(n, e));
    if (mine) {
      out.push({ kind: "own", key: mine, name: mine });
      shown.add(e.toLowerCase());
      continue;
    }
    const from = Object.entries(edits.picked ?? {}).find(([, names]) => names.some((n) => same(n, e)))?.[0];
    if (!from) continue;
    const name = inCollection(from, e);
    if (!name) continue; // removed from the collection since
    out.push({ kind: "picked", key: name, name, collection: from });
    shown.add(e.toLowerCase());
  }
  return out;
}

// The song's labels (labels.ts): B-roll = its Storyboard card number, singers S1, S2… by line. Read from the files
// only (clips.json, song.json, the shot list, the clips and collection folders), no hashing or probing, so every view
// can add them cheaply. Never throws: a song without a folder has no labels.
export function songLabels(ws: Workspace, projectId: string): AssetLabels {
  try {
    const paths = songPathsById(ws, projectId);
    if (paths.legacy || !paths.clips) return NO_LABELS;
    const root = paths.root;
    const files = (folder: string) => (existsSync(folder) ? readdirSync(folder).filter((f) => SOURCE_FILE.test(f) && statSync(path.join(folder, f)).isFile()) : []);
    const all = files(paths.clips);
    const roles = clipRoles(root, paths.recipe, all);
    const ownNames = all.filter((n) => (roles.get(n) ?? "story") === "story");
    const edits = readClipEdits(root);
    const slots = readShotListFile(path.join(root, SHOTLIST_FILE))?.slots ?? [];
    const shared = sharedCollections(ws);
    const inFolder = new Map<string, string[]>();
    const collectionFiles = (c: string) => {
      if (!inFolder.has(c)) inFolder.set(c, shared.includes(c) ? files(collectionFolder(ws, c)) : []);
      return inFolder.get(c)!;
    };
    const entries = storyOrderEntries(edits, ownNames, slots.map((x) => x.id), (c, name) => collectionFiles(c).find((x) => same(x, name)) ?? null);
    const storyOrder: StoryEntry[] = entries.map((e) =>
      e.kind === "slot" ? { kind: "slot", id: e.id } : e.kind === "card" ? { kind: "card", collection: e.collection, clips: collectionFiles(e.collection).filter((x) => !edits.order.some((o) => same(o, x))) } : { kind: "clip", name: e.name },
    );
    const source = singingSources(root);
    return assetLabels({ storyOrder, singingAnchors: songSingingLines(paths.recipe).map((a) => ({ ...a, source: source.get(a.clip.toLowerCase()) ?? path.parse(a.clip).name })) });
  } catch {
    return NO_LABELS;
  }
}

// Where each singing clip comes from (Creation's lip-sync takes in pictures\pictures.json, read here without importing
// animate.ts): "<music video or picture> · 1:02–1:09" (the part of the song it sings), by the clip it was sent as.
const songClock = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor((ms % 60_000) / 1000)).padStart(2, "0")}`;
function singingSources(songRoot: string): Map<string, string> {
  const out = new Map<string, string>();
  const file = path.join(songRoot, "pictures", "pictures.json");
  if (!existsSync(file)) return out;
  try {
    const raw = JSON.parse(readFileSync(file, "utf8")) as { pictures?: Record<string, { takes?: { kind?: string; sent?: string; clip?: string; sync_ms?: number; to_ms?: number }[] }> };
    for (const [picture, rec] of Object.entries(raw.pictures ?? {})) {
      for (const t of rec?.takes ?? []) {
        const sent = t.sent ?? t.clip;
        if (t.kind !== "lipsync" || !sent) continue;
        const when = typeof t.sync_ms === "number" && typeof t.to_ms === "number" && t.to_ms > t.sync_ms ? ` · ${songClock(t.sync_ms)}–${songClock(t.to_ms)}` : "";
        out.set(sent.toLowerCase(), `${path.parse(picture).name}${when}`); // the newest take sent as that clip
      }
    }
  } catch {
    // an unreadable file: the clip's own name is shown
  }
  return out;
}

// How a slot shows: its characters' and scene's cards (thumbnail, locked or not; a name with no card any more shows
// as just the name), the lyric line's words and the animation model (named, or the default for the shot type).
function slotViews(ws: Workspace, projectId: string): (slot: Slot) => StorySlot {
  const cards = listCards(ws);
  const wornIn = shotLooks(ws, projectId);
  const lines = songText(ws, projectId).lines;
  const find = (kind: "character" | "scene", name: string): SlotCard => {
    const c = cards.find((x) => x.kind === kind && same(x.name, name));
    return c ? { id: c.id, name: c.name, thumb: c.thumbnail, locked: c.status === "locked" } : { id: null, name, thumb: null, locked: false };
  };
  return (slot) => ({
    ...slot,
    animateWith: animateFor(slot),
    animateIsDefault: !slot.animate,
    // Each character in the look they wear in this shot (its picture and name; 23 Nov 2026).
    cast: (() => {
      const worn = wornIn(slot);
      return slot.characters.map((n): SlotCard => {
        const c = find("character", n);
        const w = worn.find((x) => same(x.character, n));
        return c.id && w ? { ...c, thumb: w.picture ?? c.thumb, locked: w.locked, look: w.look, lookProblem: w.problem } : c;
      });
    })(),
    place: slot.scene ? find("scene", slot.scene) : null,
    lineText: slot.line !== null ? (lines.find((l) => l.number === slot.line)?.text ?? null) : null,
  });
}

// "From a collection…": clips chosen in the picker join the end of the story line (each once); `whole`: the
// collection as one "the app picks" card. Returns the story keys added.
export async function addFromCollection(ws: Workspace, projectId: string, collection: unknown, clips: unknown, whole: unknown): Promise<string[]> {
  const name = String(collection ?? "");
  if (!sharedCollections(ws).includes(name)) throw new Error(`No collection "${name}".`);
  const { root, clips: ownFolder } = songRoot(ws, projectId);
  const chosen = Array.isArray(clips) ? clips.filter((x): x is string => typeof x === "string" && !!x.trim()) : [];
  if (!chosen.length && whole !== true) throw new Error("Choose one or more clips, or let the app pick from the whole collection.");
  const available = await collectionClips(ws, name);
  const own = (await folderClips(ws, ownFolder, songClipsCollection(projectId))).clips.map((c) => c.name);
  const edits = await migrate(ws, projectId, own);
  const order = [...edits.order];
  const picked = { ...(edits.picked ?? {}) };
  const added: string[] = [];
  for (const clip of chosen) {
    const asset = available.find((x) => same(x.name, clip));
    if (!asset) throw new Error(`"${clip}" is not in the collection ${name} (any more). Reload the page and try again.`);
    if (order.some((e) => same(e, asset.name)) || own.some((n) => same(n, asset.name))) {
      if (picked[name]?.some((n) => same(n, asset.name))) continue; // already in the line
      throw new Error(`Your story line already has a clip called "${asset.name}". Rename one of the two files first.`);
    }
    picked[name] = [...(picked[name] ?? []), asset.name];
    order.push(asset.name);
    added.push(asset.name);
  }
  if (whole === true && !order.includes(cardKey(name))) {
    order.push(cardKey(name));
    added.push(cardKey(name));
  }
  const next = writeClipEdits(root, { ...edits, order, ...(Object.keys(picked).length ? { picked } : {}) });
  syncSongCollections(ws, projectId, next);
  return added;
}

// Remove on a collection clip or card: out of this song's story line only (the collection keeps the clip).
export async function removeFromStory(ws: Workspace, projectId: string, key: unknown): Promise<string> {
  const k = String(key ?? "");
  const { root } = songRoot(ws, projectId);
  const edits = readClipEdits(root);
  const card = cardOf(k);
  const from = card ?? Object.entries(edits.picked ?? {}).find(([, names]) => names.some((n) => same(n, k)))?.[0];
  if (!from) throw new Error(`"${k}" is not a collection clip of this song's story line.`);
  const order = edits.order.filter((e) => !same(e, k));
  const picked = Object.fromEntries(
    Object.entries(edits.picked ?? {})
      .map(([c, names]) => [c, card === null && c === from ? names.filter((n) => !same(n, k)) : names] as const)
      .filter(([, names]) => names.length),
  );
  const clipEdits = card === null ? Object.fromEntries(Object.entries(edits.clips).filter(([n]) => !same(n, k))) : edits.clips;
  const { picked: _p, ...rest } = edits;
  const next = writeClipEdits(root, { ...rest, order, clips: clipEdits, ...(Object.keys(picked).length ? { picked } : {}) });
  syncSongCollections(ws, projectId, next);
  return from;
}

// Drag and drop in the story line: every key (own clips, picked clips, cards) in the new order.
export async function setStoryOrder(ws: Workspace, projectId: string, keys: unknown): Promise<string[]> {
  if (!Array.isArray(keys) || !keys.every((x) => typeof x === "string" && x.trim())) throw new Error("The story order must be a list of the story line's clips.");
  const { root, clips: ownFolder } = songRoot(ws, projectId);
  const own = (await folderClips(ws, ownFolder, songClipsCollection(projectId))).clips;
  const story = await songStory(ws, projectId, own);
  const known = story.items.map((i) => i.key);
  const unknown = keys.filter((k) => !known.some((n) => same(n, k)));
  if (unknown.length) throw new Error(`Not in this song's story line: ${unknown.join(", ")}. Reload the page and try again.`);
  const missing = known.filter((n) => !keys.some((k) => same(k, n)));
  const edits = readClipEdits(root);
  const next = [...new Set([...keys, ...missing])];
  // Hidden clips (singing takes, clips only for a line) keep the entries they have, at the places they have.
  const roles = clipRoles(root, songRoot(ws, projectId).recipe, own.map((c) => c.name));
  const hidden = edits.order.map((e, i) => ({ e, i })).filter(({ e }) => own.some((c) => same(c.name, e) && roles.get(c.name) !== "story"));
  for (const { e, i } of hidden) next.splice(Math.min(i, next.length), 0, e);
  writeClipEdits(root, { ...edits, order: [...new Set(next)] });
  return [...keys, ...missing];
}

// Use / Omit and the story note of a picked collection clip (the song's own clips: assets.ts).
export function isPickedClip(ws: Workspace, projectId: string, name: string): string | null {
  const edits = readClipEdits(songRoot(ws, projectId).root);
  return Object.entries(edits.picked ?? {}).find(([, names]) => names.some((n) => same(n, name)))?.[0] ?? null;
}
export function setPickedClipOmit(ws: Workspace, projectId: string, name: string, omit: boolean): boolean {
  if (!isPickedClip(ws, projectId, name)) throw new Error(`No clip ${name} in this song.`);
  return isOmitted(setClipOmit(songRoot(ws, projectId).root, name, omit), name);
}
export async function setPickedClipNote(ws: Workspace, projectId: string, name: string, text: string): Promise<string | null> {
  const from = isPickedClip(ws, projectId, name);
  if (!from) throw new Error(`There is no clip "${name}" in this song.`);
  const asset = (await collectionClips(ws, from)).find((x) => same(x.name, name));
  if (!asset) throw new Error(`"${name}" is no longer in the collection ${from}.`);
  return setClipNote(songRoot(ws, projectId).root, { hash: asset.hash, clip: asset.name, text })?.text ?? null;
}

// The singers as cards in the Storyboard's row (1l, 28 Nov 2026): S1, S2… with the lines they sing, the story card they
// follow (singer-places.ts: from the saved shot plans) and a picture: the first frame of the singing clip
// (workspace\thumbs\first\, made once per clip file and again when the file changes). Display only. Never throws.
// sung: the words of each line it sings (1m, Paul: "i want to see the lines she's singing").
export type SingerCard = { label: string; clip: string; line: number; through: number; source: string | null; after: string | null; picture: string | null; sung: { line: number; text: string }[] };

export async function songSingerCards(ws: Workspace, projectId: string, storyKeys: readonly string[]): Promise<SingerCard[]> {
  try {
    const paths = songPathsById(ws, projectId);
    if (paths.legacy || !paths.clips) return [];
    const labels = songLabels(ws, projectId);
    if (!labels.singers.length) return [];
    const plans: PlacePlan[] = [];
    const dir = path.join(paths.root, "storyboards");
    const files = existsSync(dir) ? readdirSync(dir).filter((f) => /^[^~]+\.json$/i.test(f) && !/\.previous\.json$/i.test(f)) : [];
    for (const f of files) {
      const sb = readStoryboard(path.join(dir, f));
      if (!sb?.shots.length) continue;
      const lines = sb.text.flatMap((t) => (t.kind !== "card" && typeof t.line === "number" ? [t.line] : []));
      plans.push({ generatedAt: sb.history?.generatedAt ?? "", shots: sb.shots, lastLine: lines.length ? Math.max(...lines) : null });
    }
    const anchors = (paths.recipe && existsSync(paths.recipe) ? readRecipe(paths.recipe).anchors ?? [] : []).filter((a) => a.sync === undefined).map((a) => ({ line: a.line, clip: a.clip }));
    // One card per singer (its first line), also when the same clip sings on two lines.
    const firsts = labels.singers.filter((s, i, all) => all.findIndex((x) => x.label === s.label) === i);
    const places = singerPlaces(firsts, storyKeys, plans, anchors);
    const lyric = songText(ws, projectId).lines;
    const out: SingerCard[] = [];
    for (const s of firsts) {
      const lines = labels.singers.filter((x) => x.label === s.label);
      out.push({ label: s.label, clip: s.clip, line: s.line, through: Math.max(...lines.map((x) => x.through)), source: s.source, after: places.get(s.label) ?? null, picture: await firstFrame(ws, path.join(paths.clips, s.clip)), sung: lyric.filter((l) => lines.some((x) => x.line <= l.number && l.number <= x.through)).map((l) => ({ line: l.number, text: l.text })) });
    }
    return out;
  } catch {
    return [];
  }
}

// workspace\thumbs\first\<sha1 of the clip's path>.jpg: the clip's very first frame, remade when the clip is newer.
async function firstFrame(ws: Workspace, file: string): Promise<string | null> {
  if (!existsSync(file)) return null;
  const name = `${createHash("sha1").update(path.resolve(file).toLowerCase()).digest("hex")}.jpg`;
  const out = path.join(ws.dir, "thumbs", "first", name);
  try {
    if (!existsSync(out) || statSync(out).mtimeMs < statSync(file).mtimeMs) {
      mkdirSync(path.dirname(out), { recursive: true });
      await makeThumbnail(file, out, 0);
    }
    return existsSync(out) ? `thumbs/first/${name}` : null;
  } catch {
    return null;
  }
}
