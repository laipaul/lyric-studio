"use client";

// A song's bouquets on the website's love card (Prepare → Assets, 11 Dec 2026): the first is the song's signature
// bouquet (the card opens with it, and the Reels can use the same one); the others stay first in the song's list.
// Saved in song.json "bouquets"; Bouquets → Send to website puts them on the song's page.
import { Plus, Star, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { bouquetFile } from "@/components/bouquets-view";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { FeatureIcon } from "@/lib/feature-icons";
import { cn } from "@/lib/utils";

type Item = { slug: string; name: string; meaning: string; thumb: string | null; webReady: boolean; stamp: number };
type Data = { bouquets: string[]; all: Item[] };

export function SongBouquetsField({ projectId }: { projectId: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [adding, setAdding] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api(`/api/songs/${projectId}/bouquets`, { cache: "no-store" })
      .then((r) => r.json() as Promise<Data>)
      .then(setData)
      .catch(() => setError("Could not read the bouquets"));
  }, [projectId]);
  const save = async (list: string[]) => {
    setError(null);
    const r = await api(`/api/songs/${projectId}/bouquets`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bouquets: list }) });
    const d = (await r.json()) as Data & { error?: string };
    if (!r.ok || d.error) setError(d.error ?? "Could not save");
    else setData(d);
  };
  if (!data) return null;
  const by = new Map(data.all.map((b) => [b.slug, b]));
  return (
    <section className="flex flex-col gap-2 rounded-xl border p-4" data-song-bouquets>
      <div>
        <h3 className="flex items-center gap-2 text-sm font-medium">
          <FeatureIcon feature="bouquet" /> Bouquets on the love card
        </h3>
        <p className="text-muted-foreground text-xs">
          The first is this song&apos;s signature bouquet: the love card opens with it, and your Reels can show the same one. Sent with <Link className="underline" href="/bouquets">Bouquets → Send to website</Link>.
        </p>
      </div>
      <ul className="flex flex-wrap gap-2">
        {data.bouquets.map((s, i) => {
          const b = by.get(s);
          return (
            <li key={s} className={cn("flex items-center gap-2 rounded-lg border p-1.5 pr-2 text-xs", i === 0 && "border-amber-300/60")} data-song-bouquet={s}>
              <span className="w-10 overflow-hidden rounded bg-[#1c1a1c]">
                {/* eslint-disable-next-line @next/next/no-img-element -- a bouquet's picture */}
                {b?.thumb ? <img src={bouquetFile(s, b.thumb, b.stamp)} alt="" className="aspect-[810/910] w-full object-contain" /> : null}
              </span>
              <span>
                <Link href={`/bouquets/${s}`} className="block font-medium hover:underline">
                  {b?.name ?? s}
                </Link>
                <span className="text-muted-foreground">{i === 0 ? <><Star className="inline size-3 fill-amber-300 text-amber-300" /> Signature</> : b?.meaning}</span>
              </span>
              {i > 0 ? (
                <button type="button" title="Make it the signature bouquet" onClick={() => void save([s, ...data.bouquets.filter((x) => x !== s)])} className="text-muted-foreground hover:text-amber-300">
                  <Star className="size-3.5" />
                </button>
              ) : null}
              <button type="button" aria-label="Take out" onClick={() => void save(data.bouquets.filter((x) => x !== s))} className="text-muted-foreground hover:text-foreground">
                <X className="size-3.5" />
              </button>
            </li>
          );
        })}
      </ul>
      <div className="flex items-center gap-2">
        <select aria-label="Add a bouquet" className="bg-input/30 border-input max-w-72 rounded-md border px-2 py-1.5 text-sm" value={adding} onChange={(e) => setAdding(e.target.value)}>
          <option value="">{data.all.length ? "Add a bouquet…" : "No bouquets yet (Bouquets page)"}</option>
          {data.all
            .filter((b) => !data.bouquets.includes(b.slug))
            .map((b) => (
              <option key={b.slug} value={b.slug}>
                {b.name}
                {b.meaning ? ` · ${b.meaning}` : ""}
                {b.webReady ? "" : " (pictures not made yet)"}
              </option>
            ))}
        </select>
        <Button size="sm" variant="secondary" disabled={!adding} onClick={() => (void save([...data.bouquets, adding]), setAdding(""))}>
          <Plus /> Add
        </Button>
      </div>
      {error ? <p className="text-xs text-red-300">{error}</p> : null}
    </section>
  );
}
