// How the Songs page was last shown in this browser: the list or the cards, and whether the panel of the selected song
// is open. A cookie, so the page comes back the right way at once (the server reads it).
export type SongsView = { mode: "list" | "cards"; panel: boolean };
export const SONGS_VIEW_COOKIE = "ls-songs-view";

export const readSongsView = (value: string | null | undefined): SongsView => ({ mode: value?.startsWith("cards") ? "cards" : "list", panel: !value?.endsWith("closed") });
export const writeSongsView = (v: SongsView) => `${v.mode}-${v.panel ? "open" : "closed"}`;
export function rememberSongsView(v: SongsView) {
  document.cookie = `${SONGS_VIEW_COOKIE}=${writeSongsView(v)}; path=/; max-age=31536000; SameSite=Lax`;
}
