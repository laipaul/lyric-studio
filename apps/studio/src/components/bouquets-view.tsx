"use client";

// Bouquets (11 Dec 2026, Paul: "like characters, same principle, a card, generation tools"; "everything in one place").
// A card per bouquet: one picture (or the flowers in words) in, a locked pack out: the love card's three states
// (wrapped, half-open, open, cut out for the website) and a close-up and "held by the bride" for Reels. The weekly
// collections are made here too, and Send to website puts it all on lifelyricsmusic.com in one commit.
import { ArrowDown, ArrowLeft, ArrowUp, Clapperboard, Columns2, Expand, Eye, Film, Repeat, ScanSearch, UserRound, Globe, Heart, ImagePlus, Lock, Plus, RefreshCw, RotateCcw, Sparkles, Star, Trash2, Upload, Wand2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { CLIPS, clipPlanCost, estimate, OPENING_STYLES, type OpeningStyle, SHARPEN_USD, SEASON_LABEL, SEASONS, VIDEO_MODELS, VIEWS, weekChanges, type ModelChoice, type VideoModelId, type ViewId, type Week } from "@lyric/video/bouquets";
import type { BouquetsPage, BouquetSummary, SendResult } from "@lyric/video/bouquets-node";

import type { BouquetDetailData } from "@/app/api/bouquets/[slug]/route";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { FeatureIcon } from "@/lib/feature-icons";
import { PictureViewer, type ViewerItem } from "@/components/picture-viewer";
import { cn } from "@/lib/utils";

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await api(url, { cache: "no-store", ...init });
  const d = (await r.json()) as T & { error?: string };
  if (!r.ok || d.error) throw new Error(d.error ?? `The studio answered ${r.status}`);
  return d;
}
const post = (body: unknown): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
export const bouquetFile = (slug: string, rel: string, stamp?: number | string) => `/api/bouquets/${slug}/file/${rel.split("/").map(encodeURIComponent).join("/")}${stamp ? `?t=${encodeURIComponent(String(stamp))}` : ""}`;
const field = "bg-input/30 border-input w-full rounded-md border px-2 py-1.5 text-sm";
const money = (usd: number) => `$${usd.toFixed(2)}`;
// The pictures sit on the card's own dark background (the website's cutouts are transparent).
const STAGE = "bg-[#1c1a1c]";
const dayLabel = (week: string) => new Date(`${week}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function StatusChip({ status, version }: { status: string; version: number }) {
  return (
    <span data-bouquet-status={status} className={cn("rounded-full border px-2 py-0.5 text-[11px] whitespace-nowrap", status === "locked" ? "border-emerald-400/40 text-emerald-300" : "text-muted-foreground")}>
      {status === "locked" ? <Lock className="mr-1 inline size-3" /> : null}
      {status === "locked" ? "Locked" : "Draft"} v{version}
    </span>
  );
}

// ---------------------------------------------------------------- the page

export function BouquetsList() {
  const router = useRouter();
  const [data, setData] = useState<BouquetsPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [tab, setTab] = useState<"bouquets" | "weeks">("bouquets");
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [dropped, setDropped] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [sending, setSending] = useState<SendResult | null>(null);
  const [viewing, setViewing] = useState<string | null>(null); // the bouquet shown big

  const load = useCallback(() => call<BouquetsPage>("/api/bouquets").then(setData).catch((e: Error) => setError(e.message)), []);
  useEffect(() => {
    void load();
  }, [load]);
  // While bouquets are being made (sharp copies for all, videos), the tiles follow.
  const busyHere = !!data && (data.sharpen.running || !!data.animate.running || data.bouquets.some((b) => b.running));
  useEffect(() => {
    if (!busyHere) return;
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [busyHere, load]);
  const act = async (what: string, body: Record<string, unknown>) => {
    setBusy(what);
    setError(null);
    setNote(null);
    try {
      const d = await call<BouquetsPage & { result?: { summary: string }; send?: SendResult }>("/api/bouquets", post(body));
      setData(d);
      if (d.result) setNote(d.result.summary);
      if (d.send) setSending(d.send);
      return d;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setBusy(null);
    }
  };

  const [filter, setFilter] = useState<Filter>("all");
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.bouquets ?? []).filter((b) => (!q || [b.name, b.meaning, b.flowers, b.slug].some((x) => x.toLowerCase().includes(q))) && FILTERS[filter].test(b));
  }, [data, query, filter]);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 p-6" data-bouquets-page>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-brand flex items-center gap-2 text-xl tracking-[0.14em] uppercase">
            <FeatureIcon feature="bouquet" className="size-5" /> Bouquets
          </h1>
          <p className="text-muted-foreground max-w-3xl text-sm">
            One picture or a few words in, a locked pack out: the love card&apos;s three pictures (wrapped, half-open, open) for the website, and a close-up and a bride holding it for your Reels. The same bouquet everywhere. The weekly collections are made here too.
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" disabled={!!busy} onClick={() => void act("import", { action: "import" })} data-bouquets-import>
              <RefreshCw className={cn(busy === "import" && "animate-spin")} /> Import from website
            </Button>
            {/* Animate all is switched off (11 Dec 2026, Paul: "Stop the AI videos, we keep the original crossfade"). */}
            {data?.sharpen.count || data?.sharpen.running ? (
              <Button size="sm" variant="secondary" disabled={!!busy || data.sharpen.running} onClick={() => void act("sharpen", { action: "sharpen-all" })} title="A 1620 × 1820 copy of the three website pictures for sharp phone screens (WaveSpeed upscaler and cutout), four bouquets at a time; each shows in Tasks" data-sharpen-all>
                <Sparkles /> {data.sharpen.running ? "Making sharp copies…" : `Sharp copies for ${data.sharpen.count} · ${money(data.sharpen.usd)}`}
              </Button>
            ) : null}
            <Button size="sm" disabled={!!busy || !data?.siteReady} onClick={() => void act("send", { action: "send", preview: true })} data-bouquets-send title={data?.siteReady ? "" : "Add WEBSITE_GITHUB_TOKEN to D:\\videomaker\\.env (the same token as Publish)"}>
              <Globe /> Send to website
            </Button>
          </div>
          {data?.library.lastSend ? (
            <span className="text-muted-foreground text-[11px]">
              Last sent {new Date(data.library.lastSend.at).toLocaleString()}
              {data.library.lastSend.commitUrl ? (
                <>
                  {" "}
                  ·{" "}
                  <a className="underline" href={data.library.lastSend.commitUrl} target="_blank" rel="noreferrer">
                    the change
                  </a>
                </>
              ) : null}
            </span>
          ) : data?.library.lastImport ? (
            <span className="text-muted-foreground text-[11px]">Imported {new Date(data.library.lastImport.at).toLocaleString()}</span>
          ) : null}
        </div>
      </div>
      {error ? <p className="rounded-md border border-amber-400/30 bg-amber-400/10 px-4 py-2 text-sm text-amber-100" data-bouquets-error>{error}</p> : null}
      {note ? <p className="rounded-md border border-emerald-400/30 bg-emerald-400/10 px-4 py-2 text-sm text-emerald-100" data-bouquets-note>{note}</p> : null}

      <div className="flex items-center gap-1 border-b">
        {(["bouquets", "weeks"] as const).map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)} data-bouquets-tab={t} className={cn("-mb-px border-b-2 px-3 py-2 text-sm", tab === t ? "border-brand text-foreground" : "text-muted-foreground hover:text-foreground border-transparent")}>
            {t === "bouquets" ? `Bouquets${data ? ` (${data.bouquets.length})` : ""}` : `Weekly collections${data ? ` (${data.weeks.length})` : ""}`}
          </button>
        ))}
        {tab === "bouquets" && data ? (
          <span className="ml-auto flex flex-wrap gap-1" data-bouquet-filters>
            {(Object.keys(FILTERS) as Filter[]).map((f) => {
              const n = data.bouquets.filter(FILTERS[f].test).length;
              return (
                <button key={f} type="button" onClick={() => setFilter(f)} data-bouquet-filter={f} className={cn("rounded-full border px-2 py-0.5 text-[11px]", filter === f ? "border-brand text-foreground bg-brand/15" : "text-muted-foreground hover:text-foreground")}>
                  {FILTERS[f].label} {n}
                </button>
              );
            })}
          </span>
        ) : null}
        {tab === "bouquets" ? <input aria-label="Find a bouquet" placeholder="Find (name, meaning, flowers)" className={cn(field, "max-w-56")} value={query} onChange={(e) => setQuery(e.target.value)} /> : null}
      </div>

      {!data ? <p className="text-muted-foreground text-sm">Loading…</p> : null}
      {data && tab === "bouquets" ? (
        <>
          {data.library.styleRefs.length ? (
            <p className="text-muted-foreground -mt-2 text-xs" data-style-refs>
              House style: new bouquets are painted in the style of{" "}
              {data.library.styleRefs.map((s, i) => (
                <span key={s}>
                  {i ? " and " : ""}
                  <Link className="underline" href={`/bouquets/${s}`}>
                    {data.bouquets.find((b) => b.slug === s)?.name ?? s}
                  </Link>
                </span>
              ))}
              , with the ivory tissue and silk ribbon on charcoal.
            </p>
          ) : null}
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-4">
            <li>
              <button
                type="button"
                data-new-bouquet
                onClick={() => (setDropped(null), setCreating(true))}
                onDragOver={(e) => (e.preventDefault(), setDragOver(true))}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) {
                    setDropped(f);
                    setCreating(true);
                  }
                }}
                className={cn("hover:border-brand/60 hover:text-foreground text-muted-foreground flex size-full min-h-[260px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 text-center transition-colors", dragOver && "border-brand bg-brand/10 text-foreground")}
              >
                <span className="border-brand/50 text-brand flex size-12 items-center justify-center rounded-full border">
                  <Plus className="size-6" />
                </span>
                <span className="text-sm font-medium">New bouquet</span>
                <span className="text-xs">Drop a picture of a bouquet here, or click and describe the flowers</span>
              </button>
            </li>
            {shown.map((b) => (
              <BouquetTile key={b.slug} b={b} onView={() => setViewing(b.slug)} />
            ))}
          </ul>
          {data.removed.length ? (
            <details className="text-xs" data-removed-bouquets>
              <summary className="text-muted-foreground cursor-pointer">Removed bouquets ({data.removed.length})</summary>
              <ul className="mt-2 flex flex-col gap-1">
                {data.removed.map((r) => (
                  <li key={r.folder} className="flex items-center gap-2">
                    <span className="font-medium">{r.name}</span>
                    <span className="text-muted-foreground">removed {r.at ? new Date(r.at).toLocaleString() : ""}</span>
                    <Button size="sm" variant="ghost" onClick={() => void act("restore", { action: "restore", folder: r.folder })}>
                      <RotateCcw /> Restore
                    </Button>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </>
      ) : null}
      {viewing && data ? (() => {
        const list = shown.filter((b) => b.thumb);
        const items: ViewerItem[] = list.map((b) => ({ key: b.slug, src: bouquetFile(b.slug, bigOf(b)!, b.stamp), label: b.name, note: [b.meaning, b.status === "locked" ? `v${b.version} locked` : "draft"].filter(Boolean).join(" · "), action: { label: "Open the card", body: { slug: b.slug } } }));
        return <PictureViewer items={items} start={Math.max(0, list.findIndex((b) => b.slug === viewing))} onClose={() => setViewing(null)} onAction={(body) => router.push(`/bouquets/${String(body.slug)}`)} />;
      })() : null}
      {data && tab === "weeks" ? <WeeksPanel data={data} onData={setData} onError={setError} /> : null}

      <NewBouquetDialog open={creating} initialFile={dropped} key={`${creating}-${dropped?.name ?? ""}`} onClose={() => (setCreating(false), setDropped(null))} onCreated={(slug) => router.push(`/bouquets/${slug}`)} />
      <Dialog open={!!sending} onOpenChange={(o) => !o && setSending(null)}>
        <DialogContent className="max-w-lg" data-send-dialog>
          <DialogHeader>
            <DialogTitle>Send to website</DialogTitle>
            <DialogDescription>{sending?.summary}</DialogDescription>
          </DialogHeader>
          {sending ? (
            <div className="flex flex-col gap-2 text-sm">
              {sending.newBouquets.length ? <p><b>New:</b> {sending.newBouquets.join(", ")}</p> : null}
              {sending.changedBouquets.length ? <p><b>Changed:</b> {sending.changedBouquets.join(", ")}</p> : null}
              {sending.weeks.length ? <p><b>Weeks:</b> {sending.weeks.map(dayLabel).join(", ")}</p> : null}
              {sending.songs.length ? <p><b>Songs&apos; bouquets:</b> {sending.songs.join(", ")}</p> : null}
              {sending.notReady.length ? <p className="text-muted-foreground text-xs">Not sent until their three pictures are locked: {sending.notReady.join(", ")}.</p> : null}
              {sending.problems.length ? <p className="text-xs text-amber-200">{sending.problems.join("; ")}.</p> : null}
              {sending.status === "preview" ? (
                <div className="flex gap-2 pt-2">
                  <Button disabled={!!busy} onClick={() => void act("send", { action: "send" })} data-send-confirm>
                    <Globe /> {busy === "send" ? "Sending…" : "Send now"}
                  </Button>
                  <Button variant="ghost" onClick={() => setSending(null)}>
                    Not now
                  </Button>
                </div>
              ) : sending.commitUrl ? (
                <a className="text-brand underline" href={sending.commitUrl} target="_blank" rel="noreferrer">
                  See the change on GitHub
                </a>
              ) : null}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// The list's filters, with how many bouquets each holds (11 Dec 2026, Paul: "how do i know which one are created ?").
type Filter = "all" | "video" | "novideo" | "unsent" | "draft";
const hasVideo = (b: BouquetSummary) => b.has.opening || b.has.loop || b.has.heldClip;
const FILTERS: Record<Filter, { label: string; test: (b: BouquetSummary) => boolean }> = {
  all: { label: "All", test: () => true },
  video: { label: "With videos", test: hasVideo },
  novideo: { label: "No video yet", test: (b) => !hasVideo(b) },
  unsent: { label: "Not on the website yet", test: (b) => b.website === "unsent" },
  draft: { label: "Drafts", test: (b) => b.website === "not-ready" || !!b.draft },
};

// What a bouquet has beyond the website's three pictures, and whether the website has it.
function Badges({ b }: { b: BouquetSummary }) {
  const items = [
    { on: b.has.opening, icon: Film, label: "Opening video" },
    { on: b.has.loop, icon: Repeat, label: "Loop video" },
    { on: b.has.closeup, icon: ScanSearch, label: "Close-up picture" },
    { on: b.has.held, icon: UserRound, label: "Held by the bride (picture)" },
    { on: b.has.heldClip, icon: Clapperboard, label: "Held by the bride (video)" },
  ];
  return (
    <div className="flex items-center gap-1" data-bouquet-badges>
      {items.map(({ on, icon: Icon, label }) => (
        <span key={label} title={`${label}: ${on ? "made" : "not made yet"}`} className={cn("rounded p-0.5", on ? "bg-sky-400/15 text-sky-300" : "text-white/15")} data-has={on ? label : undefined}>
          <Icon className="size-3.5" />
        </span>
      ))}
      <span className="ml-auto">
        {b.website === "unsent" ? (
          <span className="rounded-full border border-amber-400/40 px-1.5 py-0.5 text-[10px] whitespace-nowrap text-amber-200" title="Locked here, not on the website yet: Send to website" data-website="unsent">
            Not on site
          </span>
        ) : b.website === "on" ? (
          <span className="text-muted-foreground flex items-center gap-0.5 text-[10px] whitespace-nowrap" title="The website has this version" data-website="on">
            <Globe className="size-3" /> On site
          </span>
        ) : null}
      </span>
    </div>
  );
}

// The big picture of a bouquet on the list: its open bouquet (the thumb's version folder), else the thumb.
const bigOf = (b: BouquetSummary) => (b.thumb && /(^|\/)thumb\.webp$/.test(b.thumb) ? b.thumb.replace(/thumb\.webp$/, "open_cut.webp") : b.thumb);

function BouquetTile({ b, onView }: { b: BouquetSummary; onView: () => void }) {
  return (
    <li className="group relative">
      {b.thumb ? (
        <button type="button" onClick={onView} title="See it big" className="absolute top-2 right-2 z-10 rounded-full bg-black/60 p-1.5 text-white opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100" data-view-big={b.slug}>
          <Expand className="size-3.5" />
        </button>
      ) : null}
      <Link href={`/bouquets/${b.slug}`} data-bouquet={b.slug} className="hover:border-brand/60 bg-card flex flex-col overflow-hidden rounded-xl border transition-colors">
        <div className={cn("relative aspect-[810/910] w-full", STAGE)}>
          {b.thumb ? (
            // eslint-disable-next-line @next/next/no-img-element -- the bouquet's own picture
            <img src={bouquetFile(b.slug, b.thumb, b.stamp)} alt="" className="size-full object-contain" />
          ) : (
            <span className="text-muted-foreground flex size-full items-center justify-center text-xs">No picture yet</span>
          )}
          <span className="absolute top-2 left-2 flex gap-1">
            {b.featured ? (
              <span title="Featured: painted with Nano Banana Pro, can lead a week" className="rounded-full bg-black/60 p-1 text-amber-300">
                <Star className="size-3 fill-current" />
              </span>
            ) : null}
            {b.favourite ? (
              <span title="A returning favourite" className="rounded-full bg-black/60 p-1 text-pink-300">
                <Heart className="size-3 fill-current" />
              </span>
            ) : null}
          </span>
          {b.running ? <span className="absolute right-2 bottom-2 rounded-full bg-black/70 px-2 py-0.5 text-[10px] text-white">Making…</span> : null}
        </div>
        <div className="flex flex-col gap-1 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-sm font-medium">{b.name}</span>
            <StatusChip status={b.status} version={b.version} />
          </div>
          <Badges b={b} />
          <div className="text-muted-foreground flex items-center justify-between gap-2 text-[11px]">
            <span className="truncate">{b.meaning || "—"}</span>
            <span className="flex shrink-0 items-center gap-1">
              {b.draft ? <span>v{b.draft} draft</span> : null}
              {b.songs.length ? <span title={b.songs.map((s) => s.title).join(", ")}>♪ {b.songs.length}</span> : null}
              <span className="size-2.5 rounded-full border border-white/20" style={{ background: b.petal }} title={`Petal colour ${b.petal}`} />
            </span>
          </div>
        </div>
      </Link>
    </li>
  );
}

function NewBouquetDialog({ open, initialFile, onClose, onCreated }: { open: boolean; initialFile: File | null; onClose: () => void; onCreated: (slug: string) => void }) {
  const [file, setFile] = useState<File | null>(initialFile);
  const [name, setName] = useState(initialFile ? initialFile.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ") : "");
  const [meaning, setMeaning] = useState("");
  const [flowers, setFlowers] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  const input = useRef<HTMLInputElement>(null);
  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.set("name", name);
      form.set("meaning", meaning);
      form.set("flowers", flowers);
      if (file) form.set("file", file);
      const r = await call<{ created: string }>("/api/bouquets", { method: "POST", body: form });
      onCreated(r.created);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg" data-new-bouquet-dialog>
        <DialogHeader>
          <DialogTitle>New bouquet</DialogTitle>
          <DialogDescription>A picture of a real bouquet you love, or just the flowers in words. The app paints it in your house style.</DialogDescription>
        </DialogHeader>
        <div className="flex gap-3">
          <button type="button" onClick={() => input.current?.click()} className={cn("flex aspect-[810/910] w-36 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed text-xs", STAGE)}>
            {/* eslint-disable-next-line @next/next/no-img-element -- the chosen picture */}
            {preview ? <img src={preview} alt="" className="size-full object-cover" /> : <span className="text-muted-foreground px-2 text-center">Picture (optional)</span>}
          </button>
          <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <div className="flex flex-1 flex-col gap-2">
            <input autoFocus aria-label="Name" placeholder="Name (e.g. Winter blue)" className={field} value={name} onChange={(e) => setName(e.target.value)} />
            <input aria-label="Meaning" placeholder="Meaning (e.g. Calm)" className={field} value={meaning} onChange={(e) => setMeaning(e.target.value)} />
            <textarea aria-label="Flowers" placeholder="The flowers (e.g. pale blue hydrangea, white roses and silver eucalyptus)" className={cn(field, "min-h-20")} value={flowers} onChange={(e) => setFlowers(e.target.value)} />
          </div>
        </div>
        {error ? <p className="text-sm text-red-300">{error}</p> : null}
        <div className="flex gap-2">
          <Button disabled={busy || !name.trim() || (!file && !flowers.trim())} onClick={() => void create()} data-create-bouquet>
            Create
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------- weekly collections

const RULES = "The first is the week's featured bouquet; the first three fill the top row on a phone, so the second and third look clearly different from it. Two or three returning favourites, friendship, tenderness and joy still there, and at least five changes from last week.";

function WeeksPanel({ data, onData, onError }: { data: BouquetsPage; onData: (d: BouquetsPage) => void; onError: (e: string | null) => void }) {
  const [editing, setEditing] = useState<Week | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const bySlug = useMemo(() => new Map(data.bouquets.map((b) => [b.slug, b])), [data]);
  const today = new Date().toISOString().slice(0, 10);
  const suggest = async (week: string, base?: Week) => {
    setBusy(true);
    onError(null);
    try {
      const { suggestion } = await call<{ suggestion: { bouquets: string[]; name: string; story: string; notes: string[] } }>("/api/bouquets", post({ action: "week-suggest", week }));
      setEditing({ week, approved: base?.approved ?? false, name: base?.name || suggestion.name, story: base?.story || suggestion.story, bouquets: suggestion.bouquets });
      setNotes(suggestion.notes);
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const save = async (w: Week) => {
    setBusy(true);
    onError(null);
    try {
      onData(await call<BouquetsPage>("/api/bouquets", post({ action: "week-save", week: w })));
      setEditing(null);
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (week: string) => {
    try {
      onData(await call<BouquetsPage>("/api/bouquets", post({ action: "week-remove", week })));
      setEditing(null);
    } catch (e) {
      onError((e as Error).message);
    }
  };
  const previousOf = (week: string) => [...data.weeks].reverse().find((w) => w.week < week)?.bouquets ?? [];

  return (
    <div className="flex flex-col gap-4" data-weeks-panel>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground max-w-3xl text-xs">
          Ten bouquets a week on every song&apos;s love card, &quot;Fresh selection every Monday&quot;. {RULES} The website picks the week by the visitor&apos;s own date; only approved weeks go out.
        </p>
        <Button size="sm" disabled={busy} onClick={() => void suggest(data.nextWeek)} data-week-plan>
          <Wand2 /> Plan {dayLabel(data.nextWeek)}
        </Button>
      </div>
      {editing ? <WeekEditor week={editing} notes={notes} previous={previousOf(editing.week)} bouquets={data.bouquets} busy={busy} onChange={setEditing} onSave={(w) => void save(w)} onCancel={() => setEditing(null)} onSuggest={() => void suggest(editing.week, editing)} onRemove={data.weeks.some((w) => w.week === editing.week) ? () => void remove(editing.week) : null} /> : null}
      <ul className="flex flex-col gap-3">
        {data.weeks.map((w) => {
          const live = w.week <= today && today < new Date(new Date(`${w.week}T12:00:00Z`).getTime() + 7 * 86400000).toISOString().slice(0, 10);
          return (
            <li key={w.week} data-week={w.week} className={cn("bg-card flex flex-col gap-2 rounded-xl border p-3", live && "border-brand/60")}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium">{dayLabel(w.week)}</span>
                <span className="text-sm">· {w.name || "Unnamed"}</span>
                {live ? <span className="bg-brand/20 text-brand rounded-full px-2 py-0.5 text-[10px]">This week</span> : null}
                <span className={cn("rounded-full border px-2 py-0.5 text-[10px]", w.approved ? "border-emerald-400/40 text-emerald-300" : "text-muted-foreground")}>{w.approved ? "Approved" : "Not approved"}</span>
                <span className={cn("text-[11px]", w.changes < 5 ? "text-amber-300" : "text-muted-foreground")}>{w.changes} new from last week</span>
                <Link href={`/bouquets/picker?week=${w.week}`} className="text-muted-foreground hover:text-foreground ml-auto flex items-center gap-1 text-xs" data-week-preview={w.week} title="This collection in the website's real flowers picker">
                  <Eye className="size-3.5" /> Preview in the picker
                </Link>
                <Button size="sm" variant="ghost" onClick={() => (setNotes([]), setEditing({ ...w }))} data-week-edit={w.week}>
                  Edit
                </Button>
              </div>
              {w.story ? <p className="text-muted-foreground text-xs">{w.story}</p> : null}
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {w.bouquets.map((s, i) => {
                  const b = bySlug.get(s);
                  return (
                    <Link key={s} href={`/bouquets/${s}`} title={b ? `${b.name} · ${b.meaning}` : `${s} (not here)`} className={cn("relative shrink-0 overflow-hidden rounded-md border", STAGE, i === 0 ? "w-24 border-amber-300/60" : i < 3 ? "w-20" : "w-16")}>
                      {b?.thumb ? (
                        // eslint-disable-next-line @next/next/no-img-element -- a bouquet's thumb
                        <img src={bouquetFile(s, b.thumb, b.stamp)} alt="" className="aspect-[810/910] w-full object-contain" />
                      ) : (
                        <span className="flex aspect-[810/910] items-center justify-center p-1 text-center text-[9px] text-red-300">{s}</span>
                      )}
                      <span className="block truncate bg-black/50 px-1 text-[9px]">{b?.name ?? s}</span>
                    </Link>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function WeekEditor({ week, notes, previous, bouquets, busy, onChange, onSave, onCancel, onSuggest, onRemove }: { week: Week; notes: string[]; previous: string[]; bouquets: BouquetSummary[]; busy: boolean; onChange: (w: Week) => void; onSave: (w: Week) => void; onCancel: () => void; onSuggest: () => void; onRemove: (() => void) | null }) {
  const bySlug = new Map(bouquets.map((b) => [b.slug, b]));
  const [adding, setAdding] = useState("");
  const move = (i: number, d: number) => {
    const list = [...week.bouquets];
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    onChange({ ...week, bouquets: list });
  };
  const changes = weekChanges(week.bouquets, previous);
  return (
    <div className="bg-card border-brand/50 flex flex-col gap-3 rounded-xl border p-4" data-week-editor>
      <div className="flex flex-wrap items-center gap-2">
        <input type="date" aria-label="Monday" className={cn(field, "w-40")} value={week.week} onChange={(e) => onChange({ ...week, week: e.target.value })} />
        <input aria-label="Name" placeholder="Name (e.g. Winter Light)" className={cn(field, "max-w-56")} value={week.name} onChange={(e) => onChange({ ...week, name: e.target.value })} />
        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" checked={week.approved} onChange={(e) => onChange({ ...week, approved: e.target.checked })} /> Approved
        </label>
        <Button size="sm" variant="secondary" disabled={busy} onClick={onSuggest} data-week-suggest>
          <Sparkles /> Suggest
        </Button>
      </div>
      <input aria-label="One line about it" placeholder="One line about it" className={field} value={week.story} onChange={(e) => onChange({ ...week, story: e.target.value })} />
      <p className={cn("text-xs", changes < 5 && previous.length ? "text-amber-300" : "text-muted-foreground")}>
        {week.bouquets.length} of 10 · {changes} new from last week{changes < 5 && previous.length ? " (five or more keeps it fresh)" : ""}
      </p>
      {notes.length ? <p className="text-xs text-amber-200">{notes.join(" ")}</p> : null}
      <ol className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2">
        {week.bouquets.map((s, i) => {
          const b = bySlug.get(s);
          return (
            <li key={s} className={cn("flex items-center gap-2 rounded-lg border p-1.5", i === 0 && "border-amber-300/60", i > 0 && i < 3 && "border-white/30")} data-week-item={s}>
              <span className={cn("w-12 shrink-0 overflow-hidden rounded", STAGE)}>
                {/* eslint-disable-next-line @next/next/no-img-element -- a bouquet's thumb */}
                {b?.thumb ? <img src={bouquetFile(s, b.thumb, b.stamp)} alt="" className="aspect-[810/910] w-full object-contain" /> : null}
              </span>
              <span className="min-w-0 flex-1 text-xs">
                <span className="block truncate font-medium">{b?.name ?? s}</span>
                <span className="text-muted-foreground block truncate">{i === 0 ? "Featured" : i < 3 ? "Top row" : b?.meaning}</span>
                {!previous.includes(s) && previous.length ? <span className="text-[10px] text-emerald-300">new</span> : null}
              </span>
              <span className="flex flex-col">
                <button type="button" aria-label="Earlier" onClick={() => move(i, -1)} className="text-muted-foreground hover:text-foreground">
                  <ArrowUp className="size-3" />
                </button>
                <button type="button" aria-label="Later" onClick={() => move(i, 1)} className="text-muted-foreground hover:text-foreground">
                  <ArrowDown className="size-3" />
                </button>
              </span>
              <button type="button" aria-label="Take out" onClick={() => onChange({ ...week, bouquets: week.bouquets.filter((x) => x !== s) })} className="text-muted-foreground hover:text-foreground">
                <X className="size-3.5" />
              </button>
            </li>
          );
        })}
      </ol>
      {week.bouquets.length < 10 ? (
        <div className="flex items-center gap-2">
          <select aria-label="Add a bouquet" className={cn(field, "max-w-72")} value={adding} onChange={(e) => setAdding(e.target.value)}>
            <option value="">Add a bouquet…</option>
            {bouquets
              .filter((b) => b.webReady && !week.bouquets.includes(b.slug))
              .map((b) => (
                <option key={b.slug} value={b.slug}>
                  {b.name} · {b.meaning}
                </option>
              ))}
          </select>
          <Button size="sm" variant="secondary" disabled={!adding} onClick={() => (onChange({ ...week, bouquets: [...week.bouquets, adding] }), setAdding(""))}>
            Add
          </Button>
        </div>
      ) : null}
      <div className="flex gap-2">
        <Button size="sm" disabled={busy} onClick={() => onSave(week)} data-week-save>
          Save week
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        {onRemove ? (
          <Button size="sm" variant="ghost" className="ml-auto text-red-300" onClick={onRemove}>
            <Trash2 /> Remove week
          </Button>
        ) : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- one bouquet

const MODEL_LABEL: Record<ModelChoice, string> = { auto: "Automatic", pro: "Nano Banana Pro", flash: "Nano Banana 2", both: "Compare both" };

const modelName = (t: { model: string; label?: string }) => (t.model === "pro" ? "Nano Banana Pro" : t.model === "flash" ? "Nano Banana 2" : t.model === "website" ? "From the website" : t.model === "own" ? (t.label ?? "Own picture") : t.model);

export function BouquetPage({ slug }: { slug: string }) {
  const router = useRouter();
  const [d, setD] = useState<BouquetDetailData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [viewN, setViewN] = useState<number | null>(null);
  const [model, setModel] = useState<ModelChoice>("auto");
  const [heldBy, setHeldBy] = useState<string>("");
  const [cap, setCap] = useState(3);
  const [busy, setBusy] = useState<string | null>(null);
  const [stamp, setStamp] = useState(0);
  const [viewer, setViewer] = useState<{ key: string; split: boolean } | null>(null);
  const [videoModel, setVideoModel] = useState<VideoModelId>("kling");
  // The Opening through the half-open picture (2 steps) or straight from wrapped to open (1).
  const [openSteps, setOpenSteps] = useState<1 | 2>(2);
  const [openStyle, setOpenStyle] = useState<OpeningStyle>("fall");
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const refInput = useRef<HTMLInputElement>(null);
  const compareInput = useRef<HTMLInputElement>(null);

  const load = useCallback(() => call<BouquetDetailData>(`/api/bouquets/${slug}${viewN ? `?v=${viewN}` : ""}`).then((x) => (setD(x), setStamp(Date.now()))).catch((e: Error) => setError(e.message)), [slug, viewN]);
  useEffect(() => {
    void load();
  }, [load]);
  const running = d?.job?.status === "running";
  const clipsRunning = (d?.clipJobs ?? []).some((j) => j.status === "running");
  useEffect(() => {
    if (!running && !clipsRunning) return;
    const t = setInterval(load, 1500);
    return () => clearInterval(t);
  }, [running, clipsRunning, load]);

  const act = async (what: string, body: Record<string, unknown>) => {
    setBusy(what);
    setError(null);
    try {
      if (body.action === "remove") {
        await call(`/api/bouquets/${slug}`, post(body));
        router.push("/bouquets");
        return;
      }
      setD(await call<BouquetDetailData>(`/api/bouquets/${slug}`, post(body)));
      setViewN(null);
      setStamp(Date.now());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const patch = async (body: Record<string, unknown>) => {
    setError(null);
    try {
      setD(await call<BouquetDetailData>(`/api/bouquets/${slug}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const setStyleRef = async (on: boolean) => {
    if (!d) return;
    const list = on ? [...d.styleRefs.filter((s) => s !== slug), slug].slice(-2) : d.styleRefs.filter((s) => s !== slug);
    try {
      await call("/api/bouquets", post({ action: "style", slugs: list }));
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const replaceReference = async (f: File) => {
    const form = new FormData();
    form.set("file", f);
    try {
      setD(await call<BouquetDetailData>(`/api/bouquets/${slug}`, { method: "POST", body: form }));
      setStamp(Date.now());
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const addCompare = async (files: FileList) => {
    const form = new FormData();
    form.set("compare", "1");
    for (const f of Array.from(files)) form.append("file", f);
    setBusy("compare");
    try {
      setD(await call<BouquetDetailData>(`/api/bouquets/${slug}`, { method: "POST", body: form }));
      setStamp(Date.now());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  if (!d) return <div className="p-6 text-sm">{error ? <p className="text-red-300">{error}</p> : "Loading…"}</div>;
  const v = d.versions.find((x) => x.n === d.shownVersion)!;
  const newest = d.versions[d.versions.length - 1];
  const editable = v.n === newest.n && v.status === "draft";
  const cost = (views: ViewId[]) => estimate(views, model, d.featured);
  const make = (views: ViewId[]) => void act("make", { action: "make", views, model, cap, heldBy: views.includes("held") ? held : null });
  const hasOpen = !!d.viewFiles.open;
  const held = heldBy || d.heldBy || d.characters[0]?.id || ""; // the last one used, else the first locked character
  const job = d.job;
  // Every picture of this version, for the big viewer: each view's picture in use and its tries, then the pictures to
  // compare, then the one it was made from.
  const items: ViewerItem[] = [];
  for (const x of VIEWS) {
    const f = d.viewFiles[x.id];
    const sharp = d.sharp[x.id as keyof typeof d.sharp];
    if (f) items.push({ key: `c-${x.id}`, src: bouquetFile(slug, sharp ?? f.rel, stamp), label: `${x.label} · in use${sharp ? " (sharp copy, 1620 × 1820)" : ""}`, note: f.cut ? (sharp ? "The copy for sharp phone screens" : "Cut out for the website (810 × 910)") : undefined });
    for (const t of v.tries.filter((y) => y.view === x.id && y.file !== f?.rel.split("/").pop()))
      items.push({
        key: `t-${x.id}-${t.k}`,
        src: bouquetFile(slug, `v${v.n}/${t.file}`, stamp),
        label: `${x.label} · ${modelName(t)} · try ${t.k}${t.k === v.chosen[x.id] ? " (in use)" : ""}`,
        note: new Date(t.at).toLocaleString(),
        action: (editable || (v.n === newest.n && (x.id === "held" || x.id === "closeup"))) && !running && t.k !== v.chosen[x.id] ? { label: "Use this one", body: { action: "choose", view: x.id, k: t.k } } : undefined,
      });
  }
  for (const c of v.clips ?? [])
    items.push({
      key: `v-${c.kind}-${c.k}`,
      src: bouquetFile(slug, `v${v.n}/${c.file}`, stamp),
      poster: bouquetFile(slug, `v${v.n}/${c.poster}`, stamp),
      video: true,
      label: `${CLIPS.find((x) => x.id === c.kind)!.label} video · ${VIDEO_MODELS[c.model]?.label ?? c.model} · take ${c.k}${v.chosenClips?.[c.kind] === c.k ? " (in use)" : ""}`,
      note: `${c.seconds} s · ${new Date(c.at).toLocaleString()}`,
      action: v.chosenClips?.[c.kind] !== c.k && !running ? { label: "Use this one", body: { action: "choose-clip", n: v.n, kind: c.kind, k: c.k } } : undefined,
    });
  for (const c of d.compare)
    items.push({
      key: `p-${c.file}`,
      src: bouquetFile(slug, c.file, stamp),
      label: c.label,
      note: "Picture to compare (not sent to the website)",
      action: editable && !running ? { label: "Use as the open bouquet", body: { action: "use-compare", file: c.file, view: "open" } } : undefined,
    });
  if (d.reference) items.push({ key: "ref", src: bouquetFile(slug, d.reference, stamp), label: "Made from" });
  const viewAt = (key: string, split = false) => setViewer({ key, split });

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 p-6" data-bouquet-page={slug}>
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/bouquets" className="text-muted-foreground hover:text-foreground flex items-center gap-1 text-sm">
          <ArrowLeft className="size-4" /> Bouquets
        </Link>
        <h1 className="font-display text-xl">{d.name}</h1>
        <StatusChip status={v.status} version={v.n} />
        {d.versions.length > 1 ? (
          <span className="flex gap-1 text-xs">
            {d.versions.map((x) => (
              <button key={x.n} type="button" onClick={() => setViewN(x.n === newest.n ? null : x.n)} className={cn("rounded border px-1.5", x.n === v.n ? "border-brand text-foreground" : "text-muted-foreground")}>
                v{x.n}
              </button>
            ))}
          </span>
        ) : null}
        <span className="ml-auto flex gap-2">
          {d.viewFiles.open && d.viewFiles.half && d.viewFiles.closed ? (
            Object.keys(d.sharp).length === 3 ? (
              <span className="flex items-center gap-1 text-xs text-emerald-300" title="Sharp copies (1620 × 1820) for high-resolution phone screens" data-sharp="yes">
                <Sparkles className="size-3.5" /> Sharp
              </span>
            ) : (
              <Button size="sm" variant="ghost" disabled={!!busy || running} onClick={() => void act("sharpen", { action: "sharpen" })} title="Upscale and cut out the three website pictures again: a 1620 × 1820 copy for sharp phone screens, and a crisper 810 × 910 one. The look does not change." data-make-sharp>
                <Sparkles /> Sharp copies · {money(SHARPEN_USD)}
              </Button>
            )
          ) : null}
          <Button size="sm" variant="secondary" asChild>
            <Link href={`/bouquets/${slug}/card`} data-preview-card>
              <Eye /> Preview on card
            </Link>
          </Button>
          {v.n === newest.n && v.status === "draft" ? (
            <Button size="sm" disabled={!!busy || running || d.lockProblems.length > 0} onClick={() => void act("lock", { action: "lock" })} title={d.lockProblems.join(", ")} data-bouquet-lock>
              <Lock /> Lock v{v.n}
            </Button>
          ) : v.n === newest.n ? (
            <Button size="sm" variant="secondary" disabled={!!busy || running} onClick={() => void act("new", { action: "new-version" })} data-bouquet-new-version>
              <Plus /> New version
            </Button>
          ) : null}
          <Button size="sm" variant="ghost" disabled={!!busy || running} onClick={() => void act("remove", { action: "remove" })}>
            <Trash2 /> Remove
          </Button>
        </span>
      </div>
      {error ? <p className="rounded-md border border-amber-400/30 bg-amber-400/10 px-4 py-2 text-sm text-amber-100" data-bouquet-error>{error}</p> : null}
      {job ? (
        <p data-bouquet-job={job.status} className={cn("rounded-md border px-4 py-2 text-sm", job.status === "running" ? "border-sky-400/30 bg-sky-400/10" : job.status === "done" ? "border-emerald-400/30 bg-emerald-400/10" : "border-red-400/30 bg-red-400/10")}>
          {job.status === "running" ? `Making ${job.label}: ${job.current}…` : job.status === "done" ? `Made ${job.label}` : `${job.label}: ${job.error ?? job.status}`}
          {job.usd ? ` · ${money(job.usd)} spent` : ""}
        </p>
      ) : null}
      {(d.clipJobs ?? []).filter((j) => j.status === "running" || (j.status === "failed" && !j.cleared)).map((j) => (
        <p key={j.id} data-clip-job={j.status} className={cn("rounded-md border px-4 py-2 text-sm", j.status === "running" ? "border-sky-400/30 bg-sky-400/10" : "border-red-400/30 bg-red-400/10")}>
          {j.status === "running" ? `Making the ${j.label}: ${j.current}… You can leave this page: it shows in Tasks.` : `${j.label}: ${j.error ?? j.status}`}
        </p>
      ))}

      <div className="grid gap-6 md:grid-cols-[280px_1fr]">
        {/* The card's words and choices */}
        <div className="flex flex-col gap-3 text-sm" data-bouquet-fields>
          <label className="flex flex-col gap-1">
            <span className="text-muted-foreground text-xs">Name</span>
            <input className={field} defaultValue={d.name} key={`n${d.name}`} onBlur={(e) => e.target.value !== d.name && void patch({ name: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-muted-foreground text-xs">Meaning (shown under the name)</span>
            <input className={field} defaultValue={d.meaning} key={`m${d.meaning}`} onBlur={(e) => e.target.value !== d.meaning && void patch({ meaning: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-muted-foreground text-xs">The flowers (what the app paints)</span>
            <textarea className={cn(field, "min-h-24")} defaultValue={d.flowers} key={`f${d.flowers}`} onBlur={(e) => e.target.value !== d.flowers && void patch({ flowers: e.target.value })} />
          </label>
          <div className="flex gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-muted-foreground text-xs">Petal colour</span>
              <input type="color" className="h-8 w-14 rounded border bg-transparent" defaultValue={d.petal} key={`p${d.petal}`} onBlur={(e) => e.target.value !== d.petal && void patch({ petal: e.target.value })} />
            </label>
            <label className="flex flex-1 flex-col gap-1">
              <span className="text-muted-foreground text-xs">Season</span>
              <select className={field} value={d.season} onChange={(e) => void patch({ season: e.target.value })}>
                {SEASONS.map((s) => (
                  <option key={s} value={s}>
                    {SEASON_LABEL[s]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {[
            ["featured", "Featured", "Painted with Nano Banana Pro; can lead a week"],
            ["favourite", "Returning favourite", "Two or three come back every week"],
            ["active", "In the website's default set", "Shown in a week without an approved collection"],
          ].map(([k, label, hint]) => (
            <label key={k} className="flex items-start gap-2">
              <input type="checkbox" className="mt-1" checked={!!d[k as "featured"]} onChange={(e) => void patch({ [k]: e.target.checked })} data-bouquet-flag={k} />
              <span>
                {label}
                <span className="text-muted-foreground block text-xs">{hint}</span>
              </span>
            </label>
          ))}
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1" checked={d.styleRefs.includes(slug)} onChange={(e) => void setStyleRef(e.target.checked)} />
            <span>
              House style reference
              <span className="text-muted-foreground block text-xs">New bouquets are painted in its style (two at most)</span>
            </span>
          </label>
          <div className="flex flex-col gap-1">
            <span className="text-muted-foreground text-xs">Made from</span>
            <div className="flex items-center gap-2">
              {d.reference ? (
                // eslint-disable-next-line @next/next/no-img-element -- the reference picture
                <img src={bouquetFile(slug, d.reference, stamp)} alt="" className="h-20 w-16 rounded object-cover" />
              ) : (
                <span className="text-muted-foreground text-xs">{d.source === "website" ? "Imported from the website" : "The flowers in words"}</span>
              )}
              <Button size="sm" variant="ghost" onClick={() => refInput.current?.click()}>
                <Upload /> {d.reference ? "Replace" : "Add a picture"}
              </Button>
              <input ref={refInput} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && void replaceReference(e.target.files[0])} />
            </div>
          </div>
          {d.songs.length ? (
            <p className="text-muted-foreground text-xs">
              On the love card of{" "}
              {d.songs.map((s, i) => (
                <span key={s.id}>
                  {i ? ", " : ""}
                  <Link className="underline" href={`/songs/${s.id}?tab=assets`}>
                    {s.title}
                  </Link>
                </span>
              ))}
            </p>
          ) : null}
          {d.stats?.sends || d.stats?.previews ? <p className="text-muted-foreground text-xs">Sent {d.stats.sends ?? 0} times, previewed {d.stats.previews ?? 0}</p> : null}
        </div>

        {/* The pack */}
        <div className="flex flex-col gap-4">
          {editable ? (
            <div className="bg-card flex flex-wrap items-center gap-2 rounded-xl border p-3 text-sm" data-bouquet-make>
              <select aria-label="Model" className={cn(field, "w-auto")} value={model} onChange={(e) => setModel(e.target.value as ModelChoice)}>
                {(Object.keys(MODEL_LABEL) as ModelChoice[]).map((m) => (
                  <option key={m} value={m}>
                    {m === "auto" ? `Automatic (${d.featured ? "Pro, featured" : "Nano Banana 2"})` : MODEL_LABEL[m]}
                  </option>
                ))}
              </select>
              <Button size="sm" disabled={!!busy || running || !d.keyReady} onClick={() => make(["open", "half", "closed"])} data-make-pack>
                <Wand2 /> Make pack · {money(cost(["open", "half", "closed"]).usd)}
              </Button>
              <label className="text-muted-foreground ml-auto flex items-center gap-1 text-xs">
                Cap $
                <input type="number" min={0.5} step={0.5} className={cn(field, "w-16")} value={cap} onChange={(e) => setCap(Number(e.target.value))} />
              </label>
              {!d.keyReady ? <p className="w-full text-xs text-amber-200">Add WAVESPEED_API_KEY to D:\videomaker\.env to paint bouquets.</p> : null}
              <p className="text-muted-foreground w-full text-xs">
                The open bouquet is painted first, then the half-open and wrapped ones from it, and the three are cut out for the website. {model === "both" ? "Compare both paints each picture with both models: pick the one you prefer under it." : ""}
              </p>
            </div>
          ) : null}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5" data-bouquet-pack>
            {VIEWS.map((x) => {
              const f = d.viewFiles[x.id];
              const tries = v.tries.filter((t) => t.view === x.id);
              const chosen = v.chosen[x.id];
              const reels = x.id === "closeup" || x.id === "held";
              const canMake = editable || (reels && v.n === newest.n); // the Reels pictures are not part of Lock
              return (
                <div key={x.id} className="flex flex-col gap-1.5" data-view={x.id}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">{x.label}</span>
                    <span className="text-muted-foreground">{reels ? "Reels" : "Website"}</span>
                  </div>
                  <div className={cn("relative overflow-hidden rounded-lg border", STAGE, x.id === "held" ? "aspect-[9/16]" : x.id === "closeup" ? "aspect-square" : "aspect-[810/910]")}>
                    {f ? (
                      <button type="button" className="size-full cursor-zoom-in" onClick={() => viewAt(`c-${x.id}`)} title="See it big" data-view-big={x.id}>
                        {/* eslint-disable-next-line @next/next/no-img-element -- the chosen picture */}
                        <img src={bouquetFile(slug, f.rel, stamp)} alt="" className={cn("size-full", f.cut ? "object-contain" : "object-cover")} />
                      </button>
                    ) : canMake ? (
                      <button type="button" className="text-muted-foreground hover:text-foreground flex size-full flex-col items-center justify-center gap-1 p-2 text-center text-[11px]" onClick={() => document.querySelector<HTMLElement>(`[data-view="${x.id}"] select, [data-view="${x.id}"] [data-make-view]`)?.focus()} data-empty-view={x.id}>
                        {x.hint}
                        <span className="underline">{x.id === "held" ? "Choose who holds it below" : "Make it below"}</span>
                      </button>
                    ) : (
                      <span className="text-muted-foreground flex size-full items-center justify-center p-2 text-center text-[11px]">{x.hint}</span>
                    )}
                  </div>
                  {tries.length > 1 ? (
                    <div className="flex flex-wrap gap-1" data-tries={x.id}>
                      {tries.map((t) => (
                        <button
                          key={t.k}
                          type="button"
                          onClick={() => viewAt(t.k === chosen ? `c-${x.id}` : `t-${x.id}-${t.k}`)}
                          title={`${modelName(t)}, ${new Date(t.at).toLocaleString()}${t.k === chosen ? " (in use)" : ""}: see it big${editable && t.k !== chosen ? " and use it" : ""}`}
                          className={cn("relative w-12 cursor-zoom-in overflow-hidden rounded border", STAGE, t.k === chosen ? "border-brand ring-brand ring-1" : "opacity-70 hover:opacity-100")}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element -- a try */}
                          <img src={bouquetFile(slug, `v${v.n}/${t.file}`, stamp)} alt="" className="aspect-square w-full object-cover" />
                          <span className="absolute right-0 bottom-0 bg-black/70 px-0.5 text-[8px]">{t.model === "pro" ? "Pro" : t.model === "flash" ? "NB2" : t.model === "own" ? "Own" : ""}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                  {canMake ? (
                    x.id === "held" ? (
                      <div className="flex flex-col gap-1">
                        <select aria-label="Held by" className={cn(field, "py-1 text-xs")} value={held} onChange={(e) => setHeldBy(e.target.value)} disabled={!d.characters.length}>
                          {d.characters.length ? null : <option value="">Lock a character first</option>}
                          {d.characters.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                        <Button size="sm" variant="secondary" disabled={!!busy || running || !hasOpen || !held || !d.keyReady} onClick={() => make(["held"])} data-make-view="held" title={!d.characters.length ? "Lock a character on the Characters page first: the bride holding the bouquet is one of your locked characters" : !hasOpen ? "Make the open bouquet first" : "A locked character holding this bouquet, for Reels (also on a locked version: it is not a website picture)"}>
                          {f ? "Again" : "Make"} · {money(cost(["held"]).usd)}
                        </Button>
                        {!d.characters.length ? (
                          <Link href="/characters" className="text-brand text-[11px] underline">
                            Lock a character first →
                          </Link>
                        ) : null}
                      </div>
                    ) : (
                      <Button size="sm" variant="secondary" disabled={!!busy || running || (x.id !== "open" && !hasOpen) || !d.keyReady} onClick={() => make([x.id])} data-make-view={x.id}>
                        {f ? "Again" : "Make"} · {money(cost([x.id]).usd)}
                      </Button>
                    )
                  ) : null}
                </div>
              );
            })}
          </div>
          {editable && d.lockProblems.length ? <p className="text-muted-foreground text-xs">Before Lock: {d.lockProblems.join(", ")}.</p> : null}
          <div className="bg-card flex flex-col gap-3 rounded-xl border p-3" data-bouquet-videos>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="flex items-center gap-1 font-medium">
                <Film className="size-4" /> Videos
              </span>
              <select aria-label="Video model" className={cn(field, "w-auto py-1 text-xs")} value={videoModel} onChange={(e) => setVideoModel(e.target.value as VideoModelId)}>
                {(Object.keys(VIDEO_MODELS) as VideoModelId[]).map((m) => (
                  <option key={m} value={m}>
                    {VIDEO_MODELS[m].label} · ${VIDEO_MODELS[m].usdPerSecond.toFixed(3)}/s
                  </option>
                ))}
              </select>
              {(() => {
                const all = CLIPS.filter((c) => (c.id === "held" ? !!d.viewFiles.held : c.id === "opening" ? !!d.viewFiles.closed && !!d.viewFiles.open : !!d.viewFiles.open)).map((c) => c.id);
                return all.length > 1 ? (
                  <Button size="sm" disabled={!!busy || !d.keyReady} onClick={() => void (async () => { for (const kind of all) await act("clip", { action: "clip", kind, model: videoModel, seconds: 5, cap, steps: kind === "opening" && d.viewFiles.half ? openSteps : 1, style: openStyle }); })()} data-make-all-clips title="All at the same time; each shows in Tasks">
                    <Clapperboard /> Make all {all.length} · {money(all.reduce((t, kind) => t + clipPlanCost(kind, videoModel, kind === "opening" && d.viewFiles.half ? openSteps : 1), 0))}
                  </Button>
                ) : null;
              })()}
              {v.removedClips?.length ? (
                <button type="button" className="text-muted-foreground hover:text-foreground text-xs underline underline-offset-2" disabled={!!busy} onClick={() => void act("clip", { action: "restore-clips", n: v.n })} data-restore-clips>
                  Restore {v.removedClips.length} removed video{v.removedClips.length > 1 ? "s" : ""}
                </button>
              ) : null}
              <span className="text-muted-foreground text-xs">They run at the same time; leave the page if you like. 5 s (Veo: 6 s), 720p, no sound (the song is the sound). Not part of Lock; not on the website until you say so.</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {CLIPS.map((c) => {
                const takes = (v.clips ?? []).filter((x) => x.kind === c.id);
                const inUse = takes.find((x) => x.k === v.chosenClips?.[c.id]);
                const making = (d.clipJobs ?? []).filter((j) => j.status === "running" && j.kind === c.id && j.n === v.n).length;
                const ready = c.id === "held" ? !!d.viewFiles.held : c.id === "opening" ? !!d.viewFiles.closed && !!d.viewFiles.open : !!d.viewFiles.open;
                return (
                  <div key={c.id} className="flex flex-col gap-1.5" data-clip={c.id}>
                    <span className="text-xs font-medium">{c.label}</span>
                    <div className={cn("relative overflow-hidden rounded-lg border", STAGE, c.id === "held" ? "aspect-[9/16] max-h-72" : "aspect-[810/910]")}>
                      {inUse ? (
                        <button type="button" className="size-full cursor-zoom-in" onClick={() => viewAt(`v-${c.id}-${inUse.k}`)} title="See it big" data-view-big={`clip-${c.id}`}>
                          <video src={bouquetFile(slug, `v${v.n}/${inUse.file}`, stamp)} poster={bouquetFile(slug, `v${v.n}/${inUse.poster}`, stamp)} muted loop autoPlay playsInline className="size-full object-contain" />
                        </button>
                      ) : (
                        <span className="text-muted-foreground flex size-full items-center justify-center p-2 text-center text-[11px]">{c.hint}</span>
                      )}
                      {making ? <span className="absolute inset-x-0 bottom-0 animate-pulse bg-sky-900/80 px-2 py-1 text-center text-[11px]" data-clip-making={c.id}>Making{making > 1 ? ` ${making}` : ""}… a few minutes</span> : null}
                    </div>
                    {inUse ? (
                      <button type="button" className="text-muted-foreground hover:text-foreground self-start text-[11px] underline underline-offset-2" disabled={!!busy} onClick={() => void act("clip", { action: "unuse-clip", n: v.n, kind: c.id })} title="The card goes back to its pictures (the cross-fade). The video is kept here, and you can use it again." data-unuse-clip={c.id}>
                        Don&apos;t use this video
                      </button>
                    ) : takes.length ? (
                      <button type="button" className="text-muted-foreground hover:text-foreground self-start text-[11px] underline underline-offset-2" disabled={!!busy} onClick={() => void act("clip", { action: "choose-clip", n: v.n, kind: c.id, k: takes[takes.length - 1].k })} title="Kept here; not used on the card" data-reuse-clip={c.id}>
                        Not used ({takes.length} kept) · use the newest again
                      </button>
                    ) : null}
                    {takes.length ? (
                      confirmRemove === c.id ? (
                        <span className="flex flex-wrap items-center gap-1 text-[11px]" data-remove-clips-confirm={c.id}>
                          Remove {takes.length === 1 ? "this video" : `all ${takes.length} ${c.label} videos`}? (kept aside in the bouquet&apos;s _removed folder)
                          <Button size="sm" variant="destructive" className="h-6 px-2 text-[11px]" disabled={!!busy} onClick={() => (setConfirmRemove(null), void act("clip", { action: "remove-clips", n: v.n, kind: c.id }))} data-remove-clips-yes={c.id}>
                            Remove
                          </Button>
                          <Button size="sm" variant="ghost" className="h-6 px-2 text-[11px]" onClick={() => setConfirmRemove(null)}>
                            Cancel
                          </Button>
                        </span>
                      ) : (
                        <button type="button" className="text-muted-foreground hover:text-destructive self-start text-[11px] underline underline-offset-2" disabled={!!busy || !!making} onClick={() => setConfirmRemove(c.id)} data-remove-clips={c.id}>
                          <Trash2 className="mr-0.5 inline size-3" />
                          Remove {takes.length === 1 ? "video" : `${takes.length} videos`}
                        </button>
                      )
                    ) : null}
                    {takes.length > 1 ? (
                      <div className="flex flex-wrap gap-1" data-clip-takes={c.id}>
                        {takes.map((t) => (
                          <button key={t.k} type="button" onClick={() => viewAt(`v-${c.id}-${t.k}`)} title={`${VIDEO_MODELS[t.model]?.label ?? t.model}${t.style ? `, ${OPENING_STYLES[t.style]?.label ?? t.style}` : ""}${t.steps === 2 ? ", through half-open" : ""}, take ${t.k}`} className={cn("relative w-12 cursor-zoom-in overflow-hidden rounded border", STAGE, t.k === inUse?.k ? "border-brand ring-brand ring-1" : "opacity-70 hover:opacity-100")}>
                            {/* eslint-disable-next-line @next/next/no-img-element -- a take's first frame */}
                            <img src={bouquetFile(slug, `v${v.n}/${t.poster}`, stamp)} alt="" className="aspect-square w-full object-cover" />
                            <span className="absolute right-0 bottom-0 bg-black/70 px-0.5 text-[8px]">{t.model === "kling" ? "Kling" : t.model === "seedance" ? "SD" : t.model === "veo" ? "Veo" : "SDF"}{t.style === "unfold" ? "·F" : ""}{t.steps === 2 ? "·½" : ""}</span>
                          </button>
                        ))}
                      </div>
                    ) : null}
                    {c.id === "opening" ? (
                      <select aria-label="How the paper leaves" className={cn(field, "py-1 text-[11px]")} value={openStyle} onChange={(e) => setOpenStyle(e.target.value as OpeningStyle)} data-opening-style>
                        {(Object.keys(OPENING_STYLES) as OpeningStyle[]).map((st) => (
                          <option key={st} value={st}>
                            {OPENING_STYLES[st].label}
                          </option>
                        ))}
                      </select>
                    ) : null}
                    {c.id === "opening" ? (
                      <label className="text-muted-foreground flex items-center gap-1.5 text-[11px]" title="The video passes through the half-open picture on its way (Kling: in one video; the others: two short videos joined), so the paper has a real in-between to follow">
                        <input type="checkbox" checked={openSteps === 2 && !!d.viewFiles.half} disabled={!d.viewFiles.half} onChange={(e) => setOpenSteps(e.target.checked ? 2 : 1)} data-opening-steps />
                        Through the half-open picture
                      </label>
                    ) : null}
                    <Button size="sm" variant="secondary" disabled={!!busy || !ready || !d.keyReady} onClick={() => void act("clip", { action: "clip", kind: c.id, model: videoModel, seconds: 5, cap, steps: c.id === "opening" && d.viewFiles.half ? openSteps : 1, style: openStyle })} title={ready ? c.hint : c.id === "opening" ? "Needs the wrapped and the open pictures" : c.id === "held" ? "Make Held by the bride first" : "Needs the open picture"} data-make-clip={c.id}>
                      <Clapperboard /> {inUse || making ? "Another" : "Make"} · {money(clipPlanCost(c.id, videoModel, c.id === "opening" && d.viewFiles.half ? openSteps : 1))}
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="bg-card flex flex-col gap-2 rounded-xl border p-3" data-bouquet-compare>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium">Compare</span>
              <span className="text-muted-foreground text-xs">Pictures from anywhere (other models, tests, your own), to look at side by side. Never sent to the website.</span>
              <span className="ml-auto flex gap-2">
                {items.length > 1 ? (
                  <Button size="sm" variant="secondary" onClick={() => viewAt(d.compare.length ? `p-${d.compare[0].file}` : items[0].key, true)} data-compare-side-by-side>
                    <Columns2 /> Side by side
                  </Button>
                ) : null}
                <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => compareInput.current?.click()} data-compare-add>
                  <ImagePlus /> {busy === "compare" ? "Adding…" : "Add pictures"}
                </Button>
                <input ref={compareInput} type="file" accept="image/*" multiple className="hidden" onChange={(e) => (e.target.files?.length ? void addCompare(e.target.files) : undefined, (e.target.value = ""))} />
              </span>
            </div>
            {d.compare.length ? (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6" data-compare-pictures>
                {d.compare.map((c) => (
                  <button key={c.file} type="button" onClick={() => viewAt(`p-${c.file}`)} className="flex cursor-zoom-in flex-col gap-1 text-left" title="See it big">
                    {/* eslint-disable-next-line @next/next/no-img-element -- a picture to compare */}
                    <img src={bouquetFile(slug, c.file, stamp)} alt="" className={cn("aspect-[810/910] w-full rounded border object-contain", STAGE)} loading="lazy" />
                    <span className="text-muted-foreground line-clamp-2 text-[11px]">{c.label}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          {!editable && v.status === "locked" ? <p className="text-muted-foreground text-xs">v{v.n} is locked: the website and your Reels use these pictures. New version to change them; nothing is lost.</p> : null}
        </div>
      </div>
      {viewer && items.length ? <PictureViewer items={items} start={Math.max(0, items.findIndex((i) => i.key === viewer.key))} split={viewer.split} onClose={() => setViewer(null)} onAction={(body) => (setViewer(null), void act(String(body.action), body))} /> : null}
    </div>
  );
}
