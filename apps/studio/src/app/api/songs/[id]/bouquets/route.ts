// A song's bouquets on the website's love card (Assets tab; song.json "bouquets", node/bouquets.ts): the first is the
// song's signature bouquet, the card opens with it. GET: { bouquets, all } (all = every bouquet, for the picker).
// PUT { bouquets: [slug, ...] }: saved (at most 10); Send to website (Bouquets page) puts them on the song's page.
import { listBouquets, setSongBouquets, songBouquets } from "@lyric/video/bouquets-node";

import { withWorkspace } from "@/lib/workspace";

type Params = { params: Promise<{ id: string }> };
const fail = (error: unknown) => Response.json({ error: (error as Error).message }, { status: 400 });
const view = (id: string) =>
  withWorkspace((ws) => ({
    bouquets: songBouquets(ws, id),
    all: listBouquets(ws).bouquets.map((b) => ({ slug: b.slug, name: b.name, meaning: b.meaning, thumb: b.thumb, webReady: b.webReady, stamp: b.stamp })),
  }));

export async function GET(_request: Request, { params }: Params) {
  try {
    return Response.json(view((await params).id));
  } catch (error) {
    return fail(error);
  }
}

export async function PUT(request: Request, { params }: Params) {
  const { id } = await params;
  try {
    const body = ((await request.json().catch(() => null)) ?? {}) as { bouquets?: unknown };
    withWorkspace((ws) => setSongBouquets(ws, id, body.bouquets));
    return Response.json(view(id));
  } catch (error) {
    return fail(error);
  }
}
