"use client";

// A full-screen picture viewer: big picture, zoom (wheel, double-click, + / -), drag to look around, arrows between the
// pictures, a strip of all of them, and Side by side (two pictures, zoomed and moved together, to compare detail).
// Keys: ← → next / previous (in Side by side: the pane last clicked), S side by side, 0 fit, + / - zoom, Esc close.
// Videos too (11 Dec 2026): play / pause (space), a frame back / forward (, and .), a scrub bar; in Side by side
// "Play both" starts the two from the beginning together.
import { ChevronLeft, ChevronRight, Columns2, ExternalLink, Maximize, Minus, Pause, Play, Plus, SkipBack, SkipForward, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

export type ViewerItem = { key: string; src: string; label: string; note?: string; video?: boolean; poster?: string; action?: { label: string; body: Record<string, unknown> } };

const MAX = 8;
const FRAME = 1 / 30;
function restart(v: HTMLVideoElement | null) {
  if (!v) return;
  v.currentTime = 0;
  void v.play();
}
const clamp = (z: number) => Math.min(MAX, Math.max(1, z));

export function PictureViewer({ items, start, split: startSplit = false, onClose, onAction }: { items: ViewerItem[]; start: number; split?: boolean; onClose: () => void; onAction?: (body: Record<string, unknown>) => void }) {
  const n = items.length;
  const [idx, setIdx] = useState<[number, number]>(() => [start, n > 1 ? (start + 1) % n : start]);
  const [split, setSplit] = useState(startSplit && n > 1);
  const [side, setSide] = useState<0 | 1>(0); // the pane the arrows move
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const videos = useRef<(HTMLVideoElement | null)[]>([null, null]);
  const vid = useCallback((s: 0 | 1) => videos.current[s], []);
  const playPause = useCallback((s: 0 | 1) => {
    const v = vid(s);
    if (v) void (v.paused ? v.play() : v.pause());
  }, [vid]);
  const frame = useCallback((s: 0 | 1, d: number) => {
    const v = vid(s);
    if (!v) return;
    v.pause();
    v.currentTime = Math.min(v.duration || 0, Math.max(0, v.currentTime + d * FRAME));
  }, [vid]);
  const playBoth = () => videos.current.forEach(restart);

  const step = useCallback((d: number, which?: 0 | 1) => setIdx((cur) => {
    const s = which ?? side;
    const next: [number, number] = [...cur];
    next[s] = (cur[s] + d + n) % n;
    return next;
  }), [n, side]);
  // Side by side shows a second picture: the next one when both panes would show the same.
  const toggleSplit = useCallback(() => {
    if (n < 2) return;
    setSplit((on) => {
      if (!on) setIdx((cur) => (cur[0] === cur[1] ? [cur[0], (cur[0] + 1) % n] : cur));
      return !on;
    });
  }, [n]);
  const fit = () => (setZoom(1), setPan({ x: 0, y: 0 }));
  // Zoom towards a point (relative to the pane's centre), so what is under the pointer stays there.
  const zoomAt = useCallback((factor: number, px = 0, py = 0) => {
    setZoom((z) => {
      const nz = clamp(z * factor);
      setPan((p) => (nz === 1 ? { x: 0, y: 0 } : { x: px - (px - p.x) * (nz / z), y: py - (py - p.y) * (nz / z) }));
      return nz;
    });
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") step(1);
      else if (e.key === "ArrowLeft") step(-1);
      else if (e.key === "s" || e.key === "S") toggleSplit();
      else if (e.key === "0") {
        setZoom(1);
        setPan({ x: 0, y: 0 });
      }
      else if (e.key === " ") playPause(side);
      else if (e.key === ",") frame(side, -1);
      else if (e.key === ".") frame(side, 1);
      else if (e.key === "+" || e.key === "=") zoomAt(1.4);
      else if (e.key === "-") zoomAt(1 / 1.4);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => (window.removeEventListener("keydown", key), void (document.body.style.overflow = overflow));
  }, [onClose, step, zoomAt, toggleSplit, playPause, frame, side]);

  // The wheel zooms (a non-passive listener, so the page does not scroll behind).
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const pane = (e.target as HTMLElement).closest("[data-viewer-pane]")?.getBoundingClientRect() ?? el.getBoundingClientRect();
      zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - (pane.left + pane.width / 2), e.clientY - (pane.top + pane.height / 2));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [zoomAt]);

  const panes: (0 | 1)[] = split ? [0, 1] : [0];
  const shown = (s: 0 | 1) => items[idx[s]];

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-[#121012]/98 text-white" role="dialog" aria-modal="true" data-picture-viewer>
      <div className="flex items-center gap-2 border-b border-white/10 px-4 py-2 text-sm">
        <span className="min-w-0 flex-1 truncate" data-viewer-title>
          {split ? `${shown(0).label}  ·  ${shown(1).label}` : shown(0).label}
          <span className="ml-2 text-white/50">
            {idx[side] + 1} / {n}
          </span>
        </span>
        {split && shown(0).video && shown(1).video ? (
          <button type="button" onClick={playBoth} className="flex items-center gap-1 rounded px-2 py-1 hover:bg-white/10" title="Start both videos together" data-viewer-play-both>
            <Play className="size-4" /> Play both
          </button>
        ) : null}
        {n > 1 ? (
          <button type="button" onClick={toggleSplit} className={cn("flex items-center gap-1 rounded px-2 py-1 hover:bg-white/10", split && "bg-white/15")} title="Side by side (S)" data-viewer-split>
            <Columns2 className="size-4" /> Side by side
          </button>
        ) : null}
        <button type="button" onClick={() => zoomAt(1 / 1.4)} className="rounded p-1 hover:bg-white/10" title="Zoom out (-)">
          <Minus className="size-4" />
        </button>
        <span className="w-12 text-center text-xs tabular-nums" data-viewer-zoom>
          {Math.round(zoom * 100)}%
        </span>
        <button type="button" onClick={() => zoomAt(1.4)} className="rounded p-1 hover:bg-white/10" title="Zoom in (+)">
          <Plus className="size-4" />
        </button>
        <button type="button" onClick={fit} className="rounded p-1 hover:bg-white/10" title="Fit (0)">
          <Maximize className="size-4" />
        </button>
        <a href={shown(side).src} target="_blank" rel="noreferrer" className="rounded p-1 hover:bg-white/10" title="Open the picture on its own (full size)">
          <ExternalLink className="size-4" />
        </a>
        <button type="button" onClick={onClose} className="rounded p-1 hover:bg-white/10" title="Close (Esc)" data-viewer-close>
          <X className="size-5" />
        </button>
      </div>

      <div ref={stage} className={cn("grid min-h-0 flex-1 gap-1", split ? "grid-cols-2" : "grid-cols-1")}>
        {panes.map((s) => {
          const it = shown(s);
          return (
            <div
              key={s}
              data-viewer-pane={s}
              className={cn("relative min-h-0 overflow-hidden bg-[#1c1a1c] select-none", split && side === s && "ring-1 ring-white/30 ring-inset", zoom > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in")}
              onPointerDown={(e) => {
                setSide(s);
                if (zoom > 1) {
                  drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
                  (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
                }
              }}
              onPointerMove={(e) => drag.current && setPan({ x: drag.current.px + e.clientX - drag.current.x, y: drag.current.py + e.clientY - drag.current.y })}
              onPointerUp={() => (drag.current = null)}
              onDoubleClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                if (zoom > 1) fit();
                else zoomAt(3, e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
              }}
            >
              {it.video ? (
                <video
                  key={it.src}
                  ref={(el) => void (videos.current[s] = el)}
                  src={it.src}
                  poster={it.poster}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="absolute inset-0 m-auto max-h-full max-w-full object-contain"
                  style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: "center" }}
                  data-viewer-video
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element -- the user's own picture, full size
                <img
                  src={it.src}
                  alt={it.label}
                  draggable={false}
                  className="absolute inset-0 m-auto max-h-full max-w-full object-contain"
                  style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: "center", imageRendering: zoom >= 3 ? "pixelated" : "auto" }}
                />
              )}
              {it.video ? <VideoBar get={() => vid(s)} src={it.src} onPlay={() => playPause(s)} onFrame={(d) => frame(s, d)} /> : null}
              {n > 1 ? (
                <>
                  <button type="button" onClick={() => step(-1, s)} className="absolute top-1/2 left-2 -translate-y-1/2 rounded-full bg-black/50 p-2 hover:bg-black/80" title="Previous (←)" onDoubleClick={(e) => e.stopPropagation()} data-viewer-prev>
                    <ChevronLeft className="size-6" />
                  </button>
                  <button type="button" onClick={() => step(1, s)} className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full bg-black/50 p-2 hover:bg-black/80" title="Next (→)" onDoubleClick={(e) => e.stopPropagation()} data-viewer-next>
                    <ChevronRight className="size-6" />
                  </button>
                </>
              ) : null}
              <div className="pointer-events-none absolute inset-x-0 top-0 flex items-end justify-between gap-2 bg-gradient-to-b from-black/70 to-transparent px-3 pt-2 pb-8 text-sm">
                <span>
                  {it.label}
                  {it.note ? <span className="block text-xs text-white/60">{it.note}</span> : null}
                </span>
                {it.action && onAction ? (
                  <button type="button" onClick={() => onAction(it.action!.body)} onDoubleClick={(e) => e.stopPropagation()} className="pointer-events-auto shrink-0 rounded-md bg-white px-3 py-1 text-xs font-medium text-black hover:bg-white/85" data-viewer-action>
                    {it.action.label}
                  </button>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      {n > 1 ? (
        <div className="flex gap-1.5 overflow-x-auto border-t border-white/10 px-3 py-2" data-viewer-strip>
          {items.map((it, i) => (
            <button
              key={it.key}
              type="button"
              title={it.label}
              onClick={() => setIdx((cur) => (side === 0 ? [i, cur[1]] : [cur[0], i]))}
              className={cn("h-16 w-14 shrink-0 overflow-hidden rounded border bg-[#1c1a1c]", i === idx[side] ? "border-white" : i === idx[side === 0 ? 1 : 0] && split ? "border-white/50" : "border-transparent opacity-60 hover:opacity-100")}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- a small copy of the picture (a video's first frame) */}
              <img src={it.video ? (it.poster ?? "") : it.src} alt="" className="size-full object-contain" loading="lazy" />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

// A video's controls: play / pause, a frame back and forward, the time and a scrub bar (polled, the video stays the
// source of truth).
function VideoBar({ get, src, onPlay, onFrame }: { get: () => HTMLVideoElement | null; src: string; onPlay: () => void; onFrame: (d: number) => void }) {
  const [t, setT] = useState({ at: 0, len: 0, paused: false });
  useEffect(() => {
    const tick = setInterval(() => {
      const v = get();
      if (v) setT({ at: v.currentTime, len: v.duration || 0, paused: v.paused });
    }, 100);
    return () => clearInterval(tick);
  }, [get, src]);
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-gradient-to-t from-black/80 to-transparent px-3 pt-6 pb-2 text-xs" onPointerDown={stop} onDoubleClick={stop} data-viewer-videobar>
      <button type="button" onClick={() => onFrame(-1)} className="rounded p-1 hover:bg-white/15" title="A frame back (,)">
        <SkipBack className="size-4" />
      </button>
      <button type="button" onClick={onPlay} className="rounded p-1 hover:bg-white/15" title="Play / pause (space)" data-viewer-playpause>
        {t.paused ? <Play className="size-4" /> : <Pause className="size-4" />}
      </button>
      <button type="button" onClick={() => onFrame(1)} className="rounded p-1 hover:bg-white/15" title="A frame forward (.)" data-viewer-frame-next>
        <SkipForward className="size-4" />
      </button>
      <input
        type="range"
        min={0}
        max={t.len || 1}
        step={1 / 30}
        value={t.at}
        onChange={(e) => {
          const v = get();
          if (v) v.currentTime = Number(e.target.value);
        }}
        className="flex-1 accent-white"
        aria-label="Position"
      />
      <span className="w-24 text-right tabular-nums" data-viewer-time>
        {t.at.toFixed(2)} / {t.len.toFixed(2)} s
      </span>
    </div>
  );
}
