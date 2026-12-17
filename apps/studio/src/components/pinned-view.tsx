"use client";

// Pinned (17 Dec 2026, Paul: "put forward certain EPs or songs like Instagram reel pin to profile", "like the seasonal
// calendar which EP or songs fit the mood"): the EPs and songs the website's home page shows first, with a pin, at most
// 3. "All year" when no season is on; each season puts its own first while it is on. Send to website makes it live.
import { ArrowLeft, ArrowRight, ExternalLink, Pin, Plus, Send, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { MAX_PINS, overlaps, pinsOn, type PinSeason, type SitePins } from "@lyric/video/site-pins";
import type { PinChoice, PinsView } from "@lyric/video/site-pins-node";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const fmt = (md: string) => `${Number(md.slice(3))} ${MONTHS[Number(md.slice(0, 2)) - 1]}`;

function MonthDay({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const m = Number(value.slice(0, 2)) || 1;
  const d = Number(value.slice(3)) || 1;
  const set = (mm: number, dd: number) => onChange(`${String(mm).padStart(2, "0")}-${String(Math.min(dd, DAYS[mm - 1])).padStart(2, "0")}`);
  const cls = "bg-background h-8 rounded-md border px-1.5 text-sm";
  return (
    <span className="flex items-center gap-1" aria-label={label}>
      <select className={cls} value={d} onChange={(e) => set(m, Number(e.target.value))}>
        {Array.from({ length: DAYS[m - 1] }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
      </select>
      <select className={cls} value={m} onChange={(e) => set(Number(e.target.value), d)}>
        {MONTHS.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
      </select>
    </span>
  );
}

function PinList({ refs, choices, onChange }: { refs: string[]; choices: Map<string, PinChoice>; onChange: (r: string[]) => void }) {
  const all = [...choices.values()];
  const move = (i: number, by: number) => { const n = [...refs]; [n[i], n[i + by]] = [n[i + by], n[i]]; onChange(n); };
  return (
    <div className="flex flex-wrap items-stretch gap-3">
      {refs.map((r, i) => {
        const c = choices.get(r);
        return (
          <div key={r} className="bg-background/60 flex w-36 flex-col overflow-hidden rounded-lg border" data-pin={r}>
            <div className="relative aspect-square bg-gradient-to-br from-[#2a1820] via-[#141417] to-[#0b0b0d]">
              {/* eslint-disable-next-line @next/next/no-img-element -- the site's or the library's cover */}
              {c?.cover ? <img src={c.cover} alt="" className="size-full object-cover" /> : null}
              <span className="absolute top-1.5 left-1.5 flex size-6 items-center justify-center rounded-full bg-black/70"><Pin className="size-3.5 text-yellow-200" /></span>
              <button type="button" title="Unpin" onClick={() => onChange(refs.filter((x) => x !== r))} className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-black/70 hover:bg-black" data-unpin={r}><X className="size-3.5" /></button>
            </div>
            <div className="flex flex-1 flex-col gap-0.5 p-2">
              <span className="line-clamp-2 text-xs font-medium">{c?.title ?? r}</span>
              <span className="text-muted-foreground text-[11px]">{c ? c.sub : "Not on the website (left out)"}</span>
              <span className="mt-auto flex justify-between pt-1">
                <button type="button" disabled={i === 0} onClick={() => move(i, -1)} className="text-muted-foreground hover:text-foreground disabled:opacity-30" title="Earlier"><ArrowLeft className="size-3.5" /></button>
                <button type="button" disabled={i === refs.length - 1} onClick={() => move(i, 1)} className="text-muted-foreground hover:text-foreground disabled:opacity-30" title="Later"><ArrowRight className="size-3.5" /></button>
              </span>
            </div>
          </div>
        );
      })}
      {refs.length < MAX_PINS ? (
        <label className="text-muted-foreground hover:border-brand/50 flex w-36 flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-2 text-xs">
          <Plus className="size-5" /> Pin an EP or song
          <select className="bg-background text-foreground h-8 w-full rounded-md border px-1 text-xs" value="" onChange={(e) => e.target.value && onChange([...refs, e.target.value])} data-add-pin>
            <option value="">Choose…</option>
            <optgroup label="EPs and albums">
              {all.filter((c) => c.kind === "release" && !refs.includes(c.ref)).map((c) => <option key={c.ref} value={c.ref}>{c.title}</option>)}
            </optgroup>
            <optgroup label="Songs">
              {all.filter((c) => c.kind === "song" && !refs.includes(c.ref)).map((c) => <option key={c.ref} value={c.ref}>{c.title}</option>)}
            </optgroup>
          </select>
        </label>
      ) : null}
    </div>
  );
}

export function PinnedView() {
  const [view, setView] = useState<PinsView | null>(null);
  const [pins, setPins] = useState<SitePins | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<{ summary: string; commitUrl: string | null } | null>(null);
  const take = (v: PinsView) => { setView(v); setPins(v.pins); };
  useEffect(() => {
    api("/api/site-pins", { cache: "no-store" }).then(async (r) => {
      const d = (await r.json()) as PinsView & { error?: string };
      if (!r.ok || d.error) throw new Error(d.error ?? `The studio answered ${r.status}`);
      take(d);
    }).catch((e: Error) => setError(e.message));
  }, []);
  const choices = useMemo(() => new Map((view?.choices ?? []).map((c) => [c.ref, c])), [view]);
  const dirty = !!view && !!pins && JSON.stringify(pins) !== JSON.stringify(view.pins);
  const now = view && pins ? pinsOn(pins, view.today) : null;
  const both = pins ? overlaps(pins) : [];
  const setSeason = (i: number, change: Partial<PinSeason>) => setPins((p) => p && { ...p, seasons: p.seasons.map((s, j) => (j === i ? { ...s, ...change } : s)) });
  const send = async () => {
    setBusy(true); setError(null); setSent(null);
    try {
      const r = await api("/api/site-pins", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pins }) });
      const d = (await r.json()) as { error?: string; summary: string; commitUrl: string | null; view: PinsView };
      if (!r.ok || d.error) throw new Error(d.error ?? "Not sent");
      take(d.view);
      setSent({ summary: d.summary, commitUrl: d.commitUrl });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl">Pinned</h1>
          <p className="text-muted-foreground max-w-3xl text-sm">
            The EPs and songs your website&apos;s home page shows first, with a pin, like pinned posts on Instagram (up to {MAX_PINS}). A season puts its own pins first while it is on, by each visitor&apos;s own date; the rest of the year the All year pins show.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {view ? <a href={view.siteUrl} target="_blank" rel="noreferrer" className="text-muted-foreground hover:text-foreground flex items-center gap-1 text-sm">Website <ExternalLink className="size-3.5" /></a> : null}
          <Button onClick={() => void send()} disabled={!pins || busy || (!dirty && !!view?.onSite)} data-send-pins>
            <Send /> {busy ? "Sending…" : "Send to website"}
          </Button>
        </div>
      </div>
      {error ? <p className="rounded-md border border-red-400/30 bg-red-400/10 px-4 py-2 text-sm text-red-200">{error}</p> : null}
      {sent ? (
        <p className="rounded-md border border-emerald-400/30 bg-emerald-400/10 px-4 py-2 text-sm text-emerald-200" data-pins-sent>
          {sent.summary} {sent.commitUrl ? <a className="underline" href={sent.commitUrl} target="_blank" rel="noreferrer">See the change</a> : null}
        </p>
      ) : null}
      {!view || !pins ? (
        !error ? <p className="text-muted-foreground text-sm">Reading the website (about 10 seconds)…</p> : null
      ) : (
        <>
          <div className="bg-card flex flex-col gap-1 rounded-xl border p-4 text-sm" data-pins-now>
            <span>
              <span className="text-muted-foreground">Today ({fmt(view.today)}){now?.seasons.length ? `, ${now.seasons.join(" and ")}` : ""}: </span>
              {now?.refs.length ? now.refs.map((r) => choices.get(r)?.title ?? r).join(", ") : "nothing pinned"}
            </span>
            <span className={cn("text-xs", dirty || !view.onSite ? "text-brand" : "text-emerald-300")} data-pins-state>
              {!view.onSite && !dirty ? "A first calendar suggested by mood: change it as you like; nothing is on the website before Send to website." : dirty ? "Changed here: Send to website to make it live." : "This is what the website has."}
            </span>
          </div>

          <section className="bg-card flex flex-col gap-3 rounded-xl border p-4" data-pins-always>
            <h2 className="text-base">All year <span className="text-muted-foreground text-xs font-normal">· when no season is on, and after a season&apos;s own pins</span></h2>
            <PinList refs={pins.always} choices={choices} onChange={(always) => setPins({ ...pins, always })} />
          </section>

          {pins.seasons.map((s, i) => (
            <section key={i} className="bg-card flex flex-col gap-3 rounded-xl border p-4" data-pins-season={s.name}>
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <Input className="h-8 w-48" value={s.name} onChange={(e) => setSeason(i, { name: e.target.value })} placeholder="Season name" />
                <span className="text-muted-foreground">from</span>
                <MonthDay label="starts" value={s.from} onChange={(from) => setSeason(i, { from })} />
                <span className="text-muted-foreground">to</span>
                <MonthDay label="ends" value={s.to} onChange={(to) => setSeason(i, { to })} />
                {now?.seasons.includes(s.name) ? <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-xs text-emerald-300">on now</span> : null}
                <button type="button" title="Remove this season" className="text-muted-foreground ml-auto hover:text-red-300" onClick={() => setPins({ ...pins, seasons: pins.seasons.filter((_, j) => j !== i) })}><Trash2 className="size-4" /></button>
              </div>
              <PinList refs={s.pins} choices={choices} onChange={(r) => setSeason(i, { pins: r })} />
            </section>
          ))}
          {both.length ? <p className="text-muted-foreground text-xs">{both.map(([a, b]) => `${a} and ${b} overlap: on those days ${a}'s pins come first.`).join(" ")}</p> : null}
          <div>
            <Button variant="outline" onClick={() => setPins({ ...pins, seasons: [...pins.seasons, { key: "", name: "New season", from: view.today, to: view.today, pins: [] }] })} data-add-season>
              <Plus /> Add a season
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
