import type { Feature } from "@/lib/feature-icons";

// The top menu (31 Dec 2026, Paul; before: ten items side by side): Songs | Film kit | Website, then Production Studio.
// Film kit = what is reused from clip to clip; Website = what visitors see. Each opens a page of tiles, and its screens
// stay one click apart in a second row. The screens keep their own addresses, so old links and bookmarks still work.
export type MenuScreen = { href: string; label: string; feature: Feature; about: string };
export type MenuGroup = { href: string; label: string; feature: Feature; about: string; screens: MenuScreen[] };

export const MENU: MenuGroup[] = [
  { href: "/", label: "Songs", feature: "song", about: "Your songs and their videos.", screens: [] },
  {
    href: "/film-kit",
    label: "Film kit",
    feature: "clips",
    about: "Everything you reuse from clip to clip, in one place.",
    screens: [
      { href: "/characters", label: "Characters", feature: "character", about: "Faces and places: your characters, their looks, and your scene cards." },
      { href: "/film-looks", label: "Film looks", feature: "filmLook", about: "The camera, light and colour of your clips." },
      { href: "/themes", label: "Themes", feature: "theme", about: "The look of your lyrics on screen." },
      { href: "/collections", label: "Collections", feature: "collection", about: "Clips and photos shared between songs." },
    ],
  },
  {
    href: "/website",
    label: "Website",
    feature: "website",
    about: "What visitors see on lifelyricsmusic.com.",
    screens: [
      { href: "/stories", label: "Stories", feature: "story", about: "Love stories, reflections, and the stories behind songs and EPs." },
      { href: "/bouquets", label: "Bouquets", feature: "bouquet", about: "Your bouquets and the weekly collections." },
      { href: "/releases", label: "Compilations", feature: "post", about: "Best Love Songs and the others." },
      { href: "/playlists", label: "Playlists", feature: "playlist", about: "Spotify playlists by theme or moment." },
      { href: "/pinned", label: "Pinned", feature: "pin", about: "What the website shows first, by season." },
    ],
  },
];

const inside = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

// Which menu item and which of its screens a page belongs to; no group: a page that is not in the menu (e.g. /suno).
export function menuPlace(pathname: string): { group: MenuGroup | null; screen: MenuScreen | null } {
  if (pathname === "/" || inside(pathname, "/songs")) return { group: MENU[0], screen: null };
  for (const group of MENU.slice(1)) {
    const screen = group.screens.find((s) => inside(pathname, s.href)) ?? null;
    if (screen || inside(pathname, group.href)) return { group, screen };
  }
  return { group: null, screen: null };
}
