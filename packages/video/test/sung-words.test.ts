// pnpm lyrics:check-sung: the lyric line as written vs the words heard on the vocal stem (pure rules).
import { describe, expect, it } from "vitest";

import { checkSungLine, missingWords, normalWords, sameWord } from "../src/sung-words";

describe("sung words", () => {
  it("normalises case, punctuation, apostrophes, hook marks, contractions and ad-libs", () => {
    expect(normalWords("* I’m Gonna stay, ooh — singin' 'cause")).toEqual(["i", "am", "going", "to", "stay", "singing", "because"]);
    expect(normalWords("Don't walk away")).toEqual(normalWords("dont WALK away!"));
  });
  it("allows a spelling slip on longer words only", () => {
    expect(sameWord("colour", "color")).toBe(true);
    expect(sameWord("heartbeats", "heartbeat")).toBe(true);
    expect(sameWord("hold", "fold")).toBe(false);
    expect(sameWord("me", "my")).toBe(false);
    expect(sameWord("times", "time")).toBe(true);
    expect(sameWord("light", "night")).toBe(false);
  });
  it("finds the lyric words not heard, in order", () => {
    expect(missingWords(["you", "are", "my", "light"], ["and", "you", "are", "my", "night", "tonight"])).toEqual([3]);
  });
  it("flags a different word that matters, never a dropped short word or extra words", () => {
    expect(checkSungLine("When only memories survive", "When all the memories survive").reason).toBe("not heard: only");
    expect(checkSungLine("Not always two hearts beating strong", "Not always too hard, speeding strong songs")).toMatchObject({ flag: true, likely: true });
    // the recognition's slips: a sound-alike word, a homophone
    expect(checkSungLine("When my hands were shaking loose", "when my hands were shaking lose").flag).toBe(false);
    expect(checkSungLine("A heart for two", "a heart for too").flag).toBe(false);
    expect(checkSungLine("But every one still points to you", "But everyone still points to you").flag).toBe(false);
    expect(checkSungLine("Forever love, you're here with me", "For ever love you're here with me").flag).toBe(false);
    expect(checkSungLine("And I walk the lonely road", "I walk the lonely road").flag).toBe(false);
    expect(checkSungLine("I walk the lonely road", "oh yeah I walk the lonely road tonight and you").flag).toBe(false);
    expect(checkSungLine("Long silent nights in the city", "").reason).toMatch(/^nothing recognised/);
  });
});
