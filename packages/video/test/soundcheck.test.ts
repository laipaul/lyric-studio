import { describe, expect, it } from "vitest";

import {
  artisticQuality, audienceIndicators, matchTitles, moments, parseAudienceCsv, parseRange, parseReviews, productionQuality, recommendation, titleKey,
} from "../src/soundcheck";
import { splitNotes, sungBetween } from "../src/node/soundcheck";

// Gemini's Wedding Day payload (12 Dec 2026), trimmed.
const GEMINI = `{"track_title": "Wedding Day", "reviewer": "Gemini (Perceptual Ear)", "blind_review": true,
 "scores": {"melody_memorability": 9.0, "emotional_authenticity": 9.5, "vocal_interpretation": 8.5, "lyrics_storytelling": 9.0,
  "artistic_identity": 9.5, "arrangement_instrumentation": 4.5, "perceived_mix_quality": 4.5, "ai_artefacts_perceptual": 4.5,
  "listener_appeal": 9.0, "perceptual_subtotal": 68.0},
 "timestamped_observations": [{"timestamp": "2:42-2:57", "section": "Bridge", "observation": "Extreme dynamic drop"}],
 "action_items": ["Retain current master"]}`;

describe("reviews", () => {
  it("reads Gemini's snake_case JSON into the nine parts, and the import can overrule 'blind'", () => {
    const [r] = parseReviews(GEMINI, { blind: false, basis: "listened" });
    expect(r.song).toBe("Wedding Day");
    expect(r.blind).toBe(false);
    expect(r.scores).toEqual({ melody: 9, emotion: 9.5, vocal: 8.5, lyrics: 9, identity: 9.5, arrangement: 4.5, mix: 4.5, aiArtefacts: 4.5, listenerAppeal: 9 });
    expect(r.observations[0]).toEqual({ at: "2:42-2:57", section: "Bridge", note: "Extreme dynamic drop" });
    expect(r.actions).toEqual(["Retain current master"]);
  });
  it("clamps a score above its maximum and says so", () => {
    const [r] = parseReviews(`{"song": "X", "scores": {"arrangement": 8.5}}`);
    expect(r.scores.arrangement).toBe(5);
    expect(r.warnings?.[0]).toMatch(/outside 0-5/);
  });
  it("finds the JSON in a paste with words around it", () => {
    const [r] = parseReviews(`Here it is:\n{"song": "Y", "scores": {"melody": 7}}\nThanks`);
    expect(r.scores.melody).toBe(7);
  });
  it("splits Jen's notes from the JSON block at the end", () => {
    const s = splitNotes('Lovely song.\n\n```json\n{"song": "Z", "scores": {"melody": 8}}\n```');
    expect(s.notes).toBe("Lovely song.");
    expect(JSON.parse(s.json!).scores.melody).toBe(8);
    expect(splitNotes("Only words.").json).toBeNull();
  });
});

describe("times and lyrics", () => {
  it("parses timestamps and ranges", () => {
    expect(parseRange("2:42-2:57")).toEqual([162, 177]);
    expect(parseRange("0:00–0:38")).toEqual([0, 38]);
    expect(parseRange("3:45")).toEqual([225, 228]);
    expect(parseRange("soon")).toBeNull();
  });
  it("says what is sung in a range, or that nobody sings", () => {
    const lines = [{ text: "I see a woman worthy of love", start: 162.3, end: 167 }, { text: "And you always will be", start: 220.3, end: 225.5 }];
    expect(sungBetween(lines, 162, 177)).toContain("worthy of love");
    expect(sungBetween(lines, 226, 240)).toMatch(/^no singing: after the last line/);
    expect(sungBetween(lines, 0, 10)).toMatch(/^no singing yet/);
  });
});

describe("moments", () => {
  it("finds the sustained peak and the strongest withdrawal", () => {
    const curve = [...Array(30).fill(-18), ...Array(25).fill(-11), ...Array(10).fill(-27), ...Array(30).fill(-18)];
    const m = moments(curve, -14);
    const peak = m.find((x) => x.kind === "peak")!;
    expect(peak.start).toBeGreaterThanOrEqual(28);
    expect(peak.end).toBeLessThanOrEqual(58);
    const w = m.find((x) => x.kind === "withdrawal")!;
    expect(w.from! - w.to!).toBeGreaterThanOrEqual(14);
    expect(w.start).toBeGreaterThanOrEqual(45);
  });
});

describe("indicators", () => {
  it("artistic quality from the reviewer's 60 points and Paul's 10", () => {
    const a = artisticQuality({ melody: 9, emotion: 9.5, vocal: 8.5, lyrics: 9, identity: 9.5, listenerAppeal: 9 }, 9, "Gemini");
    expect(a.percent).toBe(91);
    expect(a.level).toBe("High");
    expect(artisticQuality({}, null, "").level).toBe("Unknown");
  });
  it("production quality from Claude's 15 points plus the ear's 15", () => {
    expect(productionQuality({}, { technicalMastering: 9, aiArtefacts: 4 }).percent).toBe(87);
    expect(productionQuality({ arrangement: 4.5, mix: 4.5, aiArtefacts: 4.5 }, { technicalMastering: 9, aiArtefacts: 4 }).percent).toBe(88);
  });
  it("audience response and exposure against the rest of the catalogue", () => {
    const all = [
      { title: "a", listeners: 10000, streams: 30000, saves: 2000 },
      { title: "b", listeners: 500, streams: 600, saves: 10 },
      { title: "c", listeners: 300, streams: 1500, saves: 90 },
      { title: "d", listeners: 50, streams: 60, saves: 1 },
    ];
    const c = audienceIndicators(all, all[2]);
    expect(c.exposure.level).toBe("Low"); // 3rd of 4 by listeners
    expect(c.response.level).toBe("High");
    expect(audienceIndicators(all, all[3]).response.level).toBe("Unknown");
    expect(audienceIndicators(all, null).exposure.level).toBe("Unknown");
  });
  it("links Spotify titles to master folders", () => {
    const folders = [{ key: "a", folder: "TaVieEstPoeme" }, { key: "b", folder: "Salamat Sayo" }, { key: "c", folder: "She doesnt speak to me anymore" },
      { key: "d", folder: "Without You" }, { key: "e", folder: "Highs and Lows" }, { key: "f", folder: "I'm not" }, { key: "g", folder: "I'm not the One" }];
    expect(matchTitles(["Ta vie est poème", "Salamat Sa'Yo", "She Doesn't Speak To Me", "Without You", "Without You Remix", "Highs & Lows", "I'm Not", "Unknown song"], folders))
      .toEqual(["a", "b", "c", "d", null, "e", "f", null]);
  });
  it("an export with streams only: zero columns become missing, exposure from streams", () => {
    const rows = parseAudienceCsv('\uFEFFsong,listeners,streams,saves,release_date\n"A",0,300000,0,2025-05-05\n"B",0,900,0,2024-01-01\n"C",0,70,0,2024-01-01\n');
    expect(rows[0]).toMatchObject({ title: "A", listeners: null, streams: 300000, saves: null, released: "2025-05-05" });
    const a = audienceIndicators(rows, rows[0]);
    expect(a.exposure.level).toBe("High");
    expect(a.response.level).toBe("Unknown");
    expect(audienceIndicators(rows, rows[2]).exposure.level).toBe("Low");
  });
  it("Jen's table of actions", () => {
    expect(recommendation("High", "High", "High", "High")).toBe("Reference song");
    expect(recommendation("High", "Medium", "High", "Low")).toBe("Promote aggressively");
    expect(recommendation("High", "High", "Unknown", "Low")).toBe("Rediscover: hidden gem");
    expect(recommendation("Medium", "Low", "High", "Medium")).toBe("Consider remastering");
    expect(recommendation("Low", "Medium", "Low", "High")).toBe("Learn and move on");
  });
});

describe("Spotify for Artists CSV", () => {
  it("reads the Songs table by column names, with thousands separators and quotes", () => {
    const rows = parseAudienceCsv('song,listeners,streams,saves,release_date\n"Wedding Day","1,204",3410,212,2025-10-03\nIf Love Is All,98,140,-,2025-05-01\n');
    expect(rows[0]).toEqual({ title: "Wedding Day", listeners: 1204, streams: 3410, saves: 212, released: "2025-10-03" });
    expect(rows[1].saves).toBeNull();
    expect(() => parseAudienceCsv("a,b\n1,2")).toThrow(/Songs table/);
  });
  it("matches titles whatever their case or suffix", () => {
    expect(titleKey("If love is all")).toBe(titleKey("If Love Is All - Life Lyrics"));
    expect(titleKey("Café Nights (Remastered)")).toBe("cafe nights");
  });
});
