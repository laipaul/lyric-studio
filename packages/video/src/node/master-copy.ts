// Posting copies in the master library (13 Dec 2026, Paul: "when i post first save all the required stuff like the mp4,
// thumbnail onto my D drive lifelyrics master song folder under Videomaker so that it's easy to find later").
// Opening a video in Post copies its files (video, captions, thumbnail, cover) and its posting text (title, description
// and tags, or caption and hashtags) into D:\LifeLyrics\Master\<song folder>\Videomaker\, with the Post panel's clear
// names ("Wedding Day - YouTube.mp4"). The song folder is the master folder with the song's title (the same matching as
// Sound Check); when there is none, one named after the song is made. A file already there with the same size is left
// as it is; a different file of the same name moves to Videomaker\_replaced\ first (nothing is ever lost).
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

import { matchTitles } from "../soundcheck";

export const VIDEOMAKER = "Videomaker";
// The master library (the same as Sound Check's MASTERS_ROOT).
export const masterRoot = () => process.env.SOUNDCHECK_ROOT?.trim() || "D:\\LifeLyrics\\Master";

const safe = (name: string) => name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").replace(/[. ]+$/, "").trim();

// The master folder of a song (its name, inside root), or null when none has its title.
export function masterSongFolder(root: string, title: string): string | null {
  if (!existsSync(root)) return null;
  const folders = readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !/^album\b/i.test(d.name) && !/^copie_/i.test(d.name))
    .map((d) => ({ key: d.name, folder: d.name }));
  return matchTitles([title], folders)[0] ?? null;
}

export type MasterCopy = { folder: string; songFolder: string; made: boolean; copied: string[]; same: string[] };

function stamp(now: Date) {
  return now.toISOString().slice(0, 19).replace(/[:T]/g, "-");
}

function putAside(target: string, now: Date) {
  const dir = path.join(path.dirname(target), "_replaced");
  mkdirSync(dir, { recursive: true });
  const ext = path.extname(target);
  renameSync(target, path.join(dir, `${path.basename(target, ext)} (${stamp(now)})${ext}`));
}

export function saveToMaster(
  root: string,
  title: string,
  files: { abs: string; name: string }[],
  texts: { name: string; content: string }[],
  now = new Date(),
): MasterCopy {
  if (!existsSync(root)) throw new Error(`The master library ${root} is not there (is the D: drive connected?).`);
  const found = masterSongFolder(root, title);
  const songFolder = path.join(root, found ?? safe(title));
  const folder = path.join(songFolder, VIDEOMAKER);
  mkdirSync(folder, { recursive: true });
  const copied: string[] = [];
  const same: string[] = [];
  for (const f of files) {
    if (!existsSync(f.abs)) continue;
    const name = safe(f.name);
    const target = path.join(folder, name);
    if (existsSync(target)) {
      if (statSync(target).size === statSync(f.abs).size) {
        same.push(name);
        continue;
      }
      putAside(target, now);
    }
    copyFileSync(f.abs, target);
    copied.push(name);
  }
  for (const t of texts) {
    const name = safe(t.name);
    const target = path.join(folder, name);
    const content = t.content.replace(/\r?\n/g, "\r\n");
    if (existsSync(target)) {
      if (readFileSync(target, "utf8") === content) {
        same.push(name);
        continue;
      }
      putAside(target, now);
    }
    writeFileSync(target, content);
    copied.push(name);
  }
  return { folder, songFolder, made: !found, copied, same };
}

// The posting text as one file: each section under its name (Title / Description / Tags, or Caption / Hashtags).
export function postText(sections: Record<string, string>): string {
  return `${Object.entries(sections)
    .map(([name, text]) => `== ${name} ==\n${text.trim()}`)
    .join("\n\n")}\n`;
}
