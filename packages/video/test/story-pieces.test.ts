import { describe, expect, it } from "vitest";

import { applyEdit, byNewest, coverSitePath, needsSend, pieceHash, pieceProblems, pieceSlug, pieceState, toSite, type LocalPiece } from "../src/story-pieces";

const monk: LocalPiece = {
  slug: "tea-with-the-monk", title: "Tea with the Monk", titleJa: "僧との茶会", kind: "reflection", family: "命の詩", posted: "2025-11-24", published: false,
  caption: { en: "When the city becomes too loud,\neven a single cup of tea can guide the heart back to the mountains.", ja: "静かなお茶のひとときが、\n心を山へと導いてくれる。" },
  reel: { url: "https://www.instagram.com/reel/DRbnbs5jZqD/", cover: "/media/stories/reflections/tea-with-the-monk.webp" },
  song: { title: "Sea of Clouds", status: "coming" },
};

describe("stories & reflections", () => {
  it("makes a slug from the title", () => {
    expect(pieceSlug("The Meaning of Ikigai")).toBe("the-meaning-of-ikigai");
    expect(pieceSlug("Letter to Myself")).toBe("letter-to-myself");
  });

  it("sends the website's fields only, main fields first", () => {
    const site = toSite({ ...monk, coverFile: "D:\\x\\cover.jpg", sentHash: "abc", titleJa: "  " });
    expect(Object.keys(site).slice(0, 4)).toEqual(["title", "slug", "kind", "family"]);
    expect(site).not.toHaveProperty("coverFile");
    expect(site).not.toHaveProperty("sentHash");
    expect(site).not.toHaveProperty("titleJa"); // empty text dropped
  });

  it("keeps Paul's line breaks and Japanese exactly", () => {
    const p = applyEdit(monk, { caption: { en: "\nA\n\nB  " } });
    expect(p.caption?.en).toBe("A\n\nB");
    expect(p.caption?.ja).toBe(monk.caption!.ja);
  });

  it("the hash ignores key order and local fields", () => {
    const shuffled = Object.fromEntries(Object.entries(monk).reverse()) as LocalPiece;
    expect(pieceHash(shuffled)).toBe(pieceHash(monk));
    expect(pieceHash({ ...monk, sentHash: "x" })).toBe(pieceHash(monk));
    expect(pieceHash({ ...monk, title: "Tea" })).not.toBe(pieceHash(monk));
  });

  it("tells what needs sending", () => {
    expect(pieceState(monk)).toBe("not-sent");
    const sent = { ...monk, sentHash: pieceHash(monk) };
    expect(needsSend(sent)).toBe(false);
    expect(pieceState(sent)).toBe("hidden");
    expect(pieceState({ ...sent, published: true, sentHash: pieceHash({ ...monk, published: true }) })).toBe("on-site");
    expect(pieceState({ ...sent, coverFile: "D:\\c.jpg" })).toBe("not-sent");
  });

  it("sorts the newest first", () => {
    const list = [{ title: "Longing", posted: "2025-11-09" }, { title: "Ikigai", posted: "2026-01-05" }, { title: "Monk", posted: "2025-11-24" }];
    expect(list.sort(byNewest).map((x) => x.title)).toEqual(["Ikigai", "Monk", "Longing"]);
  });

  it("says what is missing in plain words", () => {
    expect(pieceProblems(monk)).toEqual([]);
    expect(pieceProblems({ ...monk, reel: { url: "https://example.com/x" } }).join(" ")).toMatch(/Instagram Reel link/);
    expect(pieceProblems({ ...monk, published: true, reel: {} }).join(" ")).toMatch(/cover picture/);
    expect(pieceProblems({ ...monk, posted: "24/11/2025" }).join(" ")).toMatch(/year-month-day/);
  });

  it("edits the song and the Reel link", () => {
    const p = applyEdit(monk, { songStatus: "released", reelUrl: " https://www.instagram.com/reel/ABC/ " });
    expect(p.song).toEqual({ title: "Sea of Clouds", status: "released" });
    expect(p.reel).toEqual({ url: "https://www.instagram.com/reel/ABC/", cover: monk.reel!.cover });
    expect(applyEdit(monk, { songTitle: "" }).song).toBeUndefined();
  });

  it("gives every new cover a new name on the website", () => {
    expect(coverSitePath("the-meaning-of-ikigai", "C:\\x\\Cover.JPEG", "0123456789ab")).toBe("/media/stories/reflections/the-meaning-of-ikigai-01234567.jpg");
  });
});
