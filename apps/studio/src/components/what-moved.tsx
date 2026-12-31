"use client";

import { X } from "lucide-react";
import { useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";

// The help card of the new menu and stages (31 Dec 2026), on the Songs page until it is closed (kept in this browser).
const KEY = "lyric-studio:help:clips-first";
const LINES: [string, string][] = [
  ["Film kit", "Characters, Film looks, Themes, Collections."],
  ["Website", "Stories, Bouquets, Compilations, Playlists, Pinned."],
  ["In a song: Song", "Assets, Lyrics Sync, Song Details."],
  ["In a song: Clips", "Creation, where you make your clips. A new song opens here."],
  ["In a song: Edit", "Storyboard, Shape, Make, Compare looks."],
];

const listeners = new Set<() => void>();
const subscribe = (f: () => void) => (listeners.add(f), () => void listeners.delete(f));
let closedNow = false; // closed on this page, also when the browser keeps nothing
const closed = () => {
  try {
    return closedNow || window.localStorage.getItem(KEY) === "closed";
  } catch {
    return closedNow;
  }
};
function close() {
  closedNow = true;
  try {
    window.localStorage.setItem(KEY, "closed");
  } catch {
    // shown again next time
  }
  listeners.forEach((f) => f());
}

export function WhatMoved() {
  const hidden = useSyncExternalStore(subscribe, closed, () => true); // nothing on the server: no flash once closed
  if (hidden) return null;
  return (
    <section aria-label="Where everything is now" data-what-moved className="bg-card flex flex-col gap-3 rounded-xl border p-4 text-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-medium">Where everything is now</h2>
          <p className="text-muted-foreground">Lyric Studio is arranged around your clips. The screens are the same, and you can open the stages of a song in any order.</p>
        </div>
        <Button size="sm" variant="outline" data-what-moved-close onClick={close}>
          <X /> Got it
        </Button>
      </div>
      <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-[max-content_1fr]">
        {LINES.map(([place, what]) => (
          <div key={place} className="contents">
            <dt className="font-medium">{place}</dt>
            <dd className="text-muted-foreground">{what}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
