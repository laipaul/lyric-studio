"use client";

// The Publish checklist from the Library (15 Dec 2026, Paul: "by EP or song it'll be good to see what's missing by
// clicking on a Status or Checklist icon on that song card"). One read of /api/publish-checks for every song of the
// website's artist (the same rules as the Publish tab and its lock): a checklist icon per card, green when nothing
// blocks Publish, amber when something does; clicking it lists what blocks, then the steps, each with Open. With an EP
// chosen in the Library, "EP checklist" lists its songs with what each still misses.
import { Check, ChevronRight, Circle, ListChecks, Loader2 } from "lucide-react";
import Link from "next/link";
import { createContext, useContext, useEffect, useState } from "react";

import type { SongChecks } from "@lyric/video/publish-checks";
import type { CoverEffect } from "@lyric/video/website";

import { CoverEffectPicker } from "@/components/cover-effect";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SiteVisibilityButton } from "@/components/site-visibility";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

type Checks = { songs: Record<string, SongChecks> | null; error: string | null };
const Ctx = createContext<Checks>({ songs: null, error: null });

// One song's checks (undefined while reading), for the card's Website chip.
export const useSongChecks = (id: string): SongChecks | undefined => useContext(Ctx).songs?.[id];

export function PublishChecksProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<Checks>({ songs: null, error: null });
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const r = await api("/api/publish-checks");
        const d = (await r.json()) as { songs?: SongChecks[]; error?: string };
        if (!r.ok || d.error || !d.songs) throw new Error(d.error ?? `The studio answered ${r.status}`);
        if (live) setState({ songs: Object.fromEntries(d.songs.map((s) => [s.id, s])), error: null });
      } catch (e) {
        if (live) setState({ songs: {}, error: (e as Error).message });
      }
    })();
    return () => {
      live = false;
    };
  }, []);
  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}

const where = (id: string, s: { tab: string | null; href?: string }) => (s.tab ? `/songs/${id}?tab=${s.tab}` : s.href ?? `/songs/${id}?tab=publish`);
const summary = (c: SongChecks) =>
  c.hidden ? "Hidden from website" : c.missing.length ? `${c.missing.length} needed before Publish` : c.live ? (c.reminders ? `On the website · ${c.reminders} reminder${c.reminders === 1 ? "" : "s"}` : "On the website · all done") : "Ready to publish";

function SongChecklist({ c }: { c: SongChecks }) {
  return (
    <div className="flex flex-col gap-3" data-song-checklist={c.id}>
      {c.missing.length ? (
        <div className="flex flex-col gap-1.5">
          <h4 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">Needed before Publish</h4>
          {c.missing.map((i) => (
            <Row key={i.id} label={i.label} hint={i.hint} done={false} amber href={where(c.id, i)} data={`missing-${i.id}`} />
          ))}
        </div>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <h4 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">Do this next</h4>
        {c.steps.map((s, n) => (
          <Row key={s.id} n={n + 1} label={`${s.label}${s.blocks && s.id !== "publish" ? " · needed" : !s.blocks && s.id !== "vocalStem" ? " · reminder" : ""}`} hint={s.hint} done={s.done} amber={s.blocks} href={s.id === "publish" ? `/songs/${c.id}?tab=publish` : where(c.id, s)} data={`step-${s.id}`} />
        ))}
      </div>
    </div>
  );
}

function Row({ n, label, hint, done, amber, href, data }: { n?: number; label: string; hint: string; done: boolean; amber?: boolean; href: string; data: string }) {
  return (
    <div data-check-row={data} data-done={done} className="flex items-start gap-2 text-sm">
      {n ? <span className="text-muted-foreground mt-0.5 w-4 shrink-0 text-xs tabular-nums">{n}</span> : null}
      {done ? <Check className="mt-0.5 size-4 shrink-0 text-emerald-300" /> : <Circle className={cn("mt-0.5 size-4 shrink-0", amber ? "text-amber-300" : "text-muted-foreground")} />}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={cn(!done && amber && "text-amber-100")}>{label}</span>
        {!done ? <span className="text-muted-foreground text-xs">{hint}</span> : null}
      </span>
      {!done ? (
        <Button size="sm" variant="outline" className="h-7 px-2 text-xs" asChild>
          <Link href={href}>
            Open <ChevronRight />
          </Link>
        </Button>
      ) : null}
    </div>
  );
}

// The card's icon (data-checklist=loading | hidden | blocked | ready).
export function ChecklistIcon({ songId, title }: { songId: string; title: string }) {
  const { songs } = useContext(Ctx);
  const [open, setOpen] = useState(false);
  const c = songs?.[songId];
  if (songs && !c) return null;
  const state = !c ? "loading" : c.hidden ? "hidden" : c.missing.length ? "blocked" : "ready";
  return (
    <>
      <button
        type="button"
        onClick={() => c && setOpen(true)}
        disabled={!c}
        data-checklist={state}
        title={c ? `Checklist: ${summary(c)}` : "Checklist: reading…"}
        className={cn(
          "flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] whitespace-nowrap",
          state === "blocked" ? "border-amber-400/40 text-amber-200" : state === "ready" ? "border-emerald-400/40 text-emerald-200" : "text-muted-foreground",
        )}
      >
        {state === "loading" ? <Loader2 className="size-3 animate-spin" /> : <ListChecks className="size-3" />}
        Checklist{state === "hidden" ? null : c?.missing.length ? <span className="font-medium tabular-nums">{c.missing.length}</span> : c ? <span className="font-medium">✓</span> : null}
      </button>
      {c ? (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>{summary(c)}</DialogDescription>
            </DialogHeader>
            <SongChecklist c={c} />
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}

// The EP's songs in track order, each with what it still misses; a song opens its own checklist.
// The EP's moving-cover effect, shared by its songs (16 Dec 2026): saved here, sent with the next Publish of one of them.
function EpCoverEffect({ ep }: { ep: string }) {
  const [value, setValue] = useState<CoverEffect | null>(null);
  useEffect(() => {
    let on = true;
    void api(`/api/cover-effect?ep=${encodeURIComponent(ep)}`).then((r) => r.json()).then((d: { effect?: CoverEffect }) => { if (on && d.effect) setValue(d.effect); }).catch(() => {});
    return () => { on = false; };
  }, [ep]);
  if (!value) return null;
  return (
    <div className="rounded-md border p-2" data-ep-cover-effect>
      <p className="mb-1 text-xs font-medium">The EP&apos;s moving cover</p>
      <CoverEffectPicker value={value} target={{ ep }} onChange={setValue} />
      <p className="text-muted-foreground mt-1 text-xs">Shared by its songs (unless a song has its own picture); goes to the website with the next Publish of one of them.</p>
    </div>
  );
}

export function EpChecklistButton({ ep }: { ep: string }) {
  const { songs } = useContext(Ctx);
  const [open, setOpen] = useState(false);
  const [song, setSong] = useState<SongChecks | null>(null);
  const list = Object.values(songs ?? {})
    .filter((s) => s.ep?.trim() === ep)
    .sort((a, b) => (a.track ?? 999) - (b.track ?? 999) || a.title.localeCompare(b.title));
  const blocked = list.filter((s) => s.missing.length).length;
  if (songs && !list.length) return null;
  return (
    <>
      <Button variant="outline" size="sm" className={cn("h-9", blocked ? "text-amber-200" : "")} disabled={!songs} onClick={() => { setSong(null); setOpen(true); }} data-ep-checklist>
        {songs ? <ListChecks /> : <Loader2 className="animate-spin" />} EP checklist{songs ? ` · ${blocked ? `${blocked} to fix` : "all ready"}` : ""}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{song ? song.title : ep}</DialogTitle>
            <DialogDescription>{song ? summary(song) : `${list.length} songs · ${blocked ? `${blocked} can't be published yet` : "every song can be published"}`}</DialogDescription>
          </DialogHeader>
          {song ? (
            <div className="flex flex-col gap-3">
              <SongChecklist c={song} />
              <Button variant="ghost" size="sm" className="self-start" onClick={() => setSong(null)}>
                ← All songs of {ep}
              </Button>
            </div>
          ) : (
            <>
            <SiteVisibilityButton ep={ep} className="self-start" />
            <EpCoverEffect ep={ep} />
            <ul className="flex flex-col gap-1" data-ep-songs>
              {list.map((s) => (
                <li key={s.id}>
                  <button type="button" onClick={() => setSong(s)} data-ep-song={s.title} data-blocked={s.missing.length} className="hover:bg-accent flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-sm">
                    <span className="text-muted-foreground mt-0.5 w-5 shrink-0 text-xs tabular-nums">{s.track ?? "·"}</span>
                    {s.missing.length ? <Circle className="mt-0.5 size-4 shrink-0 text-amber-300" /> : <Check className="mt-0.5 size-4 shrink-0 text-emerald-300" />}
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span>{s.title}</span>
                      <span className="text-muted-foreground text-xs">
                        {s.hidden ? "Hidden from website" : s.missing.length ? `Needed: ${s.missing.map((i) => i.label).join(", ")}` : summary(s)}
                      </span>
                    </span>
                    <ChevronRight className="text-muted-foreground mt-0.5 size-4 shrink-0" />
                  </button>
                </li>
              ))}
            </ul>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
