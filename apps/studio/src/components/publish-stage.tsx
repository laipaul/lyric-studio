"use client";

// Publish (the song page's 5th stage, 8 Dec 2026, Paul's design): the song's page on the artist's website.
// A checklist decides when the song can go up (required: cover, lyrics, Spotify link, a Canvas / Reels / YouTube
// video; recommended: Apple Music and YouTube links; optional: behind the scenes, written here; the story is written in Stories), then
// one button sends it (packages/video/src/node/website.ts). What was changed on the website's admin is never replaced
// without asking: such fields are listed with "Keep the website's" / "Use the app's".
import { Check, ChevronRight, Circle, ExternalLink, Globe, Loader2, RefreshCw, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { nextSteps, type CheckItem, type Conflict, type LiveItem, type MovingCover, type NextStep } from "@lyric/video/website";

import { CoverEffectPicker } from "@/components/cover-effect";
import { GoingLive } from "@/components/going-live";
import { SiteVisibilityButton } from "@/components/site-visibility";
import { useGoToTab } from "@/components/song-stages";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

type View = {
  ready: boolean;
  forThisArtist: boolean;
  artist: string;
  siteUrl: string;
  pageUrl: string;
  repo: string;
  canvas?: string | null; // the Canvas Publish sends (workspace-relative)
  checklist: CheckItem[];
  canPublish: boolean;
  story: string;
  behindTheScenes: string;
  last: { at: string; summary: string; commitUrl: string | null } | null;
};
type Result =
  | { status: "published" | "up-to-date"; summary: string; pageUrl: string; commitUrl: string | null }
  | { status: "needs-choice"; conflicts: Conflict[]; pageUrl: string }
  | { status: "not-ready"; missing: string[] };

const host = (url: string) => url.replace(/^https?:\/\//, "");
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const short = (s: string, n = 160) => (s.length > n ? `${s.slice(0, n).trimEnd()}…` : s);
const LEVELS = [
  { level: "required", title: "Needed to publish" },
  { level: "recommended", title: "Recommended" },
  { level: "optional", title: "Optional" },
] as const;

export function PublishStage({ projectId }: { projectId: string }) {
  const router = useRouter();
  const goTo = useGoToTab();
  const [view, setView] = useState<View | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string; pageUrl?: string } | null>(null);
  const [conflicts, setConflicts] = useState<Conflict[] | null>(null);
  const [useApp, setUseApp] = useState<Set<string>>(new Set());
  const [liveItems, setLiveItems] = useState<LiveItem[] | null>(null);
  const [blocked, setBlocked] = useState(false); // "Before you can publish" (15 Dec 2026, Paul)

  const load = useCallback(async () => {
    try {
      const r = await api(`/api/songs/${projectId}/website`);
      const d = (await r.json()) as View & { error?: string };
      if (!r.ok || d.error) throw new Error(d.error ?? `The studio answered ${r.status}`);
      setView(d);
    } catch (e) {
      setNote({ ok: false, text: (e as Error).message });
    }
  }, [projectId]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the song's Publish view, read once it is shown
    void load();
  }, [load]);

  async function publish(decided = false) {
    setBusy(true);
    setNote(null);
    try {
      const r = await api(`/api/songs/${projectId}/website`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(decided ? { decided: true, replace: [...useApp] } : {}),
      });
      const d = (await r.json()) as Result & { error?: string };
      if (!r.ok || d.error) throw new Error(d.error ?? `The studio answered ${r.status}`);
      if (d.status === "needs-choice") {
        setConflicts(d.conflicts);
        setUseApp(new Set());
        return;
      }
      setConflicts(null);
      if (d.status === "not-ready") setNote({ ok: false, text: `Still needed: ${d.missing.join(", ")}.` });
      else setNote({ ok: true, text: d.summary, pageUrl: d.pageUrl });
      void load();
      router.refresh(); // the rail's Publish status
    } catch (e) {
      setNote({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  if (!view) return note ? <p className="text-xs text-red-300">{note.text}</p> : null;
  if (!view.forThisArtist) {
    return (
      <div data-publish-other-artist className="text-muted-foreground flex h-40 items-center justify-center rounded-xl border border-dashed text-sm">
        The website ({host(view.siteUrl)}) is {view.artist}&apos;s: songs of other artists are not published there.
      </div>
    );
  }

  const missing = view.checklist.filter((i) => i.level === "required" && !i.done).length;
  const missingItems = view.checklist.filter((i) => i.level === "required" && !i.done);
  const steps = nextSteps(view.checklist, liveItems, !!view.last);
  const open = (st: { tab: string | null; href?: string }) => {
    setBlocked(false);
    if (st.tab) goTo(st.tab);
    else if (st.href) router.push(st.href);
  };
  return (
    <div data-publish className="flex max-w-4xl flex-col gap-5 pb-24">
      <section className="bg-card flex flex-wrap items-center gap-3 rounded-xl border p-4">
        <Globe className="text-brand size-5 shrink-0" />
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className="font-display text-brand text-sm tracking-[0.14em] uppercase">
            Website <span className="text-muted-foreground tracking-normal normal-case">· {host(view.siteUrl)}</span>
          </h2>
          <p className="text-muted-foreground text-xs">
            {missing ? `${missing} thing${missing === 1 ? "" : "s"} still needed before this song can go on the website.` : "Ready: one click puts this song's page on your website (live once the website is built, usually 1 to 3 minutes)."} What you change in the website&apos;s admin is never replaced without asking.
          </p>
        </div>
        <a href={view.pageUrl} target="_blank" rel="noreferrer" className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs underline" data-publish-page>
          The page <ExternalLink className="size-3" />
        </a>
        <SiteVisibilityButton songId={projectId} />
        <Button onClick={() => (view.canPublish ? publish(false) : setBlocked(true))} disabled={busy || !view.ready} data-publish-button>
          {busy ? <Loader2 className="animate-spin" /> : <Upload />} {busy ? "Publishing…" : "Publish"}
        </Button>
      </section>

      <DoNext steps={steps} onOpen={open} />

      <Dialog open={blocked} onOpenChange={setBlocked}>
        <DialogContent data-publish-blocked>
          <DialogHeader>
            <DialogTitle>Before you can publish</DialogTitle>
            <DialogDescription>Do {missingItems.length === 1 ? "this" : "these"} first, then press Publish again.</DialogDescription>
          </DialogHeader>
          <ul className="flex flex-col gap-2">
            {missingItems.map((i) => (
              <li key={i.id} data-blocked-item={i.id} className="flex items-start gap-2 text-sm">
                <Circle className="mt-0.5 size-4 shrink-0 text-amber-300" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-amber-100">{i.label}</span>
                  <span className="text-muted-foreground text-xs">{i.hint}</span>
                </span>
                {i.tab ? (
                  <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => open(i)} data-blocked-open={i.id}>
                    Open <ChevronRight />
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>

      {note ? (
        <p data-publish-result={note.ok ? "ok" : "error"} className={note.ok ? "bg-card rounded-md border p-3 text-sm" : "rounded-md border border-red-400/30 bg-red-400/10 p-3 text-sm text-red-200"}>
          {note.text}{" "}
          {note.pageUrl ? (
            <a href={note.pageUrl} target="_blank" rel="noreferrer" className="text-brand inline-flex items-center gap-1 underline">
              Open the page <ExternalLink className="size-3" />
            </a>
          ) : null}
        </p>
      ) : view.last ? (
        <p data-publish-last className="text-muted-foreground text-xs">
          Last published {when(view.last.at)}: {view.last.summary}
        </p>
      ) : null}
      {/* 15 Dec 2026, Paul ("it says green after seconds"): green only once the website has it. */}
      {view.last?.commitUrl && Date.now() - new Date(view.last.at).getTime() < 30 * 60_000 ? (
        <GoingLive commitUrl={view.last.commitUrl} since={view.last.at} page={view.pageUrl} className="px-1" />
      ) : null}

      {conflicts ? (
        <section data-publish-conflicts className="flex flex-col gap-3 rounded-xl border border-amber-400/30 bg-amber-400/5 p-4">
          <div>
            <h3 className="text-sm font-medium text-amber-100">Changed on the website since the app last sent it</h3>
            <p className="text-muted-foreground text-xs">Pick, for each one, which to keep. Nothing has been sent yet.</p>
          </div>
          <ul className="flex flex-col gap-3">
            {conflicts.map((c) => {
              const app = useApp.has(c.field);
              const pick = (v: boolean) => setUseApp((s) => { const n = new Set(s); if (v) n.add(c.field); else n.delete(c.field); return n; });
              return (
                <li key={c.field} data-conflict={c.field} className="bg-card flex flex-col gap-2 rounded-lg border p-3 text-sm">
                  <span className="font-medium capitalize">{c.label}</span>
                  <div className="grid gap-2 md:grid-cols-2">
                    {[{ v: false, title: "Keep the website's", text: c.site }, { v: true, title: "Use the app's", text: c.app }].map((o) => (
                      <button key={o.title} type="button" onClick={() => pick(o.v)} data-conflict-pick={o.v ? "app" : "site"} aria-pressed={app === o.v} className={cn("flex flex-col gap-1 rounded-md border p-2 text-left text-xs", app === o.v ? "border-brand bg-brand/10" : "hover:bg-accent")}>
                        <span className="font-medium">{o.title}</span>
                        <span className="text-muted-foreground whitespace-pre-line">{short(o.text)}</span>
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="flex gap-2">
            <Button onClick={() => publish(true)} disabled={busy} data-publish-decided>
              {busy ? <Loader2 className="animate-spin" /> : <Upload />} Publish with these choices
            </Button>
            <Button variant="ghost" onClick={() => setConflicts(null)} disabled={busy}>
              Cancel
            </Button>
          </div>
        </section>
      ) : null}

      {!view.ready ? (
        <div data-publish-setup className="text-muted-foreground rounded-md border border-dashed p-3 text-xs leading-relaxed">
          <p className="text-foreground mb-1 font-medium">One-time setup: let the app write to your website</p>
          <ol className="list-decimal space-y-0.5 pl-4">
            <li>
              On GitHub: Settings → Developer settings → Fine-grained tokens → Generate new token. Repository access: only <code>{view.repo}</code>. Permissions: Contents → Read and write.
            </li>
            <li>
              Add a line <code>WEBSITE_GITHUB_TOKEN=…</code> with that token to the file <code>D:\videomaker\.env</code> (not .env.example, which comes from GitHub).
            </li>
            <li>Restart Lyric Studio. The Publish button turns on once the checklist is done.</li>
          </ol>
        </div>
      ) : null}

      <LiveChecklist projectId={projectId} published={view.last?.at ?? null} onItems={setLiveItems} />

      <section data-publish-checklist className="grid gap-4 md:grid-cols-3">
        {LEVELS.map(({ level, title }) => (
          <div key={level} className="bg-card flex flex-col gap-2 rounded-xl border p-3">
            <h3 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">{title}</h3>
            <ul className="flex flex-col gap-2">
              {view.checklist.filter((i) => i.level === level).map((i) => (
                <li key={i.id} data-check={i.id} data-done={i.done} className="flex items-start gap-2 text-sm">
                  {i.done ? <Check className="mt-0.5 size-4 shrink-0 text-emerald-300" /> : <Circle className={cn("mt-0.5 size-4 shrink-0", level === "required" ? "text-amber-300" : "text-muted-foreground")} />}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className={cn(!i.done && level === "required" && "text-amber-100")}>{i.label}</span>
                    {!i.done ? <span className="text-muted-foreground text-xs">{i.hint}</span> : null}
                    {i.id === "video" && view.canvas ? (
                      <span className="mt-1 flex items-center gap-2">
                        <video data-publish-canvas src={`/api/files/${view.canvas.split("/").map(encodeURIComponent).join("/")}`} autoPlay loop muted playsInline className="h-20 w-[2.8rem] rounded bg-black object-cover" />
                        <span className="text-muted-foreground text-xs">The Canvas Publish sends as the page&apos;s moving background</span>
                      </span>
                    ) : null}
                  </span>
                  {!i.done && i.tab ? (
                    <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => goTo(i.tab!)} data-check-fix={i.id}>
                      Open <ChevronRight />
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <p data-publish-stories className="text-muted-foreground rounded-md border border-dashed p-3 text-xs">
        The story behind the song is written and sent in{" "}
        <Link href="/stories" className="text-foreground underline">
          Stories
        </Link>{" "}
        (Website in the menu on the left): the inspiration in one sentence, then the story, with its own Send to website.
      </p>
      <StoryBox projectId={projectId} field="behindTheScenes" title="Behind the scenes" hint="How it was written, recorded or filmed." initial={view.behindTheScenes} onSaved={load} />
    </div>
  );
}

// Ready for the website (12 Dec 2026, Paul): what the LIVE page has, read from the site's repo when Publish opens
// (and again after a publish), so nothing is forgotten: preview, lyrics that light up, hero, real links, Reels'
// links, the story reviewed, bouquet lines, release date and track, a video.
type Live = { status: "checked"; pageUrl: string; items: LiveItem[]; missing: number; movingCover?: MovingCover | null } | { status: "no-token" | "other-artist" };

// The moving cover, as the website shows it (15 Dec 2026, Paul: "so I can't see the hero in Lyric Studio?"): view only.
// The layers come from the website (the song's own, else its EP's, also before the EP page is online) and drift apart
// like on the page: by themselves, slowly, and with the pointer when you hover (top to bottom = scrolling down).
function MovingCoverPreview({ cover }: { cover: MovingCover }) {
  const box = useRef<HTMLDivElement>(null);
  const [p, setP] = useState(0);
  const hover = useRef(false);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      if (!hover.current) setP((1 - Math.cos(((t - t0) / 7000) * 2 * Math.PI)) / 2);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  // The effect (16 Dec 2026): each layer lags the scroll by its depth, like the site's hero (the title nearly still on
  // "Rise over", so the person rises in front of it). Seen from a view that follows at REF, so nothing leaves the box.
  const e = cover.effect;
  const depth = { back: 0.38, title: e === "rise" ? 0.8 : 0.3, middle: cover.scene === "landscape" ? 0.16 : 0.07, front: cover.scene === "face" ? 0.07 : 0 };
  const REF = 0.8, SCROLL = 0.3; // the view's own lag; how far the page scrolls (share of the box)
  const shift = (d: number) => (-p * SCROLL * (REF - d) * 100).toFixed(2);
  const layer = (src: string | undefined, d: number, key: string) =>
    src ? (
      // eslint-disable-next-line @next/next/no-img-element -- the website's own layer
      <img key={key} src={src} alt="" data-moving-layer={key} className="absolute inset-0 size-full object-cover" style={{ transform: `translateY(${shift(d)}%) scale(${key === "back" ? 1.3 : 1.12})`, transformOrigin: "top" }} />
    ) : null;
  const titleText = (ghost: boolean) => (
    <p key={ghost ? "ghost" : "title"} aria-hidden={ghost || undefined} data-moving-title={ghost ? "ghost" : e} className={`absolute inset-x-2 text-center font-serif leading-tight text-white italic drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)] ${e === "sky" ? "top-[6%] text-2xl" : e === "rise" ? "top-[8%] text-xl" : "top-[14%] text-xl"}`} style={{ transform: `translateY(${shift(depth.title)}%)`, opacity: ghost ? 0.35 : 1 }}>
      {cover.title}
    </p>
  );
  const onTop = e === "front" || e === "sky";
  const title = titleText(false);
  return (
    <div
      ref={box}
      data-moving-cover={cover.from}
      title={cover.from === "release" ? "The EP's moving cover, shared by its songs" : "This song's own moving cover"}
      className="relative aspect-[4/5] w-44 shrink-0 overflow-hidden rounded-lg border bg-black"
      onMouseEnter={() => (hover.current = true)}
      onMouseLeave={() => (hover.current = false)}
      onMouseMove={(e) => {
        const r = box.current?.getBoundingClientRect();
        if (r) setP(Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)));
      }}
    >
      {layer(cover.back, depth.back, "back")}
      {onTop ? null : title}
      {layer(cover.middle, depth.middle, "middle")}
      {layer(cover.front, depth.front, "front")}
      {onTop ? title : null}
      {e === "see-through" ? titleText(true) : null}
    </div>
  );
}
// "Do this next" (15 Dec 2026, Paul): the song's steps in order, the next one not done highlighted. Steps marked
// "needed" block Publish; the story, bouquet lines and YouTube link are reminders only.
function DoNext({ steps, onOpen }: { steps: NextStep[]; onOpen: (s: NextStep) => void }) {
  const next = steps.find((s) => !s.done);
  return (
    <section data-do-next className="bg-card flex flex-col gap-2 rounded-xl border p-4">
      <h3 className="text-sm font-medium">
        Do this next <span className="text-muted-foreground text-xs font-normal">· {next ? `step ${steps.indexOf(next) + 1} of ${steps.length}` : "all done"}</span>
      </h3>
      <ol className="flex flex-col gap-1.5">
        {steps.map((st, n) => {
          const current = st === next;
          return (
            <li key={st.id} data-step={st.id} data-done={st.done} data-next={current || undefined} className={cn("flex items-start gap-2 rounded-md px-2 py-1 text-sm", current && "bg-brand/10 ring-brand/40 ring-1")}>
              <span className={cn("mt-0.5 w-4 shrink-0 text-xs tabular-nums", current ? "text-brand" : "text-muted-foreground")}>{n + 1}</span>
              {st.done ? <Check className="mt-0.5 size-4 shrink-0 text-emerald-300" /> : <Circle className={cn("mt-0.5 size-4 shrink-0", st.blocks ? "text-amber-300" : "text-muted-foreground")} />}
              <span className="flex min-w-0 flex-1 flex-col">
                <span>
                  {st.label}
                  {st.blocks && st.id !== "publish" ? <span className="text-muted-foreground text-xs"> · needed to publish</span> : null}
                  {!st.blocks && st.id !== "vocalStem" ? <span className="text-muted-foreground text-xs"> · reminder</span> : null}
                </span>
                {!st.done ? <span className="text-muted-foreground text-xs">{st.hint}</span> : null}
              </span>
              {!st.done && (st.tab || st.href) ? (
                <Button size="sm" variant={current ? "default" : "outline"} className="h-7 px-2 text-xs" onClick={() => onOpen(st)} data-step-open={st.id}>
                  Open <ChevronRight />
                </Button>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function LiveChecklist({ projectId, published, onItems }: { projectId: string; published: string | null; onItems?: (items: LiveItem[] | null) => void }) {
  const goTo = useGoToTab();
  const [live, setLive] = useState<Live | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const check = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api(`/api/songs/${projectId}/website?live=1`);
      const d = (await r.json()) as Live & { error?: string };
      if (!r.ok || d.error) throw new Error(d.error ?? `The studio answered ${r.status}`);
      setLive(d);
      onItems?.(d.status === "checked" ? d.items : null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [projectId, onItems]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the live page once Publish is shown, and after a publish
    void check();
  }, [check, published]);
  // Back to this window or tab (e.g. after pasting a link in Song Details, or after watching the page go live): read again.
  useEffect(() => {
    let last = Date.now();
    const again = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < 15_000) return;
      last = Date.now();
      void check();
    };
    window.addEventListener("focus", again);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.removeEventListener("focus", again);
      document.removeEventListener("visibilitychange", again);
    };
  }, [check]);
  if (live && live.status !== "checked") return null;
  const items = live?.status === "checked" ? live.items : [];
  const pending = items.filter((i) => !i.done && i.pending).length;
  const missing = (live?.status === "checked" ? live.missing : 0) - pending;
  return (
    <section data-live-checklist className="bg-card flex flex-col gap-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="flex-1 text-sm font-medium">
          Ready for the website{" "}
          <span className="text-muted-foreground text-xs font-normal">
            · {!live
              ? "reading the live page…"
              : [missing ? `${missing} to go through on the live page` : "", pending ? `${pending} saved, waiting for Publish` : ""].filter(Boolean).join(" · ") || "the live page has everything"}
          </span>
        </h3>
        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => void check()} disabled={busy} data-live-recheck>
          {busy ? <Loader2 className="animate-spin" /> : <RefreshCw />} Check again
        </Button>
      </div>
      {error ? <p className="text-xs text-red-300">{error}</p> : null}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
      {live?.status === "checked" && live.movingCover ? (
        <figure className="flex flex-col gap-1">
          <MovingCoverPreview cover={live.movingCover} />
          <figcaption className="text-muted-foreground w-44 text-xs">Moving cover{live.movingCover.from === "release" ? ` (the EP's, shared by its songs)` : ""}: hover to scroll it</figcaption>
          <CoverEffectPicker
            className="w-44"
            value={live.movingCover.effect}
            onSite={live.movingCover.onSite}
            target={{ id: projectId, scope: live.movingCover.from === "release" ? "ep" : "song" }}
            onChange={(effect) => setLive((l) => (l?.status === "checked" && l.movingCover ? { ...l, movingCover: { ...l.movingCover, effect } } : l))}
          />
        </figure>
      ) : null}
      <ul className="grid flex-1 gap-x-6 gap-y-2 md:grid-cols-2">
        {items.map((i) => (
          <li key={i.id} data-live={i.id} data-done={i.done} className="flex items-start gap-2 text-sm">
            {i.done ? (
              <Check className="mt-0.5 size-4 shrink-0 text-emerald-300" />
            ) : i.pending ? (
              <Upload className="text-brand mt-0.5 size-4 shrink-0" data-live-pending />
            ) : (
              <Circle className="mt-0.5 size-4 shrink-0 text-amber-300" />
            )}
            <span className="flex min-w-0 flex-1 flex-col">
              <span className={cn(!i.done && !i.pending && "text-amber-100")}>{i.label}</span>
              {!i.done ? <span className="text-muted-foreground text-xs">{i.hint}</span> : null}
            </span>
            {!i.done && i.tab ? (
              <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => goTo(i.tab!)} data-live-fix={i.id}>
                Open <ChevronRight />
              </Button>
            ) : !i.done && i.href ? (
              <Button size="sm" variant="outline" className="h-7 px-2 text-xs" asChild>
                <Link href={i.href}>
                  Open <ChevronRight />
                </Link>
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      </div>
    </section>
  );
}

// A text for the website, saved when the box is left (like every setting of the song).
function StoryBox({ projectId, field, title, hint, initial, onSaved }: { projectId: string; field: "behindTheScenes"; title: string; hint: string; initial: string; onSaved: () => void }) {
  const [text, setText] = useState(initial);
  const saved = useRef(initial);
  const [note, setNote] = useState<string | null>(null);
  async function save() {
    if (text === saved.current) return;
    try {
      const r = await api(`/api/songs/${projectId}/website`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ [field]: text }) });
      const d = (await r.json()) as { error?: string };
      if (!r.ok || d.error) throw new Error(d.error ?? `The studio answered ${r.status}`);
      saved.current = text;
      setNote("Saved. It goes to the website with the next Publish.");
      onSaved();
    } catch (e) {
      setNote((e as Error).message);
    }
  }
  return (
    <section className="flex flex-col gap-1.5" data-story-box={field}>
      <label className="flex flex-col gap-0.5">
        <span className="text-sm font-medium">
          {title} <span className="text-muted-foreground text-xs font-normal">· optional</span>
        </span>
        <span className="text-muted-foreground text-xs">{hint}</span>
      </label>
      <textarea
        value={text}
        onChange={(e) => (setText(e.target.value), setNote(null))}
        onBlur={save}
        rows={4}
        maxLength={20000}
        data-story-input={field}
        className="bg-background border-input focus-visible:ring-brand/40 rounded-md border px-3 py-2 text-sm leading-relaxed outline-none focus-visible:ring-2"
        placeholder="Written at the piano in one evening…"
      />
      {note ? <span className="text-muted-foreground text-xs" data-story-note={field}>{note}</span> : null}
    </section>
  );
}
