"use client";

import { Eye, Globe, RotateCw, Sparkles, Wrench, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import type { SongCard as Song } from "@lyric/video/library";
import type { RecentSend } from "@lyric/video/website-node";
import { CHIP_TITLE, chipCount, chipState, songSummary, type ChipState } from "@lyric/video/library-status";

import { useGoingLive } from "@/components/going-live";
import { ChecklistIcon, useSongChecks } from "@/components/publish-checks";
import { SongStyleBadge } from "@/components/song-style";
import { StatusBadge } from "@/components/status-badge";
import { api } from "@/lib/api";
import { releasedLabel } from "@/lib/released";
import { FeatureIcon, PlatformMark } from "@/lib/feature-icons";
import { cn } from "@/lib/utils";

const minutes = (ms: number | null) => (ms ? `${Math.floor(ms / 60_000)}:${String(Math.round((ms % 60_000) / 1000)).padStart(2, "0")}` : null);
const when = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

// One colour system everywhere on the card (Step H): grey not made, amber to review, green approved,
// red failed / stopped.
const CHIP_STYLE: Record<ChipState, string> = {
  none: "border-border text-muted-foreground/60",
  rendering: "border-brand/40 bg-brand/10 text-brand animate-pulse",
  ready: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
  review: "border-amber-400/30 bg-amber-400/10 text-amber-300",
  error: "border-red-400/30 bg-red-400/10 text-red-300",
  stopped: "border-red-400/30 bg-red-400/10 text-red-300",
};

// The platforms a card shows: the song's own platforms (song.json "platforms") plus any it already has
// videos for; without its own list every platform, except "Standard" while the song has none of it.
export function cardPlatforms(song: Song) {
  const wanted = song.wanted;
  return song.platforms
    .map((p) => ({ ...p, state: chipState(p) }))
    .filter((p) => (wanted ? wanted.includes(p.name) || p.state !== "none" : p.name !== "standard" || p.state !== "none"));
}

// panel: the "Selected song" panel beside the Songs list: the same facts and buttons, with Open song and its own ×.
// website: the song's page URL on the website, null when it has none yet, undefined for another artist's song.
export function SongCard({ song, website, sent, panel }: { song: Song; website?: string | null; sent?: RecentSend; panel?: { stage: string | null; onClose: () => void } }) {
  // 15 Dec 2026, Paul ("it says green after seconds"): sent in the last half hour, the chip waits for the live site.
  const going = useGoingLive(sent?.commitUrl, sent?.at, sent?.pageUrl).state;
  const hidden = !!useSongChecks(song.id)?.hidden;
  const length = minutes(song.durationMs);
  const platforms = cardPlatforms(song);
  const summary = songSummary(platforms.map((p) => p.state));
  const href = `/songs/${song.id}`;
  const [resumeNote, setResumeNote] = useState<string | null>(null);
  const stopped = platforms.find((p) => p.state === "stopped" && p.resumeFolder);

  async function resume() {
    if (!stopped?.resumeFolder) return;
    setResumeNote("Queuing…");
    const r = await api("/api/runs/resume", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectId: song.id, folder: stopped.resumeFolder }) });
    const body = (await r.json()) as { error?: string };
    setResumeNote(r.ok ? "Queued: see Tasks." : (body.error ?? "Could not resume"));
    if (r.ok) window.dispatchEvent(new Event("lyric-tasks-changed"));
  }

  const action =
    summary.action === "generate" ? (
      <Link href={`${href}?tab=generate`} className={ACTION} data-card-action="generate">
        <Sparkles className="size-3.5" /> Generate
      </Link>
    ) : summary.action === "fix" ? (
      <Link href={`${href}?tab=videos`} className={cn(ACTION, "border-red-400/40 text-red-200")} data-card-action="fix">
        <Wrench className="size-3.5" /> Fix
      </Link>
    ) : summary.action === "resume" ? (
      stopped ? (
        <button type="button" onClick={resume} disabled={!!resumeNote} className={cn(ACTION, "border-red-400/40 text-red-200")} data-card-action="resume">
          <RotateCw className="size-3.5" /> {resumeNote ?? "Resume"}
        </button>
      ) : (
        <Link href={`${href}?tab=videos`} className={cn(ACTION, "border-red-400/40 text-red-200")} data-card-action="fix">
          <Wrench className="size-3.5" /> Fix
        </Link>
      )
    ) : summary.action === "review" ? (
      <Link href={`${href}?tab=videos`} className={cn(ACTION, "border-amber-400/40 text-amber-200")} data-card-action="review">
        <Eye className="size-3.5" /> Review
      </Link>
    ) : null;

  return (
    <div {...(panel ? { "data-song-panel": song.title } : { "data-song": song.title, "data-filters": summary.filters.join(" ") })} className={cn("group bg-card flex flex-col rounded-xl border transition-colors", !panel && "hover:border-brand/40")}>
      {panel ? (
        <div className="flex items-center justify-between px-4 pt-3 pb-2">
          <span className="text-brand text-xs font-semibold tracking-[0.14em] uppercase">Selected song</span>
          <button type="button" data-panel-close onClick={panel.onClose} aria-label="Close the panel" title="Close: a click on a song then opens it" className="text-muted-foreground hover:text-foreground -mr-1 rounded-md p-1">
            <X className="size-4" />
          </button>
        </div>
      ) : null}
      <Link href={href} className={cn("relative block overflow-hidden bg-gradient-to-br from-[#2a1820] via-[#141417] to-[#0b0b0d]", panel ? "mx-4 aspect-[5/4] shrink-0 rounded-lg" : "aspect-square rounded-t-xl")} tabIndex={-1}>
        {song.cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- a local file served by /api/files
          <img src={`/api/files/${song.cover}`} alt="" loading="lazy" className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
        ) : (
          <div className="flex size-full items-center justify-center p-6 text-center">
            <span className="font-display text-brand text-2xl leading-snug tracking-[0.12em] uppercase">{song.title}</span>
          </div>
        )}
      </Link>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <Link href={href} className="min-w-0">
          <h2 className={cn("line-clamp-2 leading-snug", panel ? "text-2xl" : "font-sans text-base font-semibold")} title={song.title}>
            {song.title}
          </h2>
          {/* 9 Dec 2026 (Paul): artist · EP (when the song has one) · length on one line (other artists will come); the
              release date always on its own line, so every card reads the same. */}
          {(() => {
            const line = [song.artist, song.ep, length].filter(Boolean).join(" · ");
            return (
              <p className="text-muted-foreground truncate text-xs" title={line}>
                {line}
              </p>
            );
          })()}
          <p data-card-released className="text-muted-foreground truncate text-xs">
            {song.released ? `Released ${releasedLabel(song.released)}` : "No release date"}
          </p>
          {/* Song style (song-style.ts), always named: Paul's three levels; then the theme and Film look. */}
          {song.songStyle ? (
            <p className="text-muted-foreground mt-0.5 flex items-center gap-1 truncate text-[11px]">
              <SongStyleBadge style={song.songStyle} className={song.songStyle === "film" ? "text-sky-300" : song.songStyle === "singing" ? "text-violet-300" : ""} />
              {song.theme || song.filmLook || song.styleCode ? <span aria-hidden>·</span> : null}
              {song.theme ? (
                <span data-card-theme={song.theme} className="flex min-w-0 items-center gap-1 truncate" title={`Theme: ${song.theme} (Shape → Theme to change it)`}>
                  <FeatureIcon feature="theme" className="size-3 shrink-0" /> <span className="truncate">{song.theme}</span>
                </span>
              ) : null}
              {song.filmLook ? (
                <span data-card-film-look={song.filmLook} className="flex min-w-0 items-center gap-1 truncate" title={`Film look: ${song.filmLook} (Clips → Creation to change it)`}>
                  {song.theme ? <span aria-hidden>·</span> : null}
                  <FeatureIcon feature="filmLook" className="size-3 shrink-0" /> <span className="truncate">{song.filmLook}</span>
                </span>
              ) : null}
              {song.styleCode ? (
                <span data-card-style-code className="shrink-0" title={`Style code: ${song.styleCode} (Clips → Creation to change it)`}>
                  {song.theme || song.filmLook ? <span aria-hidden>· </span> : null}Style code
                </span>
              ) : null}
            </p>
          ) : null}
        </Link>
        {panel ? (
          <>
            <Link href={href} data-panel-open className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-md py-2 text-center text-sm font-semibold">
              Open song
            </Link>
            <p className="flex justify-between border-t pt-3 text-xs">
              Stage <span className="text-muted-foreground">{panel.stage ?? "Not opened yet"}</span>
            </p>
          </>
        ) : null}
        <p className={cn("text-xs", summary.errors ? "text-red-300" : summary.review ? "text-amber-200" : summary.ready ? "text-emerald-300" : "text-muted-foreground")} data-summary>
          {summary.text}
        </p>
        <ul className="flex flex-wrap gap-1.5" aria-label="Videos per platform">
          {platforms.map((p) => {
            const chip = (
              <>
                <PlatformMark platform={p.name} />
                <span>{p.label}</span>
                <span className="font-medium tabular-nums">{chipCount(p, p.state)}</span>
              </>
            );
            return (
              <li key={p.name} data-platform={p.name} data-state={p.state}>
                {p.state === "error" || p.state === "stopped" ? (
                  <StatusBadge
                    status={p.state === "error" ? "FAILED" : "interrupted"}
                    details={p.details}
                    resumeCommand={p.resumeCommand}
                    resume={p.resumeFolder ? { projectId: song.id, folder: p.resumeFolder } : null}
                    heading={`${p.label}: ${CHIP_TITLE[p.state]}`}
                    className={cn("gap-1.5 whitespace-nowrap", CHIP_STYLE[p.state])}
                  >
                    {chip}
                  </StatusBadge>
                ) : (
                  <span title={`${p.label}: ${CHIP_TITLE[p.state]}${p.state === "review" ? ` (${p.videos} video${p.videos === 1 ? "" : "s"})` : p.state === "ready" ? ` (${p.approved} approved)` : ""}`} className={cn("flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] whitespace-nowrap", CHIP_STYLE[p.state])}>
                    {chip}
                  </span>
                )}
              </li>
            );
          })}
          {website !== undefined ? (
            <li data-website={hidden ? "hidden" : going === "pending" ? "going-live" : going === "failed" ? "not-updated" : website ? "published" : "none"}>
              {hidden ? (
                <Link href={`/songs/${song.id}?tab=publish`} title="Hidden from the website: Show on website in Publish brings it back" className={cn("flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] whitespace-nowrap", CHIP_STYLE.none)}>
                  <Globe className="size-3" /> Hidden
                </Link>
              ) : going === "pending" || going === "failed" ? (
                <Link href={`/songs/${song.id}?tab=publish`} title={going === "pending" ? "Sent: the website is being built (usually 1 to 3 minutes)" : "The website didn't update: the build failed or has not finished. Open Publish"} className={cn("flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] whitespace-nowrap", going === "pending" ? "border-amber-400/40 text-amber-200" : "border-red-400/40 text-red-200")}>
                  <Globe className="size-3" /> {going === "pending" ? "Going live…" : "Website ✗"}
                </Link>
              ) : website ? (
                <a href={website} target="_blank" rel="noreferrer" title="On the website: open the song's page" className={cn("flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] whitespace-nowrap", CHIP_STYLE.ready)}>
                  <Globe className="size-3" /> Website <span className="font-medium">✓</span>
                </a>
              ) : (
                <Link href={`/songs/${song.id}?tab=publish`} title="Not on the website yet: open Publish" className={cn("flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] whitespace-nowrap", CHIP_STYLE.none)}>
                  <Globe className="size-3" /> Website <span className="font-medium">—</span>
                </Link>
              )}
            </li>
          ) : null}
          {website !== undefined ? (
            <li>
              <ChecklistIcon songId={song.id} title={song.title} />
            </li>
          ) : null}
        </ul>
        {/* No "Same cover as …" line (12 Dec 2026, Paul): the songs of an EP share its cover on purpose. */}
        <div className="mt-auto flex items-center justify-between gap-2">
          <p className="text-muted-foreground text-[11px]">{song.lastRun ? `Last made ${when(song.lastRun)}` : `Added ${when(song.createdAt)}`}</p>
          {action}
        </div>
      </div>
    </div>
  );
}

const ACTION = "border-border hover:bg-accent flex items-center gap-1 rounded-md border px-2 py-1 text-xs whitespace-nowrap";
