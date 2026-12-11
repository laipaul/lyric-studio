// The library import's "pure lyrics": section tags, title and byline removed, chorus lines marked as hooks.
import { describe, expect, it } from "vitest";
import { cleanLyrics, isCredit, isCue, titleMatch } from "../scripts/import-library";

describe("cleanLyrics", () => {
  it("removes tags in every style, the title, the byline and prompts, and marks chorus lines", () => {
    const raw = [
      "Here with Me",
      "By Life Lyrics 14 October 2025",
      "Paroles & musique : PAUL",
      "14/11/2024 12:52:23",
      "--------------------",
      "",
      "Verse 1",
      "The rain still whispers on the glass,",
      "[Pre-Chorus]",
      "I watch the hours slowly pass.",
      "(Chorus)",
      "You are here with me",
      "Final Chorus (soft, then open):",
      "Still here with me",
      "Bridge – intimate, breathy",
      "(No, I don't need your love.)",
      "Chorus / Outro",
      "Mood: " + "soft piano ".repeat(20),
      "Outro:",
      "Goodbye [whispered]",
    ].join("\r\n");
    expect(cleanLyrics(raw, "Here With Me")).toBe(
      [
        "The rain still whispers on the glass,",
        "",
        "I watch the hours slowly pass.",
        "",
        "* You are here with me",
        "",
        "* Still here with me",
        "",
        "(No, I don't need your love.)",
        "",
        "Goodbye",
        "",
      ].join("\n"),
    );
  });

  it("keeps sung lines that only start like a section word", () => {
    expect(cleanLyrics("Bridge over the river\nBreak my heart again\n", "X")).toBe("Bridge over the river\nBreak my heart again\n");
  });

  it("handles French tags (Couplet, Refrain)", () => {
    expect(cleanLyrics("Couplet 1\nJe suis là\nRefrain\nSans toi\n", "Je suis là")).toBe("Je suis là\n\n* Sans toi\n");
  });

  it("drops a title written a little differently", () => {
    expect(cleanLyrics("Dream of an A.I Robot\nEchoes in the stone\n", "Dream of the A.I Robot")).toBe("Echoes in the stone\n");
  });
});

it("follows Wedding Day: stanzas kept, only the first chorus line marked", () => {
  expect(cleanLyrics("Wedding Day\n\nVerse 1\nThe morning light\nMy wedding dress\n\nChorus\nYou're beautiful\nIn ways you never see\n", "Wedding Day")).toBe(
    "The morning light\nMy wedding dress\n\n* You're beautiful\nIn ways you never see\n",
  );
});

describe("titleMatch", () => {
  it("is low for a master named after another song", () => {
    expect(titleMatch("Drifting Away", "LANDR-All I Know is Mahal Kita — Life Lyrics-Mastered.wav")).toBeLessThan(0.5);
    expect(titleMatch("Music Of My Life", "Music Of My Life-Life Lyrics-Master44.1WAV.wav")).toBe(1);
  });
});

describe("credits and notes", () => {
  it("drops the composer's name, dates and credits (Paul, 9 Dec 2026)", () => {
    for (const l of ["Paul LAI KON GLING", "01/02/2025, 20:55:56", "Date : 10/11/2024", "Auteur, compositeur, parolier, créateur musical", "Nom d'artiste: Life Lyrics", "Nom civil: Paul LAI KONG LING né le 12/03/1964", "08/06/2025 By Life Lyrics Paul LAI KONG LING", "Bt Life Lyrics 25/04/2026", "Life lyrics 14/06/2025", "18 Jan 2026", "Remixed 30/05/2026", "All Music, Lyrics, and Sound Recording", "(inspired by the style of Olivia Rodrigo)", "(Life Lyrics Studio · Theme: Invisibility)"])
      expect(isCredit(l), l).toBe(true);
    expect(cleanLyrics("Paul LAI KON GLING\n\n22/03/2025, 23:11:41\n\nThe morning light\nChorus\nWithout you\n", "X")).toBe("The morning light\n\n* Without you\n");
  });
  it("keeps sung lines", () => {
    for (const l of ["Mine’s still 1989 — like the version of me who knew you", "But it’s written in the dark", "A blueprint written long ago.", "Inspired, I rise", "And sing the lyrics of my life", "404 love not found"]) expect(isCredit(l), l).toBe(false);
    for (const l of ["(No, I don't need your love.)", "(whispered love)", "(Oh) There’s something about you and me"]) expect(isCue(l), l).toBe(false);
    for (const l of ["(whispered)", "(final crescendo)", "(soft piano, distant room tone)"]) expect(isCue(l), l).toBe(true);
    expect(cleanLyrics("Hello you\n*(whispered)*\n* (final crescendo)\nGoodbye\n", "X")).toBe("Hello you\nGoodbye\n");
    expect(cleanLyrics("16/12/2024, 22:57:15\nWhen all we have is love,\nTo share\n", "When All We Have is Love")).toBe("When all we have is love,\nTo share\n");
  });
});