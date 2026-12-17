// Pinned on the website (17 Dec 2026, Paul: "put forward certain EPs or songs like Instagram reel pin to profile", then
// "program that like the seasonal calendar which EP or songs fit the mood"). Planned in Lyric Studio (Pinned), sent to
// the site as content/pins.json; the site's Releases page (its home) shows them first, with a pin. "always": the pins
// when no season is on. Each season (from / to as month-day, may run over New Year) puts its own pins first while it
// is on, by the visitor's own date. At most 3 show, like Instagram. A ref is "release:<slug>" or "song:<slug>", the
// pages' addresses on the site. The site's own logic is in its src/site.js (data-pins); pinsOn mirrors it.

export const MAX_PINS = 3;
export type PinSeason = { key: string; name: string; from: string; to: string; pins: string[] };
export type SitePins = { always: string[]; seasons: PinSeason[] };

// The calendar Lyric Studio starts from while the site has no pins yet: suggestions by mood, nothing goes live before
// Send to website. New Year follows the site's "Happy New Year" chip (say-it.json); the wedding season leads with the
// Wedding EP.
export const START_PINS: SitePins = {
  always: ["release:perfect-day"],
  seasons: [
    { key: "christmas", name: "Christmas", from: "12-15", to: "12-25", pins: ["release:in-the-mood-for-life", "song:a-heart-for-two", "song:angel-in-the-light"] },
    { key: "new-year", name: "New Year", from: "12-26", to: "01-06", pins: ["song:a-better-tomorrow", "song:love-is-a-good-thing", "song:we-keep-going"] },
    { key: "valentines-day", name: "Valentine's Day", from: "02-01", to: "02-14", pins: ["release:let-it-be-love", "song:promise-me", "song:something-about-you-and-me"] },
    { key: "wedding-season", name: "Wedding season", from: "05-01", to: "09-30", pins: ["release:perfect-day", "release:before-the-vows", "song:wedding-day"] },
  ],
};

const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const isMonthDay = (v: unknown): v is string => {
  if (typeof v !== "string" || !/^\d\d-\d\d$/.test(v)) return false;
  const [m, d] = v.split("-").map(Number);
  return m >= 1 && m <= 12 && d >= 1 && d <= DAYS[m - 1];
};
export const isPinRef = (v: unknown): v is string => typeof v === "string" && /^(song|release):[a-z0-9][a-z0-9-]*$/.test(v);
const keyOf = (name: string) => name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const refs = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).filter(isPinRef))].slice(0, MAX_PINS);

// What is sent: known refs only, each once, at most 3 per list; a season needs a name and two real month-days.
export function cleanPins(raw: unknown): SitePins {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const seasons: PinSeason[] = [];
  for (const s of Array.isArray(r.seasons) ? r.seasons : []) {
    const x = s && typeof s === "object" ? (s as Record<string, unknown>) : {};
    const name = typeof x.name === "string" ? x.name.trim() : "";
    if (!name) throw new Error("Every season needs a name.");
    if (!isMonthDay(x.from) || !isMonthDay(x.to)) throw new Error(`${name}: choose the day it starts and the day it ends.`);
    let key = keyOf(name) || "season";
    while (seasons.some((o) => o.key === key)) key += "-2";
    seasons.push({ key, name, from: x.from, to: x.to, pins: refs(x.pins) });
  }
  return { always: refs(r.always), seasons };
}

export const pinsJson = (p: SitePins) => JSON.stringify(p, null, 2) + "\n";

// Whether a month-day is inside from..to (to included; Dec → Jan runs over New Year).
export const inSeason = (from: string, to: string, today: string) => (from <= to ? today >= from && today <= to : today >= from || today <= to);
export const monthDay = (d: Date) => `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// What the site shows on a day: the seasons that are on (calendar order), then the always pins; each once, at most 3.
export function pinsOn(p: SitePins, today: string): { refs: string[]; seasons: string[] } {
  const on = p.seasons.filter((s) => inSeason(s.from, s.to, today));
  const out: string[] = [];
  for (const r of [...on.flatMap((s) => s.pins), ...p.always]) if (!out.includes(r) && out.length < MAX_PINS) out.push(r);
  return { refs: out, seasons: on.map((s) => s.name) };
}

// Seasons that overlap (both on the same day): allowed, but the first one's pins win; said in the planner.
export function overlaps(p: SitePins): [string, string][] {
  const days: string[] = [];
  for (let m = 1; m <= 12; m++) for (let d = 1; d <= DAYS[m - 1]; d++) days.push(`${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  const out: [string, string][] = [];
  p.seasons.forEach((a, i) => p.seasons.slice(i + 1).forEach((b) => {
    if (days.some((t) => inSeason(a.from, a.to, t) && inSeason(b.from, b.to, t))) out.push([a.name, b.name]);
  }));
  return out;
}
