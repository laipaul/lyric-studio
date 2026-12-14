// pnpm lyrics:check-sung (14 Dec 2026, Paul: "a mass check of the lyrics vs vocal stem"): the words of each lyric
// line as written, next to the words speech recognition heard on the vocal stem in that line's time. Pure rules
// here (normalising and comparing); scripts/check-sung-words.ts reads the songs and writes the report.
// Read only: it never changes the lyrics, the timing or the stems.

// Word forms that are the same word sung ("gonna" = "going to"), compared after normalising.
const SAME: Record<string, string> = {
  gonna: "going to",
  wanna: "want to",
  gotta: "got to",
  cause: "because",
  cos: "because",
  coz: "because",
  til: "until",
  till: "until",
  ok: "okay",
  yeah: "yes",
  ya: "you",
  em: "them",
  tonite: "tonight",
  thru: "through",
  alright: "all right",
  // contractions written without the apostrophe
  dont: "do not",
  cant: "can not",
  wont: "will not",
  didnt: "did not",
  doesnt: "does not",
  isnt: "is not",
  wasnt: "was not",
  arent: "are not",
  couldnt: "could not",
  wouldnt: "would not",
  shouldnt: "should not",
  im: "i am",
  ive: "i have",
  youre: "you are",
  youve: "you have",
  theyre: "they are",
  weve: "we have",
};

// Short, common words whisper often drops or merges in singing: never a reason on their own.
const LIGHT = new Set(["a", "an", "the", "and", "or", "but", "to", "of", "in", "on", "at", "for", "is", "it", "i", "im", "my", "me", "you", "your", "so", "oh", "ooh", "ah", "yes", "no", "we", "be", "do", "am", "are", "have", "will", "would", "was", "can", "they", "them", "then", "when", "what", "our", "these", "those", "its", "his", "her", "she", "he", "that", "this", "with", "all", "just", "like", "now", "up"]);
// Vocalisations and ad-libs: never compared.
const VOCALISE = /^(o+h*|a+h+|u+h+|m+h*m*|hm+|la+|na+|da+|whoa+|wo+h*|hey|yeah+|ooh+|uh+|eh+|ha+)$/;

export function normalWords(text: string): string[] {
  const plain = text
    .toLowerCase()
    .replace(/^\s*\*\s+/, "") // a hook mark
    .replace(/[‘’ʼ`´]/g, "'")
    .replace(/(\w)in'(?=\s|$)/g, "$1ing") // singin' = singing
    .replace(/\bwon't\b/g, "will not")
    .replace(/\bcan't\b/g, "can not")
    .replace(/n't\b/g, " not")
    .replace(/'re\b/g, " are")
    .replace(/'ve\b/g, " have")
    .replace(/'ll\b/g, " will")
    .replace(/\bi'm\b/g, "i am")
    .replace(/'d\b/g, " would")
    .replace(/'/g, "")
    .replace(/[^a-z0-9à-öø-ÿ\s-]/g, " ")
    .replace(/-/g, " ");
  return plain
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((w) => (SAME[w] ?? w).split(" "))
    .filter((w) => !VOCALISE.test(w));
}

// The same word with another ending or spelling (heartbeat / heartbeats, colour / color, dream / dreamed); never a
// rhyme (light / night): that is exactly the slip this check looks for.
const forms = (w: string) => {
  const x = w.replace(/our/g, "or");
  return [x, ...["s", "es", "ed", "d"].filter((e) => x.endsWith(e) && x.length - e.length >= 3).map((e) => x.slice(0, -e.length))];
};
export const sameWord = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 4 && forms(a).some((f) => forms(b).includes(f)));

// The lyric words found in order in what was heard (a longest common subsequence): the rest are missing.
export function missingWords(lyric: readonly string[], heard: readonly string[]): number[] {
  const n = lyric.length;
  const m = heard.length;
  const t = Array.from({ length: n + 1 }, () => Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = sameWord(lyric[i], heard[j]) ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const missing: number[] = [];
  let i = 0;
  let j = 0;
  while (i < n) {
    if (j < m && sameWord(lyric[i], heard[j])) {
      i++;
      j++;
    } else if (j < m && t[i][j + 1] >= t[i + 1][j]) j++;
    else missing.push(i++);
  }
  return missing;
}

// Words speech recognition confuses in singing (homophones): the same word for this check.
const SOUND_GROUPS = [["to", "too", "two"], ["then", "them"], ["here", "hear"], ["there", "their"], ["grey", "gray"], ["one", "ones", "won"], ["know", "no"], ["our", "are", "hour"], ["through", "threw"], ["see", "sea"], ["by", "bye", "buy"], ["right", "write"], ["eaves", "eves"]];
const GROUP = new Map(SOUND_GROUPS.flatMap((g) => g.map((w) => [w, g[0]] as const)));

function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

// Close enough in sound that a different word heard is more likely the recognition's slip than a different lyric
// (lose / loose, stair / stare, grew / grow, then / them). Tuned on the 14 songs with a stem (14 Dec 2026): most
// one-letter differences were the recognition's, so a one-letter rhyme (light / night) is not flagged either.
export const soundsAlike = (a: string, b: string) => sameWord(a, b) || (GROUP.get(a) ?? a) === (GROUP.get(b) ?? b) || (Math.min(a.length, b.length) >= 3 && editDistance(a, b) <= (Math.min(a.length, b.length) >= 6 ? 2 : 1));

export type SungCheck = { flag: boolean; likely: boolean; reason: string; missing: string[] };

// A line is flagged when a word that matters (3+ letters, not a short common word) was not heard in order in its time
// and nothing that sounds like it was heard there either; "likely" when two or more such words are missing. A line
// with several words and nothing heard is flagged too (often sung only in the backing vocals or a harmony). Extra
// heard words are ignored (the window catches the neighbouring lines and ad-libs).
export function checkSungLine(lyricText: string, heardText: string): SungCheck {
  const lyric = normalWords(lyricText);
  const heard = normalWords(heardText);
  const none = { flag: false, likely: false, reason: "", missing: [] as string[] };
  if (!lyric.length) return none;
  if (!heard.length) return lyric.length >= 3 ? { flag: true, likely: false, reason: "nothing recognised in the line's time (backing vocals or a harmony?)", missing: lyric } : none;
  const goneAt = missingWords(lyric, heard);
  const gone = goneAt.map((i) => lyric[i]);
  // One word or two ("every one" / "everyone", "for ever" / "forever") is the same word sung.
  const heardJoined = new Set([...heard, ...heard.slice(1).map((h, j) => heard[j] + h)]);
  const joinedAway = (i: number) => [lyric[i - 1] !== undefined ? lyric[i - 1] + lyric[i] : "", lyric[i + 1] !== undefined ? lyric[i] + lyric[i + 1] : "", lyric[i]].some((x) => x && heardJoined.has(x));
  const heavy = goneAt.filter((i) => !joinedAway(i)).map((i) => lyric[i]).filter((w) => !LIGHT.has(w) && w.length >= 3 && !heard.some((h) => soundsAlike(w, h)));
  if (!heavy.length) return { ...none, missing: gone };
  return { flag: true, likely: heavy.length >= 2, reason: `not heard: ${heavy.join(", ")}`, missing: gone };
}
