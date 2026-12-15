// Compilations (15 Dec 2026): the website file for a best-of keeps what the site already has, links each song to its
// own page, and only takes real Spotify / Apple Music links and real dates.
import { describe, expect, it } from "vitest";

import { cleanDate, cleanLink, collectionJson, collectionText, compilationSlug } from "../src/compilation";

const input = {
  title: "Best Love Songs 2025",
  slug: "best-love-songs-2025",
  cover: "/media/covers/best-love-songs-2025.jpg",
  spotify: "https://open.spotify.com/album/abc",
  apple: "https://music.apple.com/album/best-love-songs-2025/1860207611",
  released: "2025-12-19",
  tracks: [
    { title: "If Love Is All", song: "if-love-is-all" },
    { title: "Naturally", song: "" },
  ],
};

describe("compilations", () => {
  it("makes a new collection file in the website's format", () => {
    const j = collectionJson(null, input);
    expect(j).toMatchObject({ title: "Best Love Songs 2025", slug: "best-love-songs-2025", published: true, cover: input.cover, spotifyPlaylist: input.spotify, apple: input.apple, releaseDate: "2025-12-19" });
    expect(j.tracks).toEqual([{ title: "If Love Is All", song: "if-love-is-all" }, { title: "Naturally", song: "" }]);
    expect(collectionText(j).endsWith("}\n")).toBe(true);
  });

  it("keeps what the website already has (intro, moving cover, hidden switch) and takes the new order", () => {
    const site = { title: "Old", slug: "best-love-songs-2025", published: false, intro: "Written in the admin", layers: { back: "/b.webp", front: "/f.webp" }, tracks: [{ title: "Naturally", song: "" }] };
    const j = collectionJson(site, { ...input, cover: null, spotify: "", apple: "" });
    expect(j).toMatchObject({ title: "Best Love Songs 2025", published: false, intro: "Written in the admin", layers: site.layers });
    expect(j).not.toHaveProperty("cover");
    expect((j.tracks as unknown[]).length).toBe(2);
  });

  it("keeps the website address once sent, even after a rename", () => {
    expect(compilationSlug("Best Love Songs 2025")).toBe("best-love-songs-2025");
    expect(compilationSlug("Best Love Songs (2025 edition)", "best-love-songs-2025")).toBe("best-love-songs-2025");
  });

  it("only takes album links of that service and real dates", () => {
    expect(cleanLink("spotify", " https://open.spotify.com/album/abc?si=xyz ")).toBe("https://open.spotify.com/album/abc");
    expect(cleanLink("apple", "")).toBe("");
    expect(() => cleanLink("spotify", "https://music.apple.com/x")).toThrow(/open\.spotify\.com/);
    expect(() => cleanLink("apple", "javascript:alert(1)")).toThrow(/music\.apple\.com/);
    expect(cleanDate("2025-12-19")).toBe("2025-12-19");
    expect(() => cleanDate("19/12/2025")).toThrow(/2025-12-19/);
  });
});
