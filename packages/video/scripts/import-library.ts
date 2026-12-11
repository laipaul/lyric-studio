// One-off import of Paul's Life Lyrics library (D:\LifeLyrics\Master) into Lyric Studio.
// Only songs with a clearly named master (a WAV/MP3 whose name says "Master" or "Final") are taken.
// The lyrics are made "pure": section tags (Verse 1, [Chorus], (Bridge), Outro: ...), the title and
// "By Life Lyrics ..." lines are removed, chorus lines get the hook marker "* ", and the result is saved
// in the song folder as "<title>-Pure-Lyrics.txt". Lyrics only in a Word file (.docx) are read too.
// Every file is COPIED (createSong copies the song, lyrics and cover); nothing in the library is moved,
// renamed or deleted. Songs already in Lyric Studio (same title or same music) are skipped.
//
//   pnpm exec tsx packages/video/scripts/import-library.ts            dry run: the list, nothing copied
//   pnpm exec tsx packages/video/scripts/import-library.ts --apply    copy and add the songs
//   --root "D:\LifeLyrics\Master"  --only "Back Then"  --report <file.csv>
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { openWorkspace, project as projectTable, resolveWorkspaceDir } from "@lyric/db";
import { createSong, storeLyricsTxt } from "../src/node";

const args = process.argv.slice(2);
const opt = (n: string, d: string) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const apply = args.includes("--apply");
const root = opt("--root", "D:\\LifeLyrics\\Master");
const only = opt("--only", "");
const preview = opt("--preview", "");
// --refresh-lyrics: songs added by this import get their pure lyrics made again (the import's own
// "<title>-Pure-Lyrics.txt" is replaced by "<title>-Pure Lyrics.txt"; the old one is kept in .studio\replaced\).
const refreshLyrics = args.includes("--refresh-lyrics");
const report = opt("--report", path.join(process.cwd(), `import-library-${apply ? "applied" : "dry-run"}.csv`));
const ARTIST = "Life Lyrics";

const norm = (t: string) =>
  t.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\(.*?\)|\[.*?\]/g, " ").replace(/[^a-z0-9]+/g, "");

type F = { rel: string; abs: string; name: string; ext: string; size: number; mtime: number };
function walk(dir: string, base = dir, out: F[] = []): F[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) walk(abs, base, out);
    else if (e.isFile()) {
      const st = statSync(abs);
      out.push({ rel: path.relative(base, abs), abs, name: e.name.toLowerCase(), ext: path.extname(e.name).toLowerCase(), size: st.size, mtime: st.mtimeMs });
    }
  }
  return out;
}

const STEM = /vocal|vox|acapella|a cappella|stem|instrumental|backing|bgv|karaoke/;
// Words of the title found in a file name (0..1): a master named after another song scores low.
export function titleMatch(title: string, fileName: string): number {
  const words = title.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !["life", "lyrics", "my", "of", "the", "to", "in", "a"].includes(w));
  const name = norm(fileName);
  return words.length ? words.filter((w) => name.includes(w)).length / words.length : 0;
}
export function pickMaster(files: F[], title: string): F | undefined {
  const c = files.filter((f) => [".wav", ".mp3"].includes(f.ext) && /master|final/.test(f.name) && !STEM.test(f.name));
  const score = (f: F) => (titleMatch(title, f.name) >= 0.5 ? 8 : 0) + (/master/.test(f.name) ? 4 : 0) + (/final/.test(f.name) ? 2 : 0) + (f.ext === ".wav" ? 1 : 0);
  return c.sort((a, b) => score(b) - score(a) || b.mtime - a.mtime)[0];
}
// The text of a lyrics file: .txt in UTF-8 / UTF-16 / Windows-1252, or the paragraphs of a .docx.
export function readText(file: string): string {
  if (file.toLowerCase().endsWith(".docx")) {
    const xml = execFileSync("tar", ["-xOf", file, "word/document.xml"], { maxBuffer: 64 * 1024 * 1024 }).toString("utf8");
    return xml
      .replace(/<w:tab\/>/g, " ")
      .replace(/<w:br[^>]*\/>/g, "\n")
      .replace(/<\/w:p>/g, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
  }
  const b = readFileSync(file);
  if (b[0] === 0xff && b[1] === 0xfe) return b.subarray(2).toString("utf16le");
  const utf8 = b.toString("utf8").replace(/^\ufeff/, "");
  return utf8.includes("\ufffd") ? new TextDecoder("windows-1252").decode(b) : utf8;
}

const SECTION = "(?:verse|chorus|pre[- ]?chorus|post[- ]?chorus|bridge|outro|intro|hook|refrain|couplet|final chorus|repeat chorus|instrumental|interlude|break|breakdown|build|drop|tag|coda|spoken|rap|ad[- ]?libs?|pont|fin)";
const TAG_LINE = new RegExp(`^(?:final\\s+|last\\s+)?${SECTION}(?:\\s*\\d+)?(?:\\s*[/&+]\\s*(?:final\\s+)?${SECTION}(?:\\s*\\d+)?)*\\s*(?:[(\\[–—-].*)?:?$`, "i");
const CHORUS = /^(?:final\s+|last\s+|repeat\s+)?(?:chorus|refrain|hook)/i;

// A credit or a note about the song, never a sung line: date stamps, the artist or composer's name,
// "Auteur, compositeur...", copyright, "inspired by / in the style of". Dropped wherever it stands.
// A date, "Life Lyrics" or the name only counts when nothing else is left on the line, so a sung line
// such as "Mine's still 1989" stays.
const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?";
export function isCredit(line: string): boolean {
  const t = line.replace(/^[\s(*🎵🎶]+|[\s)]+$/gu, "");
  if (/\blai\s*kong?\s*g?ling\b/i.test(t)) return true;
  if (/^(auteur|compositeur|parolier|nom d['’]artiste|nom civil|paroles?\s*(&|et)\s*musique|all music, lyrics|music\s*(&|and)\s*lyrics|lyrics\s*(&|and)\s*music|(lyrics|music|written|words|composed|produced)\s+by|copyright|©|all rights reserved|in the style of|inspired by)(?![a-z])/i.test(t)) return true;
  if (/^life lyrics studio\b/i.test(t)) return true;
  const rest = t
    .replace(/\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}/g, "")
    .replace(/\b\d{1,2}:\d{2}(:\d{2})?\b/g, "")
    .replace(new RegExp(`\\b\\d{1,2}\\s+${MONTH}\\s+\\d{4}\\b`, "gi"), "")
    .replace(/\blife lyrics\b/gi, "");
  return rest !== t && !/[a-z0-9]/i.test(rest.replace(/\b(date|remixed|by|bt|on|le|du)\b/gi, ""));
}
// A whole line in brackets that says how to sing or play: "(whispered)", "(final crescendo)".
export function isCue(line: string): boolean {
  return /^\(.*\)$/.test(line) && /\b(instrumental|piano|guitar|strings|cello|choir|crescendo|ad-?libs?|fade-?out|cinematic|humming|melodic|close mic|room tone|almost spoken|building emotion|soft and haunting|smooth and sultry|slightly lifted|full of emotion|inspired by)\b|^\(\s*(soft|softly|whispered|spoken|repeat)\s*\)$/i.test(line);
}

// Pure lyrics for the video maker, in the shape of Wedding Day's "Wedding Day-Pure Lyrics.txt" (Paul's
// model, 9 Dec 2026): one sung line per line, a blank line between stanzas, no section tags, no title
// or byline. The first line of each chorus (Chorus, Refrain, Hook) starts with "* " (the hook marker);
// the app treats every line with the same words as a hook too.
export function cleanLyrics(raw: string, title: string): string {
  const out: string[] = [];
  let inChorus = false;
  let markNext = false;
  let started = false;
  const breakStanza = () => {
    if (out.length && out[out.length - 1] !== "") out.push("");
  };
  for (let line of raw.replace(/\r/g, "").split("\n")) {
    line = line.replace(/\u00a0/g, " ").trim();
    if (!line) {
      breakStanza();
      continue;
    }
    const bare = line.replace(/^[[(]\s*/, "").replace(/\s*[\])]\s*$/, "").replace(/:$/, "").trim();
    const bracketed = /^\[.*\]$/.test(line) || (/^\(.*\)$/.test(line) && TAG_LINE.test(bare));
    if (bracketed || TAG_LINE.test(bare)) {
      inChorus = CHORUS.test(bare);
      markNext = inChorus;
      started = true;
      breakStanza();
      continue;
    }
    if (isCredit(line) || isCue(line)) continue;
    if (/^\(?by life lyrics\b/i.test(line) || /^(title|style|genre|tempo|bpm|key|lyrics)\s*:/i.test(line) || /^lyrics$/i.test(line)) continue;
    if (!started && line.length < 70 && !/[,;—]$/.test(line) && (norm(line) === norm(title) || titleMatch(title, line) >= 0.6)) continue; // the title at the top
    if (line.length > 150) continue; // a style prompt or a note, never a sung line
    if (/^[-_=*~.•\s]{3,}$/.test(line)) continue; // a separator line
    line = line.replace(/\[[^\]]*\]/g, "").replace(/^\*\s*/, "").replace(/\s{2,}/g, " ").trim(); // inline [tags]
    if (!line || isCredit(line) || isCue(line.replace(/\*+$/, ""))) continue; // again: "*(whispered)*" was starred
    started = true;
    out.push(markNext ? `* ${line}` : line);
    markNext = false;
  }
  while (out.length && out[out.length - 1] === "") out.pop();
  return out.join("\n") + "\n";
}
export function pickLyrics(files: F[], title: string): F | undefined {
  const usable = (f: F) =>
    !/cover|prompt|style|info|traduction|translation|script|notes?\b|summary|episode|diary|comment|stor(y|ies)|series|\bpost\b/.test(f.name) && !/[\\/]media[\\/]/i.test(f.rel);
  const all = files.filter((f) => f.ext === ".txt" && usable(f) && readText(f.abs).trim().length > 0);
  // A lyrics file says so in its name, or is named after the song, or is the only text file.
  const txt = all.length === 1 ? all : all.filter((f) => /lyric|paroles|pure/.test(f.name) || titleMatch(title, f.name) >= 0.5);
  const score = (f: F) => (/pure/.test(f.name) ? 1 : 0) + (/lyric|paroles/.test(f.name) ? 2 : 0);
  const pick = txt.sort((a, b) => score(b) - score(a) || b.mtime - a.mtime)[0];
  if (pick) return pick;
  return files.filter((f) => f.ext === ".docx" && usable(f)).sort((a, b) => score(b) - score(a) || b.mtime - a.mtime)[0];
}
export function pickCover(files: F[]): F | undefined {
  const c = files.filter((f) => [".jpg", ".jpeg", ".png", ".webp"].includes(f.ext) && /cover|artwork/.test(f.name) && !/blank|thumb|16-9|169|\byt\b|youtube/.test(f.name));
  const score = (f: F) => (/official|new logo/.test(f.name) ? 4 : 0) + (/cd cover|album cover/.test(f.name) ? 2 : 0) + (/reel/.test(f.name) ? -3 : 0);
  return c.sort((a, b) => score(b) - score(a) || b.mtime - a.mtime)[0];
}
export function pickVocalStem(files: F[]): F | undefined {
  return files
    .filter((f) => f.ext === ".wav" && /vocal|vox|acapella|a cappella/.test(f.name) && !/instrumental|backing|bgv|karaoke/.test(f.name))
    .sort((a, b) => (/lead/.test(b.name) ? 1 : 0) - (/lead/.test(a.name) ? 1 : 0) || b.mtime - a.mtime)[0];
}

async function main() {
  const ws = openWorkspace(resolveWorkspaceDir());
  const songsDir = path.join(ws.dir, "songs");
  const have = new Set<string>();
  for (const a of readdirSync(songsDir, { withFileTypes: true }))
    if (a.isDirectory()) for (const t of readdirSync(path.join(songsDir, a.name), { withFileTypes: true })) if (t.isDirectory()) have.add(norm(t.name));

  const rows: string[][] = [["folder", "status", "master", "lyrics", "cover", "vocal stem found (not copied)", "lyric lines", "first line", "note"]];
  const counts: Record<string, number> = {};
  const folders = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort((a, b) => a.localeCompare(b));
  for (const folder of folders) {
    if (only && folder !== only) continue;
    const files = walk(path.join(root, folder));
    const master = pickMaster(files, folder);
    if (!master) continue; // not one of the songs with a clear master
    const lyrics = pickLyrics(files, folder);
    const cover = pickCover(files);
    const stem = pickVocalStem(files);
    const pure = lyrics ? cleanLyrics(readText(lyrics.abs), folder) : "";
    const pureName = `${folder.replace(/[<>:"/\\|?*]/g, "_")}-Pure Lyrics.txt`;
    if (preview && pure) {
      mkdirSync(preview, { recursive: true });
      writeFileSync(path.join(preview, pureName), pure, "utf8");
    }
    let status = "to add";
    let note = pure.split("\n").length > 90 ? "long: check the lyrics" : "";
    if (refreshLyrics) {
      const p = ws.db.select().from(projectTable).all().find((r) => r.folder && path.basename(r.folder) === path.basename(folder.replace(/[<>:"/\\|?*]/g, "_")) && r.artist === ARTIST);
      const linked = p?.folder ? (() => { try { return JSON.parse(readFileSync(path.join(ws.dir, p.folder!, ".studio", "files.json"), "utf8")).lyrics as string; } catch { return ""; } })() : "";
      if (!p || !/-Pure-Lyrics\.txt$/.test(linked ?? "")) continue; // not a song this import added
      if (apply && pure.trim()) {
        const pureFile = path.join(os.tmpdir(), "lyric-import", norm(folder), pureName);
        mkdirSync(path.dirname(pureFile), { recursive: true });
        writeFileSync(pureFile, pure, "utf8");
        storeLyricsTxt(ws, p.id, pureFile, pureName);
      }
      status = apply ? "lyrics remade" : "lyrics to remake";
    } else if (/^album\b/i.test(folder)) status = "skip: album folder, not a song";
    else if (have.has(norm(folder))) status = "skip: already in Lyric Studio";
    else if (titleMatch(folder, master.name) < 0.5) status = "skip: master is named after another song";
    else if (!lyrics || !pure.trim()) status = "skip: no lyrics file";
    else if (apply) {
      try {
        const pureFile = path.join(os.tmpdir(), "lyric-import", norm(folder), pureName);
        mkdirSync(path.dirname(pureFile), { recursive: true });
        writeFileSync(pureFile, pure, "utf8");
        const { id } = await createSong(ws, { song: master.abs, lyrics: pureFile, lyricsName: pureName, cover: cover?.abs, title: folder, artist: ARTIST });
        // Vocal stems are NOT copied: in the library they are often from another take or another song
        // (9 Dec 2026 run), and a wrong stem would mislead the lyric timing. The report only names them.
        void id;
        status = "added";
        have.add(norm(folder));
      } catch (e) {
        status = "error";
        note = String((e as Error).message ?? e).split("\n")[0];
      }
    }
    counts[status.split(":")[0]] = (counts[status.split(":")[0]] ?? 0) + 1;
    rows.push([folder, status, master.rel, lyrics?.rel ?? "", cover?.rel ?? "", stem?.rel ?? "", String(pure.trim() ? pure.trim().split("\n").length : 0), pure.split("\n")[0] ?? "", note]);
    console.log(`${status.padEnd(30)} ${folder}${note ? `  (${note})` : ""}`);
  }
  const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\r\n");
  writeFileSync(report, "\ufeff" + csv, "utf8");
  console.log(`\n${apply ? "Applied" : "Dry run (nothing copied)"}: ${Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(", ")}`);
  console.log(`Report: ${report}`);
}

if (/import-library\.ts$/.test(process.argv[1] ?? "")) main().catch((e) => {
  console.error(e);
  process.exit(1);
});
