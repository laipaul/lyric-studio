"use client";

import { ArrowDown, ArrowLeft, ArrowUp, Check, Disc3, Globe, ImageUp, Package, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { PLAYLIST_MOMENTS } from "@lyric/video/compilation";
import { AUDIENCES } from "@lyric/video/playlist-suggestions";
import type { ChipState } from "@lyric/video/library-status";
import type { CompilationSend, MakeAllPlan, ReleaseView } from "@lyric/video/releases";

import { GoingLive } from "@/components/going-live";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

type Summary = { name: string; songs: number; ready: number; total: number; cover: string | null; titles: string[]; moments?: string[]; audience?: string | null; launch?: boolean; sent?: boolean };
type Candidate = { id: string; title: string; artist: string; ep: string | null; cover: string | null };
type ListData = { releases: Summary[]; removed: { file: string; name: string }[]; candidates: Candidate[]; suggestions?: string[] };

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await api(url, { cache: "no-store", ...init });
  const d = (await r.json()) as T & { error?: string };
  if (!r.ok || d.error) throw new Error(d.error ?? `The studio answered ${r.status}`);
  return d;
}
const json = (body: unknown) => ({ headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const releaseUrl = (name: string) => `/api/releases/${encodeURIComponent(name)}`;
const duration = (s: number) => (s < 3600 ? `about ${Math.max(1, Math.round(s / 60))} min` : `about ${Math.floor(s / 3600)} h ${String(Math.round((s % 3600) / 60)).padStart(2, "0")}`);

function Progress({ ready, total }: { ready: number; total: number }) {
  return (
    <div className="bg-muted h-1.5 overflow-hidden rounded-full">
      <div className="h-full rounded-full bg-emerald-400/80" style={{ width: `${total ? Math.round((ready / total) * 100) : 0}%` }} />
    </div>
  );
}

// ---- the list --------------------------------------------------------------------------------------

// Playlists (19 Dec 2026, Paul: "make playlists by theme or moments so visitors on my website can click save" and
// "I will simply make the selections in lyric studio like compilations and simply add the Spotify links"): the same
// page and engine as Compilations, with kind "playlist": his songs in his order, his Spotify playlist link, a moment.
type Kind = "playlist" | undefined;
const baseOf = (kind: Kind) => (kind === "playlist" ? "/playlists" : "/releases");

export function ReleasesList({ kind }: { kind?: "playlist" } = {}) {
  const router = useRouter();
  const pl = kind === "playlist";
  const [data, setData] = useState<ListData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  // The suggested moment playlists (19 Dec 2026): made as drafts in one click, nothing sent.
  async function addSuggested() {
    setAdding(true);
    setError(null);
    try {
      const r = await call<{ added: string[]; notFound: { playlist: string; titles: string[] }[] }>("/api/releases", { method: "POST", ...json({ suggested: true }) });
      const lost = r.notFound.map((n) => `${n.playlist}: ${n.titles.join(", ")}`).join("; ");
      setNotice(`Added ${r.added.length} draft playlist${r.added.length === 1 ? "" : "s"}. Nothing is on the website until you press Send to website on each.${lost ? ` Not found in the Library, so left out: ${lost}.` : ""}`);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setAdding(false);
    }
  }
  const load = () => call<ListData>(pl ? "/api/releases?kind=playlist" : "/api/releases").then(setData).catch((e: Error) => setError(e.message));
  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 p-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl">{pl ? "Playlists" : "Compilations"}</h1>
          <p className="text-muted-foreground text-sm">
            {pl
              ? "Your Spotify playlists by theme or moment (Wedding, Missing you…): pick the songs in your order, paste the playlist's Spotify link, then Send to website. Its page lets visitors save the playlist on Spotify."
              : "Songs put out together (a best-of, an EP, a batch), in your order, with their cover and album links: Send to website makes its page; Make all makes the videos still missing."}
          </p>
        </div>
      </div>
      {error ? <p className="rounded-md border border-red-400/30 bg-red-400/10 px-4 py-2 text-sm text-red-200">{error}</p> : null}
      {notice ? (
        <p role="status" className="rounded-md border border-emerald-400/30 bg-emerald-400/10 px-4 py-2 text-sm" data-playlists-notice>
          {notice}
        </p>
      ) : null}
      {pl && data?.suggestions?.length ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed px-4 py-3 text-sm" data-playlist-suggestions>
          <span className="text-muted-foreground">
            Suggested from your Moments of life: {data.suggestions.join(", ")}. They come in as drafts, with their songs, moments and a few words; launch the first five.
          </span>
          <Button size="sm" onClick={() => void addSuggested()} disabled={adding} data-add-suggested>
            <Plus /> {adding ? "Adding…" : `Add ${data.suggestions.length} suggested draft${data.suggestions.length === 1 ? "" : "s"}`}
          </Button>
        </div>
      ) : null}
      {!data ? (
        <p className="text-muted-foreground text-sm">Loading…</p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-5" data-releases-grid>
          {/* "New release" as the first tile, like Themes and Collections (1 Nov 2026, asked by the user). */}
          <li>
            <button type="button" onClick={() => setCreating(true)} data-new-release className="hover:border-brand/60 hover:text-foreground text-muted-foreground flex size-full min-h-[220px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed transition-colors">
              <span className="border-brand/50 text-brand flex size-12 items-center justify-center rounded-full border">
                <Plus className="size-6" />
              </span>
              <span className="text-sm font-medium">{pl ? "New playlist" : "New compilation"}</span>
              {!data.releases.length ? (
                <span className="flex items-center gap-1 px-6 text-center text-xs">
                  <Disc3 className="text-brand size-3.5 shrink-0" /> {pl ? "A theme or moment, e.g. Wedding songs." : "Group songs you put out together, e.g. a best-of."}
                </span>
              ) : null}
            </button>
          </li>
          {data.releases.map((r) => (
            <li key={r.name} data-release={r.name}>
              <Link href={`${baseOf(kind)}/${encodeURIComponent(r.name)}`} className="bg-card hover:border-brand/40 flex flex-col overflow-hidden rounded-xl border transition-colors">
                <div className={cn("overflow-hidden bg-gradient-to-br from-[#2a1820] via-[#141417] to-[#0b0b0d]", pl ? "aspect-square" : "aspect-[16/9]")}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- a local file served by /api/files */}
                  {r.cover ? <img src={`/api/files/${r.cover}`} alt="" className="size-full object-cover" /> : null}
                </div>
                <div className="flex flex-col gap-2 p-4">
                  <h2 className="font-display text-base tracking-[0.08em]">{r.name}</h2>
                  <p className="text-muted-foreground line-clamp-2 text-xs">
                    {r.songs} song{r.songs === 1 ? "" : "s"}
                    {r.titles.length ? `: ${r.titles.join(", ")}` : ""}
                  </p>
                  {pl ? (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs" data-playlist-tile-state>
                      <span className={cn("rounded-full border px-2 py-0.5", r.sent ? "border-emerald-400/40 text-emerald-300" : "text-muted-foreground")}>{r.sent ? "On the website" : "Draft"}</span>
                      {r.launch && !r.sent ? <span className="border-brand/50 text-brand rounded-full border px-2 py-0.5">Launch first</span> : null}
                      {r.audience ? <span className="text-muted-foreground">{AUDIENCES.find((a) => a.value === r.audience)?.label}</span> : null}
                    </div>
                  ) : null}
                  {pl ? (
                    r.moments?.length ? (
                      <p className="text-muted-foreground text-xs" data-playlist-tile-moments>
                        {r.moments.join(" · ")}
                      </p>
                    ) : null
                  ) : (
                    <>
                      <p className={cn("text-xs", r.total && r.ready === r.total ? "text-emerald-300" : "text-muted-foreground")} data-release-ready>
                        {r.ready} of {r.total} ready to post
                      </p>
                      <Progress ready={r.ready} total={r.total} />
                    </>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {data?.removed.length ? (
        <details className="text-sm" data-removed-releases>
          <summary className="text-muted-foreground cursor-pointer">Removed {pl ? "playlists" : "compilations"} ({data.removed.length}) · kept in releases\_removed\</summary>
          <ul className="mt-2 flex flex-col gap-1">
            {data.removed.map((r) => (
              <li key={r.file} className="flex items-center gap-3 text-xs">
                <span>{r.name}</span>
                <Button size="sm" variant="ghost" data-restore-release={r.name} onClick={() => call("/api/releases", { method: "POST", ...json({ restore: r.file }) }).then(load).catch((e: Error) => setError(e.message))}>
                  <RotateCcw /> Restore
                </Button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {data ? (
        <SongsDialog
          open={creating}
          title={pl ? "New playlist" : "New compilation"}
          candidates={data.candidates}
          initialName=""
          initialSongs={[]}
          askName
          placeholder={pl ? "name (e.g. Wedding songs)" : undefined}
          onClose={() => setCreating(false)}
          onSave={async (name, songs) => {
            const r = await call<{ name: string }>("/api/releases", { method: "POST", ...json({ name, songs, kind }) });
            setCreating(false); // close it first: the list page stays alive in the background after navigating
            router.push(`${baseOf(kind)}/${encodeURIComponent(r.name)}`);
          }}
        />
      ) : null}
    </div>
  );
}

// A name and the songs (ticked). "Pick an EP" ticks the songs that share that EP and fills in the name.
function SongsDialog({
  open,
  title,
  candidates,
  initialName,
  initialSongs,
  askName,
  placeholder,
  onClose,
  onSave,
}: {
  open: boolean;
  title: string;
  candidates: Candidate[];
  initialName: string;
  initialSongs: string[];
  askName: boolean;
  placeholder?: string;
  onClose: () => void;
  onSave: (name: string, songs: string[]) => Promise<void>;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent data-songs-dialog>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Tick its songs; you put them in order on its page. The songs stay on their own EPs, and their videos and settings stay as they are.</DialogDescription>
        </DialogHeader>
        {open ? <SongsForm candidates={candidates} initialName={initialName} initialSongs={initialSongs} askName={askName} placeholder={placeholder} onClose={onClose} onSave={onSave} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function SongsForm({ candidates, initialName, initialSongs, askName, placeholder, onClose, onSave }: { candidates: Candidate[]; initialName: string; initialSongs: string[]; askName: boolean; placeholder?: string; onClose: () => void; onSave: (name: string, songs: string[]) => Promise<void> }) {
  const [name, setName] = useState(initialName);
  const [songs, setSongs] = useState<string[]>(initialSongs);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const eps = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const c of candidates) if (c.ep) m.set(c.ep, [...(m.get(c.ep) ?? []), c.id]);
    return [...m.entries()];
  }, [candidates]);
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          await onSave(name, songs);
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {askName ? <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={placeholder ?? "name (e.g. Best Love Songs 2025)"} data-release-name /> : null}
      {askName && eps.length ? (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted-foreground">Pick an EP:</span>
          {eps.map(([ep, ids]) => (
            <button key={ep} type="button" data-pick-ep={ep} onClick={() => (setSongs(ids), setName((n) => n || ep))} className="hover:border-brand/50 rounded-full border px-2.5 py-1">
              {ep} <span className="text-muted-foreground">{ids.length}</span>
            </button>
          ))}
        </div>
      ) : null}
      <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto rounded-md border p-2">
        {candidates.map((c) => (
          <li key={c.id}>
            <label className="hover:bg-accent flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm">
              <input type="checkbox" data-song-choice={c.title} checked={songs.includes(c.id)} onChange={(e) => setSongs((s) => (e.target.checked ? [...s, c.id] : s.filter((x) => x !== c.id)))} />
              <span>{c.title}</span>
              <span className="text-muted-foreground text-xs">
                {c.artist}
                {c.ep ? ` · ${c.ep}` : ""}
              </span>
            </label>
          </li>
        ))}
      </ul>
      {error ? <p className="text-sm text-red-200">{error}</p> : null}
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground text-xs">
          {songs.length} song{songs.length === 1 ? "" : "s"} ticked
        </span>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy || (askName && !name.trim())} data-save-release>
            {askName ? "Create" : "Save"}
          </Button>
        </div>
      </div>
    </form>
  );
}

// ---- one release -----------------------------------------------------------------------------------

const CELL: Record<ChipState | "unused", { style: string; text: (c: { videos: number; approved: number }) => string; title: string }> = {
  ready: { style: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300", text: (c) => `✓ ${c.approved}`, title: "approved, ready to post" },
  review: { style: "border-amber-400/30 bg-amber-400/10 text-amber-300", text: (c) => `${c.videos} to review`, title: "made, waiting for your review" },
  error: { style: "border-red-400/30 bg-red-400/10 text-red-300", text: () => "failed", title: "the last run failed: Make all makes it again" },
  stopped: { style: "border-red-400/30 bg-red-400/10 text-red-300", text: () => "stopped", title: "stopped before it was made: Make all makes it again" },
  rendering: { style: "border-brand/40 bg-brand/10 text-brand animate-pulse", text: () => "making…", title: "rendering now" },
  none: { style: "border-border text-muted-foreground/70", text: () => "—", title: "not made yet: Make all makes it" },
  unused: { style: "border-transparent text-muted-foreground/40", text: () => "·", title: "not a platform of this song (Style → platforms)" },
};

export function ReleaseDetail({ name, kind }: { name: string; kind?: "playlist" }) {
  const router = useRouter();
  const pl = kind === "playlist";
  const [view, setView] = useState<ReleaseView | null>(null);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"songs" | "rename" | "delete" | "make" | "send" | null>(null);
  const [plan, setPlan] = useState<MakeAllPlan | null>(null);
  const [only, setOnly] = useState(""); // "" = all platforms
  const [busy, setBusy] = useState(false);
  const [send, setSend] = useState<CompilationSend | null>(null);
  const url = releaseUrl(name);
  const load = () =>
    Promise.all([call<ReleaseView>(url), call<ListData>("/api/releases")])
      .then(([v, l]) => (setView(v), setCandidates(l.candidates)))
      .catch((e: Error) => setError(e.message));
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per release
  }, [name]);

  // The order: ↑ / ↓ on a row saves the new order at once.
  async function move(i: number, by: -1 | 1) {
    if (!view) return;
    const ids = view.rows.map((r) => r.id);
    [ids[i], ids[i + by]] = [ids[i + by], ids[i]];
    const missing = view.songs.filter((id) => !ids.includes(id));
    try {
      await call(url, { method: "PATCH", ...json({ songs: [...ids, ...missing] }) });
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function openSend() {
    setError(null);
    setSend(null);
    setDialog("send");
    try {
      setSend(await call<CompilationSend>(`${url}/website`));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function sendNow() {
    setBusy(true);
    try {
      const r = await call<CompilationSend>(`${url}/website`, { method: "POST" });
      setNotice(r.summary);
      setDialog(null);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function openMake(platform = only) {
    setError(null);
    setPlan(null);
    setOnly(platform);
    setDialog("make");
    try {
      setPlan(await call<MakeAllPlan>(`${url}/make${platform ? `?only=${encodeURIComponent(platform)}` : ""}`));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function makeAll() {
    setBusy(true);
    try {
      const r = await call<{ queued: { title: string; label: string }[] }>(`${url}/make`, { method: "POST", ...json({ only }) });
      setNotice(r.queued.length ? `Queued ${r.queued.length} song${r.queued.length === 1 ? "" : "s"}: ${r.queued.map((q) => `${q.title} (${q.label})`).join(", ")}. Follow them in Tasks; they render one at a time.` : "Nothing to make: every platform has a video.");
      setDialog(null);
      window.dispatchEvent(new Event("lyric-tasks-changed"));
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 p-8" data-release-view={name}>
      <Link href={baseOf(kind)} className="text-muted-foreground hover:text-foreground flex w-fit items-center gap-1 text-sm">
        <ArrowLeft className="size-4" /> {pl ? "Playlists" : "Compilations"}
      </Link>
      {error && dialog !== "make" && dialog !== "send" ? <p className="rounded-md border border-red-400/30 bg-red-400/10 px-4 py-2 text-sm text-red-200">{error}</p> : null}
      {view ? (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex items-center gap-5">
              <div className="size-24 shrink-0 overflow-hidden rounded-xl border bg-gradient-to-br from-[#2a1820] to-[#0b0b0d]">
                {/* eslint-disable-next-line @next/next/no-img-element -- a local file served by /api/files */}
                {view.cover ? <img src={`/api/files/${view.cover}`} alt="" className="size-full object-cover" /> : null}
              </div>
              <div className="flex flex-col gap-2">
                <h1 className="text-3xl">{view.name}</h1>
                <p className={cn("text-sm", view.total && view.ready === view.total ? "text-emerald-300" : "text-muted-foreground")} data-release-summary>
                  {view.ready} of {view.total} ready to post · {view.rows.length} song{view.rows.length === 1 ? "" : "s"}
                </p>
                <div className="w-64">
                  <Progress ready={view.ready} total={view.total} />
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setDialog("songs")} data-edit-songs>
                <Plus /> Songs
              </Button>
              <Button variant="outline" size="sm" onClick={() => setDialog("rename")} data-rename-release>
                <Pencil /> Rename
              </Button>
              <Button variant="outline" size="sm" onClick={() => setDialog("delete")} data-delete-release>
                <Trash2 /> Delete…
              </Button>
              <Button onClick={() => void openMake()} disabled={!view.rows.length} data-make-all>
                <Package /> Make all
              </Button>
            </div>
          </div>
          {notice ? (
            <p role="status" className="rounded-md border border-emerald-400/30 bg-emerald-400/10 px-4 py-2 text-sm">
              {notice}
            </p>
          ) : null}
          <Details view={view} url={url} playlist={pl} onSaved={load} onError={setError} onSend={openSend} />
          {view.missingSongs.length ? <p className="text-xs text-amber-200">{view.missingSongs.length} song(s) of this release are no longer in the Library: remove them with “Songs”.</p> : null}

          {view.rows.length ? (
            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full text-sm" data-release-grid>
                <thead>
                  <tr className="text-muted-foreground border-b text-left text-xs">
                    <th className="w-16 px-2 py-2 font-normal" aria-label="Order" />
                    <th className="px-4 py-2 font-normal">Song</th>
                    {view.platforms.map((p) => (
                      <th key={p.name} className="px-2 py-2 text-center font-normal">
                        {p.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {view.rows.map((row, i) => (
                    <tr key={row.id} data-release-row={row.title} className="border-b last:border-b-0">
                      <td className="text-muted-foreground px-2 py-2 text-xs whitespace-nowrap">
                        <span className="inline-block w-5 text-right tabular-nums">{i + 1}</span>
                        <button type="button" title="Move up" aria-label={`Move ${row.title} up`} data-move-up={row.title} disabled={i === 0} onClick={() => move(i, -1)} className="hover:text-foreground ml-1 align-middle disabled:opacity-20">
                          <ArrowUp className="size-3.5" />
                        </button>
                        <button type="button" title="Move down" aria-label={`Move ${row.title} down`} data-move-down={row.title} disabled={i === view.rows.length - 1} onClick={() => move(i, 1)} className="hover:text-foreground align-middle disabled:opacity-20">
                          <ArrowDown className="size-3.5" />
                        </button>
                      </td>
                      <td className="px-4 py-2">
                        <Link href={`/songs/${row.id}`} className="flex items-center gap-3 hover:underline">
                          <span className="size-9 shrink-0 overflow-hidden rounded bg-black/40">
                            {/* eslint-disable-next-line @next/next/no-img-element -- a local file served by /api/files */}
                            {row.cover ? <img src={`/api/files/${row.cover}`} alt="" className="size-full object-cover" /> : null}
                          </span>
                          {row.title}
                        </Link>
                      </td>
                      {row.cells.map((c) => {
                        const look = CELL[c.state];
                        return (
                          <td key={c.platform} className="px-2 py-2 text-center">
                            {c.state === "unused" ? (
                              <span title={look.title} className={cn("inline-block px-2 text-xs", look.style)} data-cell={`${row.title}:${c.platform}`} data-state={c.state}>
                                {look.text(c)}
                              </span>
                            ) : (
                              <Link
                                href={`/songs/${row.id}?tab=${c.state === "none" ? "generate" : "videos"}`}
                                title={look.title}
                                data-cell={`${row.title}:${c.platform}`}
                                data-state={c.state}
                                className={cn("inline-block rounded-md border px-2 py-1 text-xs whitespace-nowrap", look.style)}
                              >
                                {look.text(c)}
                              </Link>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-muted-foreground rounded-xl border border-dashed p-8 text-center text-sm">No songs in this release yet: add them with “Songs”.</p>
          )}
          <p className="text-muted-foreground text-xs">✓ approved · to review · failed / stopped · — not made · “·” not a platform of that song. Click a cell to open the song.</p>
        </>
      ) : !error ? (
        <p className="text-muted-foreground text-sm">Loading…</p>
      ) : null}

      {view ? (
        <SongsDialog
          open={dialog === "songs"}
          title={`Songs of “${view.name}”`}
          candidates={candidates}
          initialName={view.name}
          initialSongs={view.songs}
          askName={false}
          onClose={() => setDialog(null)}
          onSave={async (_n, songs) => {
            await call(url, { method: "PATCH", ...json({ songs }) });
            setDialog(null);
            await load();
          }}
        />
      ) : null}
      <Dialog open={dialog === "rename"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename “{name}”</DialogTitle>
            <DialogDescription>Only the name changes here; its songs stay as they are. Once sent, its page on the website keeps its address.</DialogDescription>
          </DialogHeader>
          {dialog === "rename" ? <RenameForm initial={name} onCancel={() => setDialog(null)} onSave={async (to) => {
            const r = await call<{ name: string }>(url, { method: "PATCH", ...json({ name: to }) });
            setDialog(null);
            router.replace(`${baseOf(kind)}/${encodeURIComponent(r.name)}`);
          }} /> : null}
        </DialogContent>
      </Dialog>
      <Dialog open={dialog === "delete"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete “{name}”?</DialogTitle>
            <DialogDescription>It moves to releases\_removed\ (you can restore it on the {pl ? "Playlists" : "Compilations"} page). Its songs and their videos are not touched, and its page on the website stays.</DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button data-confirm-delete-release onClick={() => call(url, { method: "DELETE" }).then(() => (setDialog(null), router.replace(baseOf(kind)))).catch((e: Error) => setError(e.message))}>
              <Trash2 /> Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={dialog === "send"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent data-send-dialog>
          <DialogHeader>
            <DialogTitle>Send “{name}” to the website?</DialogTitle>
            <DialogDescription>
              {pl
                ? "Its page on the website gets these songs in this order, each linked to its own page, with the cover, its moments, your introduction and a Save on Spotify button for the playlist. What the website already has on that page stays."
                : "Its page on the website gets these songs in this order, each linked to its own page, with the cover and album links. The songs stay on their own EPs; what the website already has on that page (its intro, its moving cover) stays."}
            </DialogDescription>
          </DialogHeader>
          {error && dialog === "send" ? <p className="text-sm text-red-200">{error}</p> : null}
          {!send ? (
            !error ? <p className="text-muted-foreground text-sm">Reading the website (a few seconds)…</p> : null
          ) : (
            <div className="flex flex-col gap-3 text-sm">
              <ol className="flex max-h-64 list-decimal flex-col gap-0.5 overflow-y-auto pl-6" data-send-tracks>
                {send.tracks.map((t, i) => (
                  <li key={i} className={t.page ? "" : "text-muted-foreground"}>
                    {t.title}
                    {t.page ? "" : " (no page yet: listed without a link)"}
                  </li>
                ))}
              </ol>
              <p className="text-muted-foreground" data-send-summary>
                {send.summary} {send.isNew ? `New page: ${send.pageUrl}` : `Page: ${send.pageUrl}`}
              </p>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setDialog(null)}>
                  Cancel
                </Button>
                <Button onClick={sendNow} disabled={busy} data-confirm-send>
                  <Globe /> {busy ? "Sending…" : "Send"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={dialog === "make"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent data-make-all-dialog>
          <DialogHeader>
            <DialogTitle>Make all for “{name}”</DialogTitle>
            <DialogDescription>One video for every platform that has none yet (or whose last try failed), with each song&apos;s own recipe and clips. Videos waiting for review or approved are never made again.</DialogDescription>
          </DialogHeader>
          {view ? (
            <label className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">Make</span>
              <select value={only} onChange={(e) => void openMake(e.target.value)} className="bg-background rounded-md border px-2 py-1" data-make-only>
                <option value="">All platforms</option>
                {view.platforms.map((p) => (
                  <option key={p.name} value={p.name}>
                    Only: {p.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {error && dialog === "make" ? <p className="text-sm text-red-200">{error}</p> : null}
          {!plan ? (
            <p className="text-muted-foreground text-sm">Checking what is missing…</p>
          ) : (
            <div className="flex flex-col gap-3 text-sm">
              {plan.songs.length ? (
                <ul className="flex flex-col gap-1" data-make-plan>
                  {plan.songs.map((s) => (
                    <li key={s.id} data-plan-song={s.title}>
                      <span className="font-medium">{s.title}</span>
                      <span className="text-muted-foreground"> · {s.platforms.map((p) => p.label).join(", ")}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="flex items-center gap-2" data-make-nothing>
                  <Check className="size-4 text-emerald-300" /> Nothing missing: every platform of every song has a video.
                </p>
              )}
              {plan.skipped.length ? (
                <div className="rounded-md border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs" data-make-skipped>
                  <p className="mb-1">Not made yet (fix this first, then Make all again):</p>
                  <ul className="list-disc pl-5">
                    {plan.skipped.map((s) => (
                      <li key={s.id}>
                        <Link href={`/songs/${s.id}`} className="underline underline-offset-2">
                          {s.title}
                        </Link>
                        : {s.why}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {plan.videos ? (
                <p className="text-muted-foreground" data-make-estimate>
                  {plan.videos} video{plan.videos === 1 ? "" : "s"}, {duration(plan.estimateS)}
                  {plan.estimateFrom === "history" ? " (from your past renders)" : " (a first guess: it learns from your renders)"}. They render one at a time; you can keep using the app,
                  or leave it running overnight.
                </p>
              ) : null}
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setDialog(null)}>
                  Cancel
                </Button>
                <Button onClick={makeAll} disabled={busy || !plan.videos} data-confirm-make-all>
                  <Package /> {busy ? "Queuing…" : `Make ${plan.videos} video${plan.videos === 1 ? "" : "s"}`}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// The compilation's cover, album links and release date (saved when a box is left), and Send to website.
function Details({ view, url, playlist, onSaved, onError, onSend }: { view: ReleaseView; url: string; playlist: boolean; onSaved: () => Promise<unknown>; onError: (m: string) => void; onSend: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const save = async (field: "spotify" | "apple" | "released" | "moments" | "audience" | "intro", value: string) => {
    const now = field === "moments" ? (view.moments ?? []).join(", ") : (view[field] ?? "");
    if (now === value.trim()) return;
    try {
      await call(url, { method: "PATCH", ...json({ [field]: value }) });
      await onSaved();
    } catch (e) {
      onError((e as Error).message);
    }
  };
  const upload = async (file: File) => {
    const form = new FormData();
    form.append("file", file);
    try {
      await call(`${url}/cover`, { method: "POST", body: form });
      await onSaved();
    } catch (e) {
      onError((e as Error).message);
    }
  };
  return (
    <div className="flex flex-wrap items-end gap-3 rounded-xl border p-4" data-compilation-details>
      <div className="flex flex-col gap-1">
        <span className="text-muted-foreground text-xs">Cover</span>
        <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} data-compilation-cover>
          <ImageUp /> {view.ownCover ? "Change cover…" : "Add cover…"}
        </Button>
        <input ref={fileRef} type="file" accept=".jpg,.jpeg,.png,.webp" className="hidden" data-compilation-cover-file onChange={(e) => (e.target.files?.[0] ? void upload(e.target.files[0]) : undefined, (e.target.value = ""))} />
      </div>
      <label className="flex min-w-64 flex-1 flex-col gap-1">
        <span className="text-muted-foreground text-xs">{playlist ? "Spotify playlist link (Share → Copy link to playlist)" : "Spotify album link"}</span>
        <Input key={`s${view.spotify ?? ""}`} defaultValue={view.spotify ?? ""} placeholder={playlist ? "https://open.spotify.com/playlist/…" : "https://open.spotify.com/album/…"} onBlur={(e) => void save("spotify", e.target.value)} data-compilation-spotify />
      </label>
      {playlist ? (
        <>
          <label className="flex flex-col gap-1">
            <span className="text-muted-foreground text-xs">Moments (a comma between)</span>
            <Input key={`m${(view.moments ?? []).join(",")}`} list="playlist-moments" defaultValue={(view.moments ?? []).join(", ")} placeholder="e.g. Anniversary, Love" onBlur={(e) => void save("moments", e.target.value)} className="w-56" data-playlist-moments />
            <datalist id="playlist-moments">
              {PLAYLIST_MOMENTS.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-muted-foreground text-xs">Who it is for</span>
            <select value={view.audience ?? ""} onChange={(e) => void save("audience", e.target.value)} className="bg-background h-9 rounded-md border px-2 text-sm" data-playlist-audience>
              <option value="">Not set</option>
              {AUDIENCES.map((a) => (
                <option key={a.value} value={a.value}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex w-full flex-col gap-1">
            <span className="text-muted-foreground text-xs">Personal introduction (on its page)</span>
            <textarea
              key={`i${view.intro ?? ""}`}
              defaultValue={view.intro ?? ""}
              rows={2}
              placeholder="e.g. Original love songs for every moment of the wedding day."
              onBlur={(e) => void save("intro", e.target.value)}
              className="bg-background placeholder:text-muted-foreground rounded-md border px-3 py-2 text-sm"
              data-playlist-intro
            />
          </label>
        </>
      ) : (
        <>
          <label className="flex min-w-64 flex-1 flex-col gap-1">
            <span className="text-muted-foreground text-xs">Apple Music album link</span>
            <Input key={`a${view.apple ?? ""}`} defaultValue={view.apple ?? ""} placeholder="https://music.apple.com/…" onBlur={(e) => void save("apple", e.target.value)} data-compilation-apple />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-muted-foreground text-xs">Release date</span>
            <Input key={`d${view.released ?? ""}`} type="date" defaultValue={view.released ?? ""} onBlur={(e) => void save("released", e.target.value)} className="w-40" data-compilation-date />
          </label>
        </>
      )}
      <div className="flex flex-col items-start gap-1">
        {view.website?.pageUrl ? (
          <a href={view.website.pageUrl} target="_blank" rel="noreferrer" className="text-muted-foreground text-xs underline underline-offset-2" data-compilation-page>
            On the website{view.website.at ? ` (sent ${new Date(view.website.at).toLocaleDateString()})` : ""}
          </a>
        ) : (
          <span className="text-muted-foreground text-xs">Not on the website yet</span>
        )}
        {view.website?.commitUrl && view.website.at && Date.now() - new Date(view.website.at).getTime() < 30 * 60_000 ? (
          <GoingLive commitUrl={view.website.commitUrl} since={view.website.at} page={view.website.pageUrl} className="text-xs" />
        ) : null}
        <Button size="sm" onClick={onSend} disabled={!view.rows.length} data-send-compilation>
          <Globe /> Send to website
        </Button>
      </div>
    </div>
  );
}

function RenameForm({ initial, onCancel, onSave }: { initial: string; onCancel: () => void; onSave: (name: string) => Promise<void> }) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(value).catch((err: Error) => setError(err.message));
      }}
    >
      <Input autoFocus value={value} onChange={(e) => setValue(e.target.value)} data-release-new-name />
      {error ? <p className="text-sm text-red-200">{error}</p> : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={!value.trim()} data-save-rename>
          Rename
        </Button>
      </div>
    </form>
  );
}
