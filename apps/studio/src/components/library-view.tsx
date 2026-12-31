"use client";

import { ReelSyncButton } from "@/components/reel-sync";
import { LayoutGrid, List, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import type { RemovedSong, SongCard as Song } from "@lyric/video/library";
import type { RecentSend } from "@lyric/video/website-node";
import { chipState, SONG_FILTERS, songStatus, SONG_STATUS, type SongStatus, SONG_SORTS, songSummary, sortSongs, type SongFilter, type SongSort } from "@lyric/video/library-status";

import { NewSongDialog } from "@/components/new-song-dialog";
import { EpChecklistButton, PublishChecksProvider } from "@/components/publish-checks";
import { cardPlatforms, SongCard } from "@/components/song-card";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { rememberSongsView, type SongsView } from "@/lib/songs-view";
import { cn } from "@/lib/utils";

// The filters each song appears under ("Needs review", "Errors", ...), from its card's chips.
export const NO_EP = "\u0000none";
// The EP picker of the Library and Stories: every EP by name, or songs without one.
export function EpSelect({ eps, value, onChange }: { eps: string[]; value: string; onChange: (v: string) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} data-ep-filter aria-label="EP" className="bg-background text-foreground h-9 max-w-56 rounded-md border px-2 text-sm">
      <option value="">All EPs</option>
      {eps.map((e) => (
        <option key={e} value={e}>
          {e}
        </option>
      ))}
      <option value={NO_EP}>No EP</option>
    </select>
  );
}

const summaryOf = (s: Song) => songSummary(cardPlatforms(s).map((p) => chipState(p)));
const filtersOf = (s: Song) => summaryOf(s).filters;

const STATUS_STYLE: Record<SongStatus, string> = {
  rendering: "border-brand/40 bg-brand/10 text-brand animate-pulse",
  errors: "border-red-400/30 bg-red-400/10 text-red-300",
  review: "border-amber-400/30 bg-amber-400/10 text-amber-200",
  ready: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
  none: "border-border text-muted-foreground",
};
const DOT: Record<SongFilter, string> = { all: "bg-brand", none: "bg-muted-foreground", review: "bg-amber-300", errors: "bg-red-400", ready: "bg-emerald-300" };
const COLUMNS = "grid grid-cols-[minmax(0,1fr)_8.5rem] items-center gap-3 px-4 sm:grid-cols-[minmax(0,1fr)_8.5rem_6.5rem_4rem]";

export function LibraryView({ songs, artists, banner, removed = [], website = {}, sent = {}, stages = {}, view: firstView = { mode: "list", panel: true } }: { songs: Song[]; artists: string[]; banner?: React.ReactNode; removed?: RemovedSong[]; website?: Record<string, string | null>; sent?: Record<string, RecentSend>; stages?: Record<string, string | null>; view?: SongsView }) {
  const router = useRouter();
  // The list with the selected song beside it (31 Dec 2026, Jen's design, chosen by Paul), or the big cards as before.
  const [view, setViewNow] = useState(firstView);
  const setView = (v: SongsView) => {
    setViewNow(v);
    rememberSongsView(v);
  };
  const [picked, setPicked] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState<SongFilter>("all");
  const [sort, setSort] = useState<SongSort>("released"); // 12 Dec 2026, Paul: release date by default
  // EP filter (12 Dec 2026, Paul: "I need a search by EP or by song"): "" = every song, NO_EP = songs without an EP.
  const [ep, setEp] = useState("");
  const eps = useMemo(() => [...new Set(songs.map((s) => s.ep?.trim()).filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b)), [songs]);
  const counts = useMemo(() => {
    const out: Record<SongFilter, number> = { all: songs.length, none: 0, review: 0, errors: 0, ready: 0 };
    for (const s of songs) for (const f of filtersOf(s)) out[f] += 1;
    return out;
  }, [songs]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matching = songs.filter(
      (s) =>
        (!ep || (ep === NO_EP ? !s.ep?.trim() : s.ep?.trim() === ep)) &&
        (!q || [s.title, s.artist, s.ep ?? ""].some((t) => t.toLowerCase().includes(q))) &&
        (filter === "all" || filtersOf(s).includes(filter)),
    );
    return sortSongs(matching, sort);
  }, [songs, query, filter, sort, ep]);

  const list = view.mode === "list";
  const selected = shown.find((s) => s.id === picked) ?? shown[0];
  // A click shows the song beside the list; with the panel closed (or no room for it) it opens the song at once.
  const pick = (s: Song) => (view.panel && window.matchMedia("(min-width: 64rem)").matches ? setPicked(s.id) : router.push(`/songs/${s.id}`));

  return (
    <PublishChecksProvider>
    <div className="mx-auto flex w-full max-w-[1700px] flex-col gap-5 p-4 lg:p-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-brand text-xs font-semibold tracking-[0.14em] uppercase">Your catalogue</p>
          <h1 className="text-4xl leading-tight">Songs</h1>
          <p className="text-muted-foreground text-sm">
            {songs.length} song{songs.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <ReelSyncButton />
          <NewSongDialog artists={artists} onDone={setNotice} />
        </div>
      </div>

      {songs.length ? (
        <div className="grid grid-cols-2 gap-3 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none" role="group" aria-label="Show">
          {SONG_FILTERS.filter((f) => f.id !== "errors" || counts.errors || filter === "errors").map((f) => (
            <button
              key={f.id}
              type="button"
              data-filter={f.id}
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={cn("bg-card hover:border-brand/50 flex items-center justify-between rounded-xl border px-4 py-3 text-left transition-colors", filter === f.id && "border-brand")}
            >
              <span>
                <span className="text-muted-foreground block text-sm">{f.id === "all" ? "All songs" : f.label}</span>
                <span className="block text-2xl font-semibold tabular-nums">{counts[f.id]}</span>
              </span>
              <span aria-hidden className={cn("size-2 rounded-full", DOT[f.id])} />
            </button>
          ))}
        </div>
      ) : null}

      {banner}
      {notice ? (
        <p role="status" className="border-brand/30 bg-brand/10 text-accent-foreground rounded-md border px-4 py-2 text-sm">
          {notice}
        </p>
      ) : null}

      <div className={cn("grid items-start gap-4", list && view.panel && selected && "lg:grid-cols-[minmax(0,1fr)_310px]")}>
        <section aria-label="Your songs" className={cn("min-w-0", list && "bg-card rounded-xl border")}>
          <div className={cn("flex flex-wrap items-center gap-2", list ? "p-3" : "pb-4")}>
            <div className="relative min-w-48 flex-1">
              <Search className="text-muted-foreground absolute top-2.5 left-2.5 size-4" />
              <Input placeholder="Search songs, artists, EPs" className="bg-background pl-8" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            {eps.length ? <EpSelect eps={eps} value={ep} onChange={setEp} /> : null}
            {ep && ep !== NO_EP ? <EpChecklistButton ep={ep} /> : null}
            <select value={sort} onChange={(e) => setSort(e.target.value as SongSort)} data-sort aria-label="Sort" title="Sort" className="bg-background text-foreground h-9 rounded-md border px-2 text-sm">
              {SONG_SORTS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
            <div className="flex gap-1" role="group" aria-label="View">
              {(
                [
                  ["list", "List", List],
                  ["cards", "Cards", LayoutGrid],
                ] as const
              ).map(([mode, name, Icon]) => (
                <button key={mode} type="button" data-view={mode} aria-pressed={view.mode === mode} aria-label={name} title={name} onClick={() => setView({ ...view, mode })} className={cn("flex size-9 items-center justify-center rounded-md border", view.mode === mode ? "border-brand/50 bg-accent text-brand" : "text-muted-foreground hover:text-foreground")}>
                  <Icon className="size-4" />
                </button>
              ))}
            </div>
            {list && !view.panel ? (
              <button type="button" data-panel-show onClick={() => setView({ ...view, panel: true })} className="text-muted-foreground hover:text-foreground hidden h-9 rounded-md border px-3 text-sm lg:block">
                Show details
              </button>
            ) : null}
          </div>

          {songs.length > 0 && shown.length === 0 ? (
            <p className={cn("text-muted-foreground text-sm", list && "border-t p-4")}>{query.trim() ? `No song matches “${query}”` : "No song here"}{ep ? ` in ${ep === NO_EP ? "songs without an EP" : `the EP ${ep}`}` : ""}{filter !== "all" ? ` under “${SONG_FILTERS.find((f) => f.id === filter)?.label}”` : ""}.</p>
          ) : null}
          {!songs.length ? <p className={cn("text-muted-foreground text-sm", list && "border-t p-4")}>No songs yet. Press New song to add the first one.</p> : null}

          {list && shown.length ? (
            <div data-songs-list>
              <div className={cn(COLUMNS, "bg-sidebar text-muted-foreground border-y py-2 text-xs")}>
                <span>Song / EP</span>
                <span>Videos</span>
                <span className="hidden sm:block" title="Where you left the song">Stage</span>
                <span className="hidden sm:block" />
              </div>
              {shown.map((s) => (
                <SongRow key={s.id} song={s} stage={stages[s.id] ?? null} selected={view.panel && s === selected} onPick={() => pick(s)} />
              ))}
            </div>
          ) : null}
          {!list ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-5" data-songs-grid>
              {shown.map((s) => (
                <SongCard key={s.id} song={s} website={s.id in website ? website[s.id] : undefined} sent={sent[s.id]} />
              ))}
            </div>
          ) : null}
        </section>
        {list && view.panel && selected ? (
          <aside aria-label="Selected song" className="sticky top-4 hidden max-h-[calc(100vh-5.5rem)] overflow-y-auto lg:block">
            <SongCard key={selected.id} song={selected} website={selected.id in website ? website[selected.id] : undefined} sent={sent[selected.id]} panel={{ stage: stages[selected.id] ?? null, onClose: () => setView({ ...view, panel: false }) }} />
          </aside>
        ) : null}
      </div>
      {removed.length ? <DeletedSongs removed={removed} /> : null}
    </div>
    </PublishChecksProvider>
  );
}

// One line per song: cover, title, EP and length, its one status (what needs the user first), where it was left, Open.
function SongRow({ song, stage, selected, onPick }: { song: Song; stage: string | null; selected: boolean; onPick: () => void }) {
  const summary = summaryOf(song);
  const status = songStatus(summary);
  const seconds = song.durationMs ? Math.round(song.durationMs / 1000) : 0;
  return (
    <div data-song={song.title} data-filters={summary.filters.join(" ")} data-selected={selected ? "1" : undefined} onClick={onPick} className={cn(COLUMNS, "hover:bg-accent/40 cursor-pointer border-b py-2.5 last:border-b-0", selected && "bg-accent shadow-[inset_3px_0_var(--brand)]")}>
      <div className="flex min-w-0 items-center gap-3">
        <span className="font-display text-brand flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-gradient-to-br from-[#573e52] to-[#1a1826] text-xl">
          {song.cover ? (
            // eslint-disable-next-line @next/next/no-img-element -- a local file served by /api/files
            <img src={`/api/files/${song.cover}`} alt="" loading="lazy" className="size-full object-cover" />
          ) : (
            song.title[0]
          )}
        </span>
        <span className="min-w-0">
          <button type="button" aria-pressed={selected} className="block max-w-full truncate text-left text-sm font-semibold" title={song.title}>
            {song.title}
          </button>
          <span className="text-muted-foreground block truncate text-xs">
            {[song.ep?.trim() || song.artist, seconds ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : null].filter(Boolean).join(" · ")}
          </span>
        </span>
      </div>
      <span data-song-status={status} title={summary.text} className={cn("flex w-fit items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs whitespace-nowrap", STATUS_STYLE[status])}>
        <span aria-hidden className="size-1.5 rounded-full bg-current" />
        {SONG_STATUS[status]}
      </span>
      <span data-song-stage className="text-muted-foreground hidden text-xs sm:block">{stage ?? "—"}</span>
      <Link href={`/songs/${song.id}`} data-song-open onClick={(e) => e.stopPropagation()} className="hover:bg-secondary hidden rounded-md border px-2 py-1 text-center text-xs sm:block">
        Open
      </Link>
    </div>
  );
}

// "Deleted songs (N)" under the cards, folded: each with Restore (its folder comes back from songs\_removed\).
function DeletedSongs({ removed }: { removed: RemovedSong[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function restore(id: string) {
    setError(null);
    const r = await api(`/api/songs/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "restore" }) });
    const d = (await r.json().catch(() => ({}))) as { error?: string };
    if (!r.ok || d.error) return setError(d.error ?? `The studio answered ${r.status}`);
    router.refresh();
  }
  return (
    <div data-deleted-songs className="flex flex-col gap-1 text-xs">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="text-muted-foreground hover:text-foreground self-start underline underline-offset-2">
        Deleted songs ({removed.length})
      </button>
      {open
        ? removed.map((s) => (
            <div key={s.id} className="flex items-center gap-3 pl-4">
              <span>
                {s.title} <span className="text-muted-foreground">· {s.artist}</span>
              </span>
              <button type="button" data-song-restore={s.title} onClick={() => void restore(s.id)} className="text-brand underline underline-offset-2">
                Restore
              </button>
            </div>
          ))
        : null}
      {error ? <p className="text-red-300">{error}</p> : null}
    </div>
  );
}
