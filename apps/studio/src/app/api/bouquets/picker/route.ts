// A weekly collection in the website's real flowers picker: the song page (/songs/<song>/) with ?week=<Monday> shown as
// this week's collection, its bouquets with the pictures from here; "Preview the gift" opens the card from here.
import { cardBouquet, cardPictures, cardSite, livePage, patchPicker, songPageUrl, type CardBouquet } from "@lyric/video/bouquet-card";
import { listWeeks, readBouquet } from "@lyric/video/bouquets-node";

import { withWorkspace } from "@/lib/workspace";

const page = (msg: string) => new Response(`<!doctype html><meta charset="utf-8"><body style="background:#1c1a1c;color:#eee;font:15px system-ui;padding:24px">${msg.replace(/</g, "&lt;")}</body>`, { status: 400, headers: { "Content-Type": "text/html; charset=utf-8" } });

export async function GET(request: Request) {
  const url = new URL(request.url);
  const song = url.searchParams.get("song") ?? "";
  const monday = url.searchParams.get("week") ?? "";
  if (!/^[a-z0-9-]{1,80}$/.test(song)) return page("Choose a song.");
  try {
    const wsDir = withWorkspace((ws) => ws.dir);
    const week = listWeeks(wsDir).find((w) => w.week === monday);
    if (!week) return page(`There is no collection for ${monday}.`);
    const bouquets: Record<string, CardBouquet & { thumb: string; meaning: string }> = {};
    for (const slug of week.bouquets) {
      try {
        const c = await cardPictures(wsDir, slug, "use");
        const file = (rel: string) => (rel ? `${url.origin}/api/bouquets/${slug}/file/${rel.split("/").map(encodeURIComponent).join("/")}` : "");
        const b = cardBouquet(c, file);
        if (b.open) bouquets[slug] = { ...b, thumb: b.open, meaning: readBouquet(wsDir, slug).meaning };
      } catch {
        // a bouquet that is gone is left out, as on the site
      }
    }
    const site = cardSite();
    const pageUrl = songPageUrl(site, song);
    const html = patchPicker(await livePage(pageUrl), { pageUrl, week, bouquets, cardUrl: (slug) => `${url.origin}/api/bouquets/card?song=${song}&slug=${slug}&variant=use` });
    return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
  } catch (error) {
    return page((error as Error).message);
  }
}
