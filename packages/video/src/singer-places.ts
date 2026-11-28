// Where the singers sit in Prepare → Storyboard's row (1l, 28 Nov 2026, Paul: "i want to see these singing cards in
// the story board"): each singer (S1, S2…) is shown as a card right after the last story card that plays before it in
// the video. Read from the saved shot plans (newest first): the story card with the highest place in the story order
// among the story clips that start before the singer's shot. A singer no plan has yet goes after the story clip pinned
// to the latest line before it (a story anchor), or at the end of the row when its line comes after everything the
// plans cover (an ending). Never before an earlier singer. Display only: the story order itself never changes.
// Pure (no files), so the studio's server and the tests share it.

export type PlacePlan = { generatedAt: string; shots: readonly { clip: string; startMs: number; carries: string | null }[]; lastLine: number | null };
export type PlaceSinger = { label: string; clip: string; line: number };
export type StoryAnchor = { line: number; clip: string };

// after: the story key the singer's card follows; null: at the start of the row.
export function singerPlaces(singers: readonly PlaceSinger[], storyKeys: readonly string[], plans: readonly PlacePlan[], anchors: readonly StoryAnchor[] = []): Map<string, string | null> {
  const index = new Map(storyKeys.map((k, i) => [k.toLowerCase(), i]));
  const newest = [...plans].sort((a, b) => b.generatedAt.localeCompare(a.generatedAt));
  const covered = plans.reduce((m, p) => Math.max(m, p.lastLine ?? 0), 0);
  const out = new Map<string, string | null>();
  let floor = -1; // the place of the singer before (singers keep their song order)
  for (const s of [...singers].sort((a, b) => a.line - b.line)) {
    let at: number | null = null;
    for (const p of newest) {
      const mine = p.shots.filter((x) => x.clip.toLowerCase() === s.clip.toLowerCase());
      const own = mine.find((x) => x.carries === `line-${s.line}`) ?? mine[0];
      if (!own) continue;
      const before = p.shots.filter((x) => x.startMs < own.startMs).map((x) => index.get(x.clip.toLowerCase())).filter((i): i is number => i !== undefined);
      at = before.length ? Math.max(...before) : -1;
      break;
    }
    if (at === null) {
      if (plans.length && s.line > covered) at = storyKeys.length - 1;
      else {
        const pinned = anchors.filter((a) => a.line < s.line).map((a) => index.get(a.clip.toLowerCase())).filter((i): i is number => i !== undefined);
        at = pinned.length ? Math.max(...pinned) : floor;
      }
    }
    at = Math.max(at, floor);
    floor = at;
    out.set(s.label, at < 0 ? null : storyKeys[at]);
  }
  return out;
}
