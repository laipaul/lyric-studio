// "Preview on card": the website's real love card (/songs/<song>/for/) with a bouquet from here (?slug, ?variant:
// v<n> | use | latest | compare:<file>), its pictures and videos served by this studio. The page opens with the
// card's message in its #m= part, as on the site. Nothing is sent to the website.
import { cardBouquet, cardPictures, cardSite, livePage, patchCard, songCardUrl } from "@lyric/video/bouquet-card";

import { withWorkspace } from "@/lib/workspace";

const page = (msg: string, status = 400) => new Response(`<!doctype html><meta charset="utf-8"><body style="background:#1c1a1c;color:#eee;font:15px system-ui;padding:24px">${msg.replace(/</g, "&lt;")}</body>`, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });

export async function GET(request: Request) {
  const url = new URL(request.url);
  const song = url.searchParams.get("song") ?? "";
  const slug = url.searchParams.get("slug") ?? "";
  const variant = url.searchParams.get("variant") ?? "use";
  if (!/^[a-z0-9-]{1,80}$/.test(song) || !/^[a-z0-9][a-z0-9-]{0,79}$/.test(slug)) return page("Choose a song and a bouquet.");
  try {
    const wsDir = withWorkspace((ws) => ws.dir);
    const c = await cardPictures(wsDir, slug, variant);
    const file = (rel: string) => (rel ? `${url.origin}/api/bouquets/${slug}/file/${rel.split("/").map(encodeURIComponent).join("/")}` : "");
    const site = cardSite();
    const pageUrl = songCardUrl(site, song);
    const html = patchCard(await livePage(pageUrl), {
      pageUrl,
      slug,
      bouquet: cardBouquet(c, file),
      sharp: url.searchParams.get("sharp") === "0" ? {} : Object.fromEntries(Object.entries(c.sharp ?? {}).filter(([v, rel]) => rel && c.pictures[v as keyof typeof c.pictures]).map(([v, rel]) => [file(c.pictures[v as keyof typeof c.pictures]!), file(rel!)])),
      opening: c.clips.opening ? file(c.clips.opening.file) : null,
      openingPoster: c.clips.opening ? file(c.clips.opening.poster) : null,
      loop: c.clips.loop ? file(c.clips.loop.file) : null,
    });
    return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
  } catch (error) {
    return page((error as Error).message);
  }
}
