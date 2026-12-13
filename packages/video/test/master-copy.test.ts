import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { masterSongFolder, postText, saveToMaster } from "../src/node/master-copy";

function library() {
  const root = mkdtempSync(path.join(os.tmpdir(), "master-"));
  for (const d of ["Wedding Day", "If love is all", "Album Best of", "Copie_Life LyricsHD"]) mkdirSync(path.join(root, d));
  const src = mkdtempSync(path.join(os.tmpdir(), "exports-"));
  writeFileSync(path.join(src, "v1.mp4"), "video-1");
  writeFileSync(path.join(src, "thumbnail.jpg"), "thumb");
  return { root, src };
}

describe("master copy", () => {
  it("finds the song's master folder by its title words", () => {
    const { root } = library();
    expect(masterSongFolder(root, "If Love Is All")).toBe("If love is all");
    expect(masterSongFolder(root, "Unknown Song")).toBeNull();
  });

  it("copies files and the posting text into <song>\\Videomaker, and skips what is already there", () => {
    const { root, src } = library();
    const files = [{ abs: path.join(src, "v1.mp4"), name: "Wedding Day - YouTube.mp4" }, { abs: path.join(src, "thumbnail.jpg"), name: "Wedding Day - YouTube - thumbnail.jpg" }];
    const texts = [{ name: "Wedding Day - YouTube - text.txt", content: postText({ Title: "Wedding Day (Lyrics)", Tags: "love" }) }];
    const a = saveToMaster(root, "Wedding Day", files, texts);
    expect(a.folder).toBe(path.join(root, "Wedding Day", "Videomaker"));
    expect(a.made).toBe(false);
    expect(a.copied).toHaveLength(3);
    expect(readFileSync(path.join(a.folder, "Wedding Day - YouTube - text.txt"), "utf8")).toBe("== Title ==\r\nWedding Day (Lyrics)\r\n\r\n== Tags ==\r\nlove\r\n");
    const b = saveToMaster(root, "Wedding Day", files, texts);
    expect(b.copied).toEqual([]);
    expect(b.same).toHaveLength(3);
  });

  it("puts a different file of the same name aside, never overwrites it", () => {
    const { root, src } = library();
    const one = [{ abs: path.join(src, "v1.mp4"), name: "Wedding Day - YouTube.mp4" }];
    const first = saveToMaster(root, "Wedding Day", one, []);
    writeFileSync(path.join(src, "v1.mp4"), "video-1, made again");
    saveToMaster(root, "Wedding Day", one, []);
    expect(readdirSync(path.join(first.folder, "_replaced"))).toHaveLength(1);
    expect(readFileSync(path.join(first.folder, "Wedding Day - YouTube.mp4"), "utf8")).toBe("video-1, made again");
  });

  it("makes a song folder when the library has none", () => {
    const { root, src } = library();
    const r = saveToMaster(root, "New: Song?", [{ abs: path.join(src, "v1.mp4"), name: "New Song - Reels.mp4" }], []);
    expect(r.made).toBe(true);
    expect(existsSync(path.join(root, "New_ Song_", "Videomaker", "New Song - Reels.mp4"))).toBe(true);
  });
});
