"use client";

// "Preview on card" and "Preview in the picker" (11 Dec 2026, Paul: "i can't judge by pictures only i need to see the
// full user experience"). The website's real pages, fetched live and shown here with the bouquets' pictures and
// videos from this studio (/api/bouquets/card, /api/bouquets/picker): on a phone and on a desktop, A and B side by side.
// Nothing is sent to the website.
import { ArrowLeft, Columns2, Monitor, RefreshCw, Smartphone } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { VIDEO_MODELS } from "@lyric/video/bouquets";

import type { BouquetDetailData } from "@/app/api/bouquets/[slug]/route";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Song = { slug: string; title: string; lines: boolean };
const field = "bg-background rounded-md border px-2 py-1 text-sm";
const PHONE = { w: 390, h: 844 };
const DESKTOP = { w: 1280, h: 800, scale: 0.6 };

// The card's message, as the site writes it into the link (#m=, base64url of the JSON).
const enc = (o: unknown) => {
  const b = new TextEncoder().encode(JSON.stringify(o));
  let x = "";
  for (const c of b) x += String.fromCharCode(c);
  return btoa(x).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

function useSongs(): { songs: Song[]; error: string | null } {
  const [songs, setSongs] = useState<Song[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/bouquets/card-songs")
      .then((r) => r.json())
      .then((j: { songs?: Song[]; error?: string }) => (j.songs ? setSongs(j.songs) : setError(j.error ?? "The website's songs could not be read.")))
      .catch(() => setError("The website's songs could not be read."));
  }, []);
  return { songs, error };
}

// A page in a phone frame or a desktop window (scaled down), sound allowed.
export function DeviceFrame({ src, device, label }: { src: string; device: "phone" | "desktop"; label?: string }) {
  const [n, setN] = useState(0);
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="flex w-full items-center justify-between gap-2 text-xs">
        <span className="truncate font-medium">{label}</span>
        <button type="button" onClick={() => setN((x) => x + 1)} className="text-muted-foreground hover:text-foreground flex items-center gap-1" title="Start again">
          <RefreshCw className="size-3.5" /> Again
        </button>
      </div>
      {device === "phone" ? (
        <div className="rounded-[2.6rem] border-[10px] border-neutral-800 bg-black shadow-2xl" style={{ width: PHONE.w + 20, height: PHONE.h + 20 }}>
          <iframe key={`${src}-${n}`} src={src} title={label ?? "Preview"} allow="autoplay; fullscreen; clipboard-write" className="rounded-[2rem]" style={{ width: PHONE.w, height: PHONE.h, border: 0 }} data-card-frame />
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-neutral-700 bg-black shadow-2xl" style={{ width: DESKTOP.w * DESKTOP.scale, height: DESKTOP.h * DESKTOP.scale + 22 }}>
          <div className="flex h-[22px] items-center gap-1 bg-neutral-800 px-2">
            {["#ff5f57", "#febc2e", "#28c840"].map((c) => (
              <span key={c} className="size-2.5 rounded-full" style={{ background: c }} />
            ))}
          </div>
          <iframe key={`${src}-${n}`} src={src} title={label ?? "Preview"} allow="autoplay; fullscreen; clipboard-write" style={{ width: DESKTOP.w, height: DESKTOP.h, border: 0, transform: `scale(${DESKTOP.scale})`, transformOrigin: "0 0" }} data-card-frame />
        </div>
      )}
    </div>
  );
}

function DeviceToggle({ device, onChange }: { device: "phone" | "desktop"; onChange: (d: "phone" | "desktop") => void }) {
  return (
    <span className="flex overflow-hidden rounded-md border text-xs">
      {(["phone", "desktop"] as const).map((d) => (
        <button key={d} type="button" onClick={() => onChange(d)} className={cn("flex items-center gap-1 px-2 py-1", device === d ? "bg-foreground text-background" : "text-muted-foreground")} data-device={d}>
          {d === "phone" ? <Smartphone className="size-3.5" /> : <Monitor className="size-3.5" />} {d === "phone" ? "Phone" : "Desktop"}
        </button>
      ))}
    </span>
  );
}

export function CardPreview({ slug }: { slug: string }) {
  const [d, setD] = useState<BouquetDetailData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { songs, error: songError } = useSongs();
  const [song, setSong] = useState("");
  const [to, setTo] = useState("Sophie");
  const [from, setFrom] = useState("James");
  const [msg, setMsg] = useState("I heard this and thought of you. It's yours now.");
  const [a, setA] = useState("use");
  const [b, setB] = useState<string | null>(null);
  const [device, setDevice] = useState<"phone" | "desktop">("phone");
  useEffect(() => {
    fetch(`/api/bouquets/${slug}`)
      .then((r) => r.json())
      .then((j: BouquetDetailData & { error?: string }) => (j.error ? setError(j.error) : setD(j)))
      .catch(() => setError("This bouquet could not be read."));
  }, [slug]);
  const current = songs.find((s) => s.slug === song) ?? songs[0];
  if (!d) return <div className="p-6 text-sm">{error ?? "Loading…"}</div>;

  const variants: { id: string; label: string }[] = [
    { id: "use", label: "In use" },
    ...[...d.versions].reverse().map((v) => {
      const clips = (v.clips ?? []).length ? `, with ${Object.keys(v.chosenClips ?? {}).length} video${Object.keys(v.chosenClips ?? {}).length === 1 ? "" : "s"}` : "";
      return [
        { id: `v${v.n}`, label: `v${v.n} ${v.status === "locked" ? "(locked)" : "(draft)"}${clips}` },
        // Each Opening take on its own, to compare video models on the card.
        ...(v.clips ?? []).filter((c) => c.kind === "opening").map((c) => ({ id: `v${v.n}@${c.k}`, label: `v${v.n} · Opening by ${VIDEO_MODELS[c.model]?.label ?? c.model}${c.style === "unfold" ? ", paper folds" : c.style === "fall" ? ", paper falls" : ""}${c.steps === 2 ? ", via half-open" : ""} (take ${c.k})` })),
      ];
    }).flat(),
    ...d.compare.map((c) => ({ id: `compare:${c.file}`, label: `Compare: ${c.label}` })),
    // Before / after the sharp copies: the same bouquet with the 810 x 910 pictures only, as the site shows it today.
    ...(Object.keys(d.sharp).length ? [{ id: "use~810", label: "In use, without the sharp copies (as the site is today)" }] : []),
  ];
  const label = (id: string) => variants.find((x) => x.id === id)?.label ?? id;
  const url = (variant: string) => (current ? `/api/bouquets/card?song=${current.slug}&slug=${slug}&variant=${encodeURIComponent(variant.replace(/~810$/, ""))}${variant.endsWith("~810") ? "&sharp=0" : ""}#m=${enc({ t: to, m: msg, f: from, l: current.lines ? 0 : -1, b: slug })}` : "");
  const pick = (value: string, onChange: (v: string) => void, data: string) => (
    <select className={field} value={value} onChange={(e) => onChange(e.target.value)} data-card-variant={data}>
      {variants.map((x) => (
        <option key={x.id} value={x.id}>
          {x.label}
        </option>
      ))}
    </select>
  );

  return (
    <div className="flex flex-col gap-4 p-6" data-card-preview={slug}>
      <div className="flex flex-wrap items-center gap-3">
        <Link href={`/bouquets/${slug}`} className="text-muted-foreground hover:text-foreground flex items-center gap-1 text-sm">
          <ArrowLeft className="size-4" /> {d.name}
        </Link>
        <h1 className="font-display text-xl">Preview on card</h1>
        <span className="text-muted-foreground text-xs">The website&apos;s real love card, with these pictures and videos from Lyric Studio. Sound on. Nothing is sent to the website.</span>
      </div>
      <div className="bg-card flex flex-wrap items-end gap-3 rounded-xl border p-3 text-sm">
        <label className="flex flex-col gap-1">
          <span className="text-muted-foreground text-xs">Song</span>
          <select className={field} value={current?.slug ?? ""} onChange={(e) => setSong(e.target.value)} data-card-song>
            {songs.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.title}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-muted-foreground text-xs">For</span>
          <input className={cn(field, "w-28")} value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-muted-foreground text-xs">From</span>
          <input className={cn(field, "w-28")} value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="flex min-w-64 flex-1 flex-col gap-1">
          <span className="text-muted-foreground text-xs">Their words</span>
          <input className={field} value={msg} onChange={(e) => setMsg(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-muted-foreground text-xs">{b === null ? "Bouquet" : "A"}</span>
          {pick(a, setA, "a")}
        </label>
        {b === null ? (
          <Button size="sm" variant="secondary" onClick={() => setB(variants.find((x) => x.id !== a && x.id !== "use")?.id ?? a)} data-card-compare>
            <Columns2 /> Compare with…
          </Button>
        ) : (
          <label className="flex flex-col gap-1">
            <span className="text-muted-foreground flex justify-between text-xs">
              B
              <button type="button" className="underline" onClick={() => setB(null)}>
                one only
              </button>
            </span>
            {pick(b, setB, "b")}
          </label>
        )}
        <DeviceToggle device={device} onChange={setDevice} />
      </div>
      {songError ? <p className="text-sm text-amber-200">{songError}</p> : null}
      {current ? (
        <div className={cn("flex flex-wrap justify-center gap-8", device === "desktop" && b !== null && "flex-col items-center")}>
          <DeviceFrame src={url(a)} device={device} label={b === null ? label(a) : `A · ${label(a)}`} />
          {b !== null ? <DeviceFrame src={url(b)} device={device} label={`B · ${label(b)}`} /> : null}
        </div>
      ) : null}
      <p className="text-muted-foreground text-xs">
        Tap the bouquet to open it, as the person receiving it would. Videos are a preview of what the card could do: the live card shows pictures only until you decide. A picture to compare is cut out the first time it is shown (WaveSpeed, $0.004).
      </p>
    </div>
  );
}

export function PickerPreview({ week }: { week: string }) {
  const { songs, error } = useSongs();
  const [song, setSong] = useState("");
  const [device, setDevice] = useState<"phone" | "desktop">("phone");
  const current = songs.find((s) => s.slug === song) ?? songs[0];
  return (
    <div className="flex flex-col gap-4 p-6" data-picker-preview={week}>
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/bouquets" className="text-muted-foreground hover:text-foreground flex items-center gap-1 text-sm">
          <ArrowLeft className="size-4" /> Bouquets
        </Link>
        <h1 className="font-display text-xl">The {week} collection in the flowers picker</h1>
        <span className="text-muted-foreground text-xs">The song page of the website as this week, with the pictures from Lyric Studio. Scroll to &quot;Send … with flowers&quot;; Preview the gift opens the card.</span>
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <select className={field} value={current?.slug ?? ""} onChange={(e) => setSong(e.target.value)} data-picker-song>
          {songs.map((s) => (
            <option key={s.slug} value={s.slug}>
              {s.title}
            </option>
          ))}
        </select>
        <DeviceToggle device={device} onChange={setDevice} />
      </div>
      {error ? <p className="text-sm text-amber-200">{error}</p> : null}
      {current ? (
        <div className="flex justify-center">
          <DeviceFrame src={`/api/bouquets/picker?song=${current.slug}&week=${week}#${current.slug}-send`} device={device} label={current.title} />
        </div>
      ) : null}
    </div>
  );
}
