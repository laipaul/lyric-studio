// "2025-07-25" -> "25 Jul 2025": the release date (song.json "released") on the Library card and the song page header.
export function releasedLabel(d: string): string {
  const t = new Date(`${d}T00:00:00Z`);
  return Number.isNaN(t.getTime()) ? d : t.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
