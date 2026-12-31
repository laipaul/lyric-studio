// The five stages of a song (31 Dec 2026, Paul: "reorganize lyrics studio to fit that goal of creating the best video
// clips for my songs"; before: Prepare, Shape, Make, Review, Publish). They are places, never obligatory steps: any stage
// opens at any time. Song = what the user provides (files, words, timing; its to-do list); Clips = where the clips are
// made (Creation), the first thing a song opens on; Edit = the clips in order, the shot plan and the videos of each
// platform; Review; Publish = the song's page on the website. Only the grouping changed: every tab keeps its id, so
// every old ?tab= / ?panel= / ?part= link opens the same screen (?tab=storyboard still means Shape; ids "clips" =
// Storyboard, "production" = Creation).
export const STAGES = [
  { id: "song", name: "Song", tabs: ["assets", "lyrics", "details"] },
  { id: "clips", name: "Clips", tabs: ["production"] },
  { id: "edit", name: "Edit", tabs: ["clips", "shape", "generate"] },
  { id: "review", name: "Review", tabs: ["videos", "post"] },
  { id: "publish", name: "Publish", tabs: ["publish"] },
] as const;
export type StageId = (typeof STAGES)[number]["id"];

// The stage a tab belongs to.
export const stageOf = (tab: string): StageId => STAGES.find((s) => (s.tabs as readonly string[]).includes(tab))?.id ?? "song";

// The Stage column of the Songs list (31 Dec 2026): where the song was left (the cookie ls-tab-<id>, written by the
// song page); null: not opened in this browser yet.
export const stageLeft = (tab: string | null | undefined): string | null => STAGES.find((s) => (s.tabs as readonly string[]).includes(tab ?? ""))?.name ?? null;
