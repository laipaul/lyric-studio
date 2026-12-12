"use client";

import { ArrowLeft, Check, ClipboardCopy, Download, Ear, Headphones, RefreshCw, Sparkles, Trash2, Upload, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

import type { Indicator, Level, Review } from "@lyric/video/soundcheck";
import type { SoundCheckRow, SoundCheckSong } from "@lyric/video/soundcheck-node";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { FeatureIcon } from "@/lib/feature-icons";
import { cn } from "@/lib/utils";

// Sound Check (12 Dec 2026, agreed with Paul, Jen (ChatGPT) and Gemini): every master measured, and four separate
// indicators per song. Measured facts, estimates and opinions stay apart on screen: facts in plain numbers,
// estimates marked "estimate", possible AI artefacts marked "to confirm by ear".

type ListData = { rows: SoundCheckRow[]; updatedAt: string | null; root: string; audienceImportedAt: string | null; running: boolean };

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await api(url, { cache: "no-store", ...init });
  const d = (await r.json()) as T & { error?: string };
  if (!r.ok || d.error) throw new Error(d.error ?? `The studio answered ${r.status}`);
  return d;
}
const post = <T,>(url: string, body: unknown) => call<T>(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const fmt = (v: number | null | undefined, d = 1) => (v === null || v === undefined || !Number.isFinite(v) ? "–" : v.toFixed(d));

const LEVEL_STYLE: Record<Level, string> = {
  High: "bg-emerald-400/15 text-emerald-200 border-emerald-400/30",
  Medium: "bg-amber-400/10 text-amber-200 border-amber-400/30",
  Low: "bg-red-400/10 text-red-200 border-red-400/30",
  Unknown: "text-muted-foreground border-border",
};
function LevelChip({ i }: { i: Indicator }) {
  return (
    <span title={i.from} className={cn("inline-flex min-w-16 justify-center rounded-full border px-2 py-0.5 text-xs", LEVEL_STYLE[i.level])}>
      {i.level === "Unknown" ? "–" : `${i.level}${i.percent !== null ? ` ${i.percent}` : ""}`}
    </span>
  );
}

// ---- the list --------------------------------------------------------------------------------------

type Filter = "all" | "action" | "listen" | "reviewed" | "notReviewed";
type Sort = "song" | "lufs" | "truePeak" | "lra" | "technical" | "ai" | "released";

export function SoundCheckList() {
  const [data, setData] = useState<ListData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ by: Sort; up: boolean }>({ by: "song", up: true });
  const [pasting, setPasting] = useState(false);
  const [spotifyHelp, setSpotifyHelp] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const load = () => call<ListData>("/api/soundcheck").then(setData).catch((e: Error) => setError(e.message));
  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    if (!data?.running) return;
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [data?.running]);

  const rows = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    const list = data.rows.filter((r) => {
      if (r.status === "no audio") return false; // album-art and other folders without a song
      if (q && !r.folder.toLowerCase().includes(q)) return false;
      if (filter === "action") return !!r.action;
      if (filter === "listen") return r.hints > 0;
      if (filter === "reviewed") return r.reviews > 0;
      if (filter === "notReviewed") return r.status === "measured" && r.reviews === 0;
      return true;
    });
    const val = (r: SoundCheckRow): number | string => (sort.by === "song" ? r.folder.toLowerCase() : sort.by === "released" ? r.released ?? "" : ((sort.by === "truePeak" ? r.truePeak : sort.by === "lufs" ? r.lufs : sort.by === "lra" ? r.lra : sort.by === "technical" ? r.technical : r.ai) ?? -999));
    return [...list].sort((a, b) => (val(a) < val(b) ? -1 : val(a) > val(b) ? 1 : 0) * (sort.up ? 1 : -1));
  }, [data, filter, query, sort]);

  const measured = data?.rows.filter((r) => r.status === "measured").length ?? 0;
  const counts = data ? { action: data.rows.filter((r) => r.action).length, listen: data.rows.filter((r) => r.hints > 0).length, reviewed: data.rows.filter((r) => r.reviews > 0).length } : null;

  async function audit() {
    try {
      await post("/api/soundcheck", { audit: true });
      setNote("Measuring the songs not measured yet. This page updates by itself.");
      void load();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function importCsv(file: File) {
    try {
      const r = await post<{ rows: number; matched: number; unmatched: string[] }>("/api/soundcheck", { audience: await file.text(), file: file.name });
      setNote(`Spotify numbers imported: ${r.rows} songs, ${r.matched} matched to your masters.${r.unmatched.length ? ` Not matched: ${r.unmatched.slice(0, 8).join(", ")}${r.unmatched.length > 8 ? "…" : ""}` : ""}`);
      void load();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const head = (by: Sort, label: string, right = true) => (
    <th className={cn("cursor-pointer px-2 py-2 font-normal select-none", right && "text-right")} onClick={() => setSort((s) => ({ by, up: s.by === by ? !s.up : true }))}>
      {label}
      {sort.by === by ? (sort.up ? " ↑" : " ↓") : ""}
    </th>
  );

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 p-8" data-soundcheck>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-3xl">
            <FeatureIcon feature="soundCheck" className="size-6" /> Sound Check
          </h1>
          <p className="text-muted-foreground max-w-3xl text-sm">
            Every master measured, and four separate questions per song: how good is the song, how good is the recording, how strongly listeners connect, and has it had a fair chance. Your masters are only read, never changed.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => void audit()} disabled={data?.running} data-audit>
            <RefreshCw className={cn("size-4", data?.running && "animate-spin")} /> {data?.running ? "Measuring…" : "Measure new songs"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setSpotifyHelp(true)} data-spotify>
            <Upload className="size-4" /> Spotify numbers
          </Button>
          <Button variant="outline" size="sm" onClick={() => setPasting(true)} data-paste-review>
            <ClipboardCopy className="size-4" /> Paste a review
          </Button>
          <Button variant="outline" size="sm" asChild>
            <a href="/api/soundcheck?export=reviews" data-export>
              <Download className="size-4" /> Export reviews
            </a>
          </Button>
          <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && void importCsv(e.target.files[0])} />
        </div>
      </div>
      {error ? <p className="rounded-md border border-red-400/30 bg-red-400/10 px-4 py-2 text-sm text-red-200">{error}</p> : null}
      {note ? <p className="rounded-md border border-sky-400/30 bg-sky-400/10 px-4 py-2 text-sm text-sky-100">{note}</p> : null}
      {!data ? (
        <p className="text-muted-foreground text-sm">Loading…</p>
      ) : !data.rows.length ? (
        <p className="text-muted-foreground text-sm">Nothing measured yet. Press Measure new songs: every song folder of {data.root} is measured (about 10 minutes for 300 songs).</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {(
              [
                ["all", `All ${data.rows.filter((r) => r.status !== "no audio").length}`],
                ["action", `With a suggested action ${counts?.action ?? 0}`],
                ["listen", `Something to listen for ${counts?.listen ?? 0}`],
                ["reviewed", `Reviewed ${counts?.reviewed ?? 0}`],
                ["notReviewed", "Not reviewed yet"],
              ] as [Filter, string][]
            ).map(([f, label]) => (
              <button key={f} type="button" onClick={() => setFilter(f)} className={cn("rounded-full border px-3 py-1", filter === f ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground")}>
                {label}
              </button>
            ))}
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a song" className="ml-auto h-8 w-56" />
          </div>
          <p className="text-muted-foreground text-xs">
            {measured} songs measured ({data.rows.filter((r) => r.status === "no audio").length} folders without audio, such as album art, are left out; {data.rows.filter((r) => r.status === "failed").length} could not be read){data.updatedAt ? ` (last run ${data.updatedAt.replace("T", " ").slice(0, 16)})` : ""}. Spotify numbers: {data.audienceImportedAt ? `imported ${data.audienceImportedAt.slice(0, 10)}` : "not imported yet"}. Hover an indicator to see what it is built from.
          </p>
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm" data-soundcheck-table>
              <thead className="text-muted-foreground bg-card text-xs">
                <tr>
                  {head("song", "Song", false)}
                  {head("lufs", "Loudness LUFS")}
                  {head("truePeak", "True peak dBTP")}
                  {head("lra", "Range LU")}
                  {head("technical", "Technical /10")}
                  {head("ai", "AI artefacts /5*")}
                  <th className="px-2 py-2 text-center font-normal">Artistic</th>
                  <th className="px-2 py-2 text-center font-normal">Production</th>
                  <th className="px-2 py-2 text-center font-normal">Audience</th>
                  <th className="px-2 py-2 text-center font-normal">Exposure</th>
                  <th className="px-2 py-2 text-left font-normal">Suggested action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} className="hover:bg-accent/40 border-t" data-soundcheck-row={r.key}>
                    <td className="px-2 py-1.5">
                      <Link href={`/soundcheck/${r.key}`} className="hover:text-brand font-medium">
                        {r.folder}
                      </Link>
                      <div className="text-muted-foreground text-xs">
                        {r.status !== "measured" ? r.status : [r.platform, r.released ? `released ${r.released}` : null, r.reviews ? `${r.reviews} review${r.reviews > 1 ? "s" : ""}` : null].filter(Boolean).join(" · ")}
                      </div>
                    </td>
                    <td className="px-2 text-right tabular-nums">{fmt(r.lufs)}</td>
                    <td className={cn("px-2 text-right tabular-nums", (r.truePeak ?? -9) > 0 && "text-red-300")}>{fmt(r.truePeak)}</td>
                    <td className="px-2 text-right tabular-nums">{fmt(r.lra)}</td>
                    <td className="px-2 text-right tabular-nums">{fmt(r.technical)}</td>
                    <td className="px-2 text-right tabular-nums">
                      {fmt(r.ai)}
                      {r.hints ? <span className="text-amber-300" title="possible artefacts to confirm by ear"> · {r.hints}</span> : null}
                    </td>
                    <td className="px-2 text-center"><LevelChip i={r.artistic} /></td>
                    <td className="px-2 text-center"><LevelChip i={r.production} /></td>
                    <td className="px-2 text-center"><LevelChip i={r.response} /></td>
                    <td className="px-2 text-center"><LevelChip i={r.exposure} /></td>
                    <td className="px-2 text-xs">{r.action ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-muted-foreground text-xs">* Measured hints of possible AI artefacts: provisional until you (or Gemini) confirm them by ear. Technical and AI points are Claude's share (15 of 100); the rest comes from listening reviews and your own score.</p>
        </>
      )}
      <PasteDialog open={pasting} onClose={() => setPasting(false)} onDone={(m) => (setNote(m), void load())} />
      <Dialog open={spotifyHelp} onOpenChange={setSpotifyHelp}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Spotify for Artists numbers</DialogTitle>
            <DialogDescription>For the Audience and Exposure indicators. Your streaming numbers are never shown to Gemini.</DialogDescription>
          </DialogHeader>
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            <li>Open artists.spotify.com on your computer and sign in.</li>
            <li>Click <b>Music</b>, then <b>Songs</b>.</li>
            <li>Set the period to <b>Since 2015</b> (all time), so every song counts the same way.</li>
            <li>Click the download icon next to the table: a .csv file is saved.</li>
            <li>Choose that file below.</li>
          </ol>
          <Button onClick={() => (setSpotifyHelp(false), fileRef.current?.click())}>
            <Upload className="size-4" /> Choose the .csv file
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PasteDialog({ open, onClose, onDone, songKey }: { open: boolean; onClose: () => void; onDone: (message: string) => void; songKey?: string }) {
  const [text, setText] = useState("");
  const [who, setWho] = useState<"jen" | "listened" | "notBlind">("jen");
  const [error, setError] = useState<string | null>(null);
  async function save() {
    setError(null);
    try {
      if (songKey && who === "jen") {
        await post(`/api/soundcheck/${songKey}`, { action: "jen-answer", text });
        onDone("Jen's answer is saved on this song.");
      } else {
        const r = await post<{ added: { song: string }[]; unknown: string[] }>("/api/soundcheck", {
          import: text,
          ...(who === "jen" ? { reviewer: "Jen (artistic director)", blind: false, basis: "lyrics" } : who === "notBlind" ? { blind: false, basis: "listened" } : { blind: true, basis: "listened" }),
        });
        onDone(`${r.added.length} review${r.added.length === 1 ? "" : "s"} saved${r.added.length ? ` (${r.added.map((a) => a.song).join(", ")})` : ""}.${r.unknown.length ? ` No song found for: ${r.unknown.join(", ")}.` : ""}`);
      }
      setText("");
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{songKey ? "Paste Jen's answer or a review" : "Paste a review"}</DialogTitle>
          <DialogDescription>Paste the answer as it is: words, a JSON block, or both. Reviews by ear count in the scores; Jen's notes are kept next to them but do not count, because she cannot hear the song.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2 text-sm">
          {(
            [
              ["jen", "Jen (artistic director)"],
              ["listened", "A blind listening review"],
              ["notBlind", "A listening review that saw the numbers first"],
            ] as const
          ).map(([k, label]) => (
            <button key={k} type="button" onClick={() => setWho(k)} className={cn("rounded-full border px-3 py-1", who === k ? "bg-accent" : "text-muted-foreground")}>
              {label}
            </button>
          ))}
        </div>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={12} className="bg-background w-full rounded-md border p-2 font-mono text-xs" placeholder={'{"song": "Wedding Day", "scores": {"melody": 8, ...}, "observations": [{"at": "2:42-2:57", "note": "..."}]}'} data-paste-text />
        {error ? <p className="text-sm text-red-300">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void save()} disabled={!text.trim()} data-paste-save>Save</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---- one song --------------------------------------------------------------------------------------

function Section({ title, sub, children, ...rest }: { title: string; sub?: string; children: React.ReactNode } & Record<`data-${string}`, string | boolean>) {
  return (
    <section className="bg-card flex flex-col gap-3 rounded-xl border p-5" {...rest}>
      <div>
        <h2 className="text-lg">{title}</h2>
        {sub ? <p className="text-muted-foreground text-xs">{sub}</p> : null}
      </div>
      {children}
    </section>
  );
}
function Fact({ label, value, ok }: { label: string; value: string; ok?: boolean | null }) {
  return (
    <div className="rounded-md border px-3 py-2">
      <div className="text-muted-foreground text-xs">{label}</div>
      <div className={cn("tabular-nums", ok === false && "text-amber-200")}>{value}</div>
    </div>
  );
}

function Curve({ s }: { s: SoundCheckSong }) {
  const c = s.facts?.facts.curve ?? [];
  if (c.length < 5) return null;
  const W = 1000;
  const H = 140;
  const lo = -40;
  const hi = -6;
  const x = (t: number) => (t / c.length) * W;
  const y = (v: number) => H - ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * H;
  const pts = c.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const integ = s.facts!.facts.loudness.integratedLufs;
  return (
    <div className="flex flex-col gap-1">
      <svg viewBox={`0 0 ${W} ${H + 16}`} className="w-full" data-curve>
        {s.moments.map((m) => (
          <rect key={m.kind + m.start} x={x(m.start)} y={0} width={Math.max(2, x(m.end) - x(m.start))} height={H} className={m.kind === "withdrawal" ? "fill-sky-400/15" : "fill-amber-300/15"} />
        ))}
        <line x1={0} x2={W} y1={y(integ)} y2={y(integ)} className="stroke-muted-foreground" strokeDasharray="4 4" strokeWidth={1} />
        <polyline points={pts} fill="none" className="stroke-brand" strokeWidth={1.6} />
        {Array.from({ length: Math.floor(c.length / 30) + 1 }, (_, i) => i * 30).map((t) => (
          <text key={t} x={x(t)} y={H + 13} className="fill-muted-foreground text-[11px]">
            {clock(t)}
          </text>
        ))}
      </svg>
      <p className="text-muted-foreground text-xs">Loudness second by second (LUFS). Dashed: the song's overall loudness ({fmt(integ)}). Shaded: the moments below.</p>
    </div>
  );
}

const STATE_LABEL = { running: "working…", failed: "failed" };

export function SoundCheckSongView({ songKey }: { songKey: string }) {
  const [s, setS] = useState<SoundCheckSong | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [pasting, setPasting] = useState(false);
  const [paul, setPaul] = useState<string>("");
  const [paulNote, setPaulNote] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const load = () =>
    call<SoundCheckSong>(`/api/soundcheck/${songKey}`)
      .then((d) => {
        setS(d);
        setPaul(d.data.paul?.score === null || d.data.paul?.score === undefined ? "" : String(d.data.paul.score));
        setPaulNote(d.data.paul?.note ?? "");
        setAnswers(d.data.history ?? {});
      })
      .catch((e: Error) => setError(e.message));
  useEffect(() => {
    void load();
  }, [songKey]);
  const busy = s?.data.gemini?.state === "running" || s?.data.jen?.state === "running";
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [busy]);

  const act = async (body: Record<string, unknown>, message?: string) => {
    setError(null);
    try {
      await post(`/api/soundcheck/${songKey}`, body);
      if (message) setNote(message);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  async function copyForJen() {
    try {
      const { text } = await call<{ text: string }>(`/api/soundcheck/${songKey}?pack=jen`);
      await navigator.clipboard.writeText(text);
      setNote("Copied. Paste it into ChatGPT, then bring Jen's answer back with Paste Jen's answer.");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (error && !s) return <p className="p-8 text-sm text-red-300">{error}</p>;
  if (!s) return <p className="text-muted-foreground p-8 text-sm">Loading…</p>;
  const f = s.facts?.facts;
  const e = s.facts?.estimates;
  const QUESTIONS = HISTORY_FIELDS;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 p-8" data-soundcheck-song={s.key}>
      <Link href="/soundcheck" className="text-muted-foreground hover:text-foreground flex items-center gap-1 text-sm">
        <ArrowLeft className="size-4" /> Sound Check
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl">{s.folder}</h1>
          <p className="text-muted-foreground text-xs" title={s.file ?? ""}>
            {f ? `${f.file.name} · ${s.why}` : s.status}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => void act({ action: "gemini" }, "Gemini is listening (about a minute). It gets the WAV only: no lyrics, numbers or streaming data.")} disabled={!s.geminiReady || s.data.gemini?.state === "running" || !f} title={s.geminiReady ? "Gemini listens to the WAV alone (blind) and scores it. A few cents on your Gemini billing." : "No Gemini key found"} data-ask-gemini>
            <Headphones className="size-4" /> {s.data.gemini?.state === "running" ? "Gemini is listening…" : "Ask Gemini to listen"}
          </Button>
          <Button size="sm" variant="outline" onClick={() => void act({ action: "jen" }, "Jen is reading the song (lyrics, measurements, the listening reviews). About a minute.")} disabled={s.data.jen?.state === "running"} title="Jen (ChatGPT, on your OpenAI key) gives her opinion as artistic director. A few cents." data-ask-jen>
            <Sparkles className="size-4" /> {s.data.jen?.state === "running" ? "Jen is reading…" : "Ask Jen"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void copyForJen()} title="Everything about this song in one text, to paste into ChatGPT yourself" data-copy-jen>
            <ClipboardCopy className="size-4" /> Copy for Jen
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setPasting(true)} data-paste-jen>
            Paste Jen's answer
          </Button>
        </div>
      </div>
      {(["gemini", "jen"] as const).map((w) =>
        s.data[w]?.state === "failed" ? (
          <p key={w} className="rounded-md border border-red-400/30 bg-red-400/10 px-4 py-2 text-sm text-red-200">
            {w === "gemini" ? "Gemini" : "Jen"} {STATE_LABEL.failed}: {s.data[w]?.error}
          </p>
        ) : null,
      )}
      {error ? <p className="rounded-md border border-red-400/30 bg-red-400/10 px-4 py-2 text-sm text-red-200">{error}</p> : null}
      {note ? <p className="rounded-md border border-sky-400/30 bg-sky-400/10 px-4 py-2 text-sm text-sky-100">{note}</p> : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4" data-indicators>
        {(
          [
            ["Artistic quality", "How good is the song?", s.artistic],
            ["Production quality", "How good is the recording?", s.production],
            ["Audience response", "How strongly do listeners connect?", s.response],
            ["Commercial exposure", "Has it had a fair chance?", s.exposure],
          ] as const
        ).map(([t, q, i]) => (
          <div key={t} className="bg-card flex flex-col gap-1 rounded-xl border p-4">
            <div className="text-sm">{t}</div>
            <div className="text-muted-foreground text-xs">{q}</div>
            <div className="text-2xl">{i.level === "Unknown" ? "–" : `${i.level}`}<span className="text-muted-foreground ml-2 text-sm">{i.percent !== null ? `${i.percent}` : ""}</span></div>
            <div className="text-muted-foreground text-xs">{i.from}</div>
          </div>
        ))}
      </div>
      {s.action ? <p className="text-sm">Suggested action: <b>{s.action}</b></p> : null}

      {f && e ? (
        <>
          <Section title="Measured" sub="Facts read from the master file (loudness to ITU-R BS.1770 / EBU R128). Same numbers every time." data-facts>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              <Fact label="Length" value={clock(f.file.durationS)} />
              <Fact label="File" value={`${f.file.sampleRate / 1000} kHz · ${f.file.bitDepth ?? "?"}-bit · ${f.file.channels === 2 ? "stereo" : "mono"}${f.file.subtype.startsWith("PCM") ? "" : ` · ${f.file.subtype}`}`} ok={f.file.subtype.startsWith("PCM") || f.file.subtype === "FLOAT"} />
              <Fact label="Integrated loudness" value={`${fmt(f.loudness.integratedLufs)} LUFS`} ok={f.loudness.integratedLufs >= -16 && f.loudness.integratedLufs <= -8} />
              <Fact label="True peak" value={`${fmt(f.peaks.truePeakDbtp)} dBTP`} ok={f.peaks.truePeakDbtp <= -1} />
              <Fact label="Loudness range" value={`${fmt(f.loudness.rangeLu)} LU`} ok={f.loudness.rangeLu >= 4} />
              <Fact label="Peak to loudness" value={`${fmt(f.peaks.plrDb)} dB`} ok={f.peaks.plrDb >= 8} />
              <Fact label="Crest factor" value={`${fmt(f.peaks.crestFactorDb)} dB`} />
              <Fact label="Clipped peaks" value={String(f.clipping.events)} ok={f.clipping.events === 0} />
              <Fact label="Stereo correlation" value={fmt(f.stereo.correlation, 2)} ok={f.stereo.correlation > 0.2} />
              <Fact label="Side vs middle" value={`${fmt(f.stereo.sideToMidDb)} dB`} />
              <Fact label="Tonal tilt" value={`${fmt(f.spectrum.tiltDbPerOctave, 2)} dB/octave`} ok={f.spectrum.tiltDbPerOctave >= -5.5 && f.spectrum.tiltDbPerOctave <= -1.5} />
              <Fact label="Highs reach" value={`${(f.spectrum.topEndHz / 1000).toFixed(1)} kHz`} ok={f.spectrum.topEndHz >= 16500} />
              <Fact label="Silence at start / end" value={`${fmt(f.edges.leadingSilenceS, 2)} s / ${fmt(f.edges.trailingSilenceS, 2)} s`} ok={f.edges.leadingSilenceS < 1 && f.edges.trailingSilenceS < 3} />
              <Fact label="Max short-term" value={`${fmt(f.loudness.maxShortTermLufs)} LUFS`} />
              <Fact label="DC offset" value={f.dcOffset.map((d) => d.toFixed(4)).join(" / ")} />
              <Fact label="Measured on" value={s.facts!.measuredAt.slice(0, 10)} />
            </div>
            <div className="grid grid-cols-7 gap-1 text-center text-xs" data-bands>
              {Object.entries(f.spectrum.bandsDb).map(([b, v]) => (
                <div key={b} className="rounded border px-1 py-1">
                  <div className="text-muted-foreground">{{ sub: "Sub 20-60", bass: "Bass 60-250", lowMid: "Low mid", mid: "Mid 0.5-2k", highMid: "High mid 2-6k", presence: "Presence 6-12k", air: "Air 12k+" }[b] ?? b}</div>
                  <div className="tabular-nums">{fmt(v)} dB</div>
                </div>
              ))}
            </div>
            <Curve s={s} />
            {s.moments.length ? (
              <ul className="flex flex-col gap-1 text-sm" data-moments>
                {s.moments.map((m) => (
                  <li key={m.kind + m.start}>
                    <b>{clock(m.start)}–{clock(m.end)}</b> {m.says}. <span className="text-muted-foreground">{m.sung ? `Sung: ${m.sung}` : s.studioId ? "" : "(this song is not in Lyric Studio: no lyric timing)"}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {/* eslint-disable-next-line @next/next/no-img-element -- made by ffmpeg from the master */}
            {s.hasPictures.waveform ? <img src={`/api/soundcheck/${s.key}/waveform.png`} alt="Waveform" className="w-full rounded border" /> : null}
            {/* eslint-disable-next-line @next/next/no-img-element -- made by ffmpeg from the master */}
            {s.hasPictures.spectrogram ? <img src={`/api/soundcheck/${s.key}/spectrogram.png`} alt="Spectrogram" className="w-full rounded border" /> : null}
          </Section>

          <Section title="Estimated" sub="Computed guesses: useful, but they can be wrong (a half or double tempo, a relative key)." data-estimates>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              <Fact label="Tempo (estimate)" value={e.bpm ? `${Math.round(e.bpm)} BPM (or ${Math.round(e.bpmAlternatives?.half ?? 0)})` : "–"} />
              <Fact label="Key (estimate)" value={e.key ? `${e.key}${(e.confidence ?? 0) < 0.1 ? " (unsure)" : ""}` : "–"} />
              <Fact label="Ending (estimate)" value={e.ending ?? "–"} />
              <Fact label="Runner-up key" value={e.runnerUp ?? "–"} />
            </div>
          </Section>

          <Section title="Possible AI artefacts: to confirm by ear" sub="Measured hints, not verdicts. Listen at the times given (headphones and phone speaker), then say whether you hear it. A hint you do not hear no longer costs points." data-hints>
            {!s.facts!.hints.length ? <p className="text-muted-foreground text-sm">Nothing measured that points to an artefact.</p> : null}
            <ul className="flex flex-col gap-2">
              {s.facts!.hints.map((h) => {
                const heard = s.data.heard?.[h.id];
                return (
                  <li key={h.id} className="flex flex-wrap items-start justify-between gap-2 rounded-md border px-3 py-2 text-sm" data-hint={h.id}>
                    <div className="max-w-3xl">
                      <div>{h.says}</div>
                      <div className="text-muted-foreground text-xs">Listen: {h.listen}{s.hintsSung[h.id] ? ` · ${s.hintsSung[h.id]}` : ""}</div>
                    </div>
                    <div className="flex gap-1">
                      <Button size="sm" variant={heard === "heard" ? "default" : "outline"} onClick={() => void act({ action: "heard", hint: h.id, heard: heard === "heard" ? null : "heard" })}>
                        <Ear className="size-4" /> I hear it
                      </Button>
                      <Button size="sm" variant={heard === "not-heard" ? "default" : "outline"} onClick={() => void act({ action: "heard", hint: h.id, heard: heard === "not-heard" ? null : "not-heard" })}>
                        <X className="size-4" /> Not heard
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Section>

          <Section title="Claude's points (15 of 100)" sub="From the measurements only, by fixed rules." data-claude-points>
            <table className="text-sm">
              <tbody>
                {Object.entries(s.facts!.claude.points).map(([k, v]) => (
                  <tr key={k} className="border-t">
                    <td className="py-1 pr-3 capitalize">{k.replace(/([A-Z])/g, " $1").toLowerCase()}</td>
                    <td className="pr-3 tabular-nums">{v}</td>
                    <td className="text-muted-foreground text-xs">{s.facts!.claude.rules[k]}</td>
                  </tr>
                ))}
                <tr className="border-t">
                  <td className="py-1 pr-3">Technical mastering</td>
                  <td className="pr-3 font-medium tabular-nums">{s.technical} / 10</td>
                  <td />
                </tr>
                <tr className="border-t">
                  <td className="py-1 pr-3">AI artefacts (provisional)</td>
                  <td className="pr-3 font-medium tabular-nums">{s.ai} / 5</td>
                  <td className="text-muted-foreground text-xs">{s.facts!.claude.rules.aiArtefacts}</td>
                </tr>
              </tbody>
            </table>
          </Section>
        </>
      ) : (
        <p className="text-muted-foreground text-sm">Not measured yet ({s.status}).</p>
      )}

      <Section title="Reviews" sub="Listening reviews (by ear) count in the scores. Jen's notes as artistic director are kept here but never counted: she cannot hear the song." data-reviews>
        {!s.data.reviews.length ? <p className="text-muted-foreground text-sm">No review yet. Ask Gemini to listen (blind), then Ask Jen.</p> : null}
        {s.data.reviews.map((r) => (
          <ReviewCard key={r.id} r={r} checks={s.reviewChecks[r.id] ?? []} onRemove={() => void act({ action: "remove-review", id: r.id }, "Review removed (kept in reviews-removed.json).")} />
        ))}
      </Section>

      <Section title="Your score (10 of 100)" sub="Artistic satisfaction: does the recording deliver what you meant?" data-paul>
        <div className="flex flex-wrap items-center gap-2">
          <Input type="number" min={0} max={10} step={0.5} value={paul} onChange={(ev) => setPaul(ev.target.value)} className="w-24" data-paul-score />
          <span className="text-muted-foreground text-sm">/ 10</span>
          <Input value={paulNote} onChange={(ev) => setPaulNote(ev.target.value)} placeholder="What you meant, and whether it is there" className="min-w-80 flex-1" />
          <Button size="sm" onClick={() => void act({ action: "paul", score: paul === "" ? null : Number(paul), note: paulNote }, "Saved.")}>
            <Check className="size-4" /> Save
          </Button>
        </div>
      </Section>

      <Section title="Production history" sub="Found on disk (read only), and your answers for what the disk cannot tell." data-history>
        {s.history ? (
          <div className="flex flex-col gap-2 text-sm">
            <div>
              <span className="text-muted-foreground">Takes in the folder: </span>
              {s.history.takes.length
                ? s.history.takes.map((t) => `${t.file}${t.platform ? ` (${t.platform})` : ""}${t.versionTag ? ` ${t.versionTag}` : ""}${t.isMaster ? " ← the master" : ""}, ${t.modified}`).join(" · ")
                : "none"}
            </div>
            {s.history.studioOne.map((p) => (
              <div key={p.folder + p.file}>
                <span className="text-muted-foreground">Studio One project: </span>
                {p.file} (Studio One {p.studioOne ?? "?"}, saved {p.saved ?? "?"}{p.tempo ? `, tempo ${p.tempo}` : ""}) uses {p.media?.join(", ") || "?"}; {p.effects?.length ? `effects: ${p.effects.join(", ")}` : "no effects on the channels"}
              </div>
            ))}
            {s.history.styles.length ? (
              <div>
                <span className="text-muted-foreground">Style prompt found: </span>
                {s.history.styles.map((x) => `"${x.text}" (${x.from})`).join(" · ")}
              </div>
            ) : null}
            {s.released ? (
              <div>
                <span className="text-muted-foreground">Released: </span>
                {s.released}
              </div>
            ) : null}
          </div>
        ) : null}
        <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
          {QUESTIONS.map((q) => (
            <label key={q.id} className="flex flex-col gap-1 text-xs">
              <span className="text-muted-foreground">{q.label}</span>
              {"options" in q ? (
                <select value={answers[q.id] ?? ""} onChange={(ev) => setAnswers((a) => ({ ...a, [q.id]: ev.target.value }))} className="bg-background h-8 rounded-md border px-2 text-sm">
                  <option value="">–</option>
                  {q.options.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              ) : (
                <Input value={answers[q.id] ?? ""} onChange={(ev) => setAnswers((a) => ({ ...a, [q.id]: ev.target.value }))} placeholder={q.placeholder} className="h-8" />
              )}
            </label>
          ))}
        </div>
        <div>
          <Button size="sm" variant="outline" onClick={() => void act({ action: "history", answers }, "History saved.")}>
            <Check className="size-4" /> Save history
          </Button>
        </div>
      </Section>

      <Section title="Audience (Spotify for Artists)" sub="Never shown to Gemini." data-audience>
        {s.audience ? (
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <Fact label="Listeners" value={s.audience.listeners?.toLocaleString("en") ?? "–"} />
            <Fact label="Streams" value={s.audience.streams?.toLocaleString("en") ?? "–"} />
            <Fact label="Saves" value={s.audience.saves?.toLocaleString("en") ?? "–"} />
            <Fact label="Streams per listener" value={s.audience.listeners ? ((s.audience.streams ?? 0) / s.audience.listeners).toFixed(1) : "–"} />
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">Not imported yet: on the Sound Check page, Spotify numbers.</p>
        )}
      </Section>

      <PasteDialog open={pasting} songKey={s.key} onClose={() => setPasting(false)} onDone={(m) => (setNote(m), void load())} />
    </div>
  );
}

// The questions for what the disk cannot tell (mirrors HISTORY_QUESTIONS in node/soundcheck.ts).
const HISTORY_FIELDS = [
  { id: "platform", label: "Made with", options: ["Suno", "Riffusion", "Udio", "Other"] },
  { id: "model", label: "Model version", placeholder: "e.g. v4.5, v5" },
  { id: "generated", label: "Generated on", placeholder: "YYYY-MM-DD" },
  { id: "version", label: "This master is", options: ["Original", "Remaster", "Remix / cover"] },
  { id: "mastering", label: "Mastered by", options: ["Suno's own", "Studio One (me)", "External service", "Not mastered"] },
  { id: "studioOne", label: "Studio One processing", placeholder: "e.g. edits only, EQ + limiter" },
  { id: "vocal", label: "Vocal", options: ["Female", "Male", "Duet", "Instrumental"] },
  { id: "persona", label: "Vocal persona", placeholder: "e.g. Edith" },
  { id: "style", label: "Style prompt", placeholder: "as typed in Suno" },
] as const;

const PARTS: { id: keyof Review["scores"]; label: string; max: number }[] = [
  { id: "melody", label: "Melody", max: 10 },
  { id: "emotion", label: "Emotion", max: 10 },
  { id: "vocal", label: "Vocal", max: 10 },
  { id: "lyrics", label: "Lyrics", max: 10 },
  { id: "identity", label: "Identity", max: 10 },
  { id: "listenerAppeal", label: "Appeal", max: 10 },
  { id: "arrangement", label: "Arrangement", max: 5 },
  { id: "mix", label: "Mix", max: 5 },
  { id: "aiArtefacts", label: "AI artefacts", max: 5 },
];

function ReviewCard({ r, checks, onRemove }: { r: Review; checks: { at: string; sung: string; loudness: number | null }[]; onRemove: () => void }) {
  const counts = r.basis === "listened";
  const scored = PARTS.filter((p) => typeof r.scores[p.id] === "number");
  return (
    <div className="flex flex-col gap-2 rounded-lg border p-4" data-review={r.id}>
      <div className="flex flex-wrap items-center gap-2">
        <b>{r.reviewer}</b>
        <span className="text-muted-foreground text-xs">{r.date}</span>
        <span className={cn("rounded-full border px-2 text-xs", r.blind ? "border-emerald-400/40 text-emerald-200" : "border-amber-400/40 text-amber-200")}>{r.blind ? "blind" : "not blind"}</span>
        <span className="rounded-full border px-2 text-xs">{r.basis === "listened" ? "by ear" : r.basis === "measurements" ? "from measurements" : r.basis === "lyrics" ? "artistic director (no listening)" : "basis unknown"}</span>
        <span className={cn("rounded-full border px-2 text-xs", counts ? "text-foreground" : "text-muted-foreground")}>{counts ? "counts in the scores" : "shown, not counted"}</span>
        <Button size="sm" variant="ghost" className="ml-auto" onClick={onRemove} title="Remove (kept in reviews-removed.json)">
          <Trash2 className="size-4" />
        </Button>
      </div>
      {r.notes ? <p className="text-muted-foreground text-xs">{r.notes}</p> : null}
      {scored.length ? (
        <div className="flex flex-wrap gap-1 text-xs">
          {scored.map((p) => (
            <span key={p.id} className="rounded border px-2 py-0.5">
              {p.label} {r.scores[p.id]}/{p.max}
            </span>
          ))}
        </div>
      ) : null}
      {r.summary ? <p className="text-sm whitespace-pre-wrap">{r.summary}</p> : null}
      {r.observations.length ? (
        <ul className="flex flex-col gap-1 text-sm">
          {r.observations.map((o, i) => (
            <li key={i}>
              <b>{o.at}</b>
              {o.section ? <span className="text-muted-foreground"> ({o.section})</span> : null} {o.note}
              {checks[i] && (checks[i].sung || checks[i].loudness !== null) ? (
                <div className="text-xs text-sky-200/80">
                  Really there: {checks[i].loudness !== null ? `${checks[i].loudness} LUFS` : ""}{checks[i].sung ? ` · ${checks[i].sung}` : ""}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {r.actions.length ? <div className="text-sm">Actions: {r.actions.join(" · ")}</div> : null}
      {r.warnings?.length ? <div className="text-xs text-amber-200">{r.warnings.join(" · ")}</div> : null}
    </div>
  );
}
