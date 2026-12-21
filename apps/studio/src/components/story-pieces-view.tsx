"use client";

// Stories & reflections (21 Dec 2026, Paul: reflections on life "under Stories", "sort them by latest one first",
// "i will load the cover in lyric studio where missing"). Every piece of the website's Stories page: the series in
// episodes, the reflections (a Reel and its words), the letters and the short stories, newest first, on the Stories page
// above the song stories. Paul's words are kept exactly as written (line breaks, Japanese, Indonesian).
// packages/video/src/node/story-pieces.ts.
import { ChevronDown, ChevronRight, Download, ExternalLink, ImageUp, Loader2, Plus, Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import type { PieceRow, PiecesPage, PiecesSend } from "@lyric/video/story-pieces-node";
import { KIND_LABEL, PIECE_FEELINGS, PIECE_KINDS, SHELF_LABEL, type PieceKind, type PieceState } from "@lyric/video/story-pieces";

import { GoingLive } from "@/components/going-live";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await api(url, { cache: "no-store", ...init });
  const d = (await r.json()) as T & { error?: string };
  if (!r.ok || d.error) throw new Error(d.error ?? `The studio answered ${r.status}`);
  return d;
}
const post = (body: unknown) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const SITE = "https://lifelyricsmusic.com";

const STATE: Record<PieceState, { label: string; tone: string }> = {
  "not-sent": { label: "Not sent yet", tone: "text-amber-200 border-amber-300/40" },
  "on-site": { label: "On the website", tone: "text-emerald-200 border-emerald-300/40" },
  hidden: { label: "Sent, hidden on the website", tone: "text-muted-foreground border-border" },
};

export function StoryPieces() {
  const [data, setData] = useState<PiecesPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [preview, setPreview] = useState<PiecesSend | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [coverTick, setCoverTick] = useState(0);

  const load = useCallback(() => call<PiecesPage>("/api/stories/pieces").then(setData).catch((e: Error) => setError(e.message)), []);
  useEffect(() => {
    void load();
  }, [load]);

  const act = async (what: string, body: Record<string, unknown>) => {
    setBusy(what);
    setError(null);
    setNote(null);
    try {
      const d = await call<PiecesPage & { result?: { summary: string }; send?: PiecesSend; saved?: string }>("/api/stories/pieces", post(body));
      setData(d);
      if (d.result) setNote(d.result.summary);
      if (d.send) {
        if (d.send.status === "preview") setPreview(d.send);
        else {
          setPreview(null);
          if (d.send.status === "blocked") setError(d.send.summary);
          else setNote(d.send.summary);
        }
      }
      return d;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setBusy(null);
    }
  };
  const save = useCallback(async (slug: string, body: Record<string, unknown>) => {
    try {
      setData(await call<PiecesPage>("/api/stories/pieces", post({ action: "save", slug, ...body })));
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  }, []);
  const uploadCover = useCallback(async (slug: string, file: File) => {
    const form = new FormData();
    form.set("slug", slug);
    form.set("cover", file);
    try {
      setData(await call<PiecesPage>("/api/stories/pieces/cover", { method: "POST", body: form }));
      setCoverTick((t) => t + 1);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  const add = async () => {
    const d = await act("add", { action: "save", slug: "", title: newTitle, kind: "reflection" });
    if (d?.saved) {
      setNewTitle("");
      setOpen(d.saved);
    }
  };

  const shelves = PIECE_KINDS.map((k) => ({ kind: k, pieces: (data?.pieces ?? []).filter((p) => p.kind === k) })).filter((s) => s.pieces.length);

  return (
    <section className="flex flex-col gap-4 rounded-2xl border p-4" data-pieces>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-brand text-lg tracking-[0.12em] uppercase">Stories &amp; reflections</h2>
          <p className="text-muted-foreground max-w-3xl text-sm">
            Everything on the website&apos;s Stories page, newest first: the love stories in episodes, the reflections (a Reel and its words), the letters and the short stories. Your words stay exactly as you wrote them. A piece shows on the website only when &quot;On the website&quot; is ticked.
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" disabled={!!busy || !data?.ready} onClick={() => void act("import", { action: "import" })} data-pieces-import>
              {busy === "import" ? <Loader2 className="animate-spin" /> : <Download />} Import from website
            </Button>
            <Button size="sm" disabled={!!busy || !data?.ready} onClick={() => void act("preview", { action: "send", preview: true })} data-pieces-send>
              {busy === "preview" ? <Loader2 className="animate-spin" /> : <Upload />} Send to website
            </Button>
          </div>
          {data?.lastSend ? <span className="text-muted-foreground text-xs">Last sent {when(data.lastSend.at)}</span> : data?.lastImport ? <span className="text-muted-foreground text-xs">Last imported {when(data.lastImport.at)}</span> : null}
          {data?.lastSend?.commitUrl && Date.now() - new Date(data.lastSend.at).getTime() < 30 * 60_000 ? <GoingLive commitUrl={data.lastSend.commitUrl} since={data.lastSend.at} className="text-xs" /> : null}
          {data && !data.ready ? <span className="text-xs text-amber-200">Needs WEBSITE_GITHUB_TOKEN in D:\videomaker\.env (the same as Bouquets).</span> : null}
        </div>
      </div>

      {preview ? (
        <div data-pieces-confirm className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-300/30 bg-amber-300/5 p-3 text-sm">
          <span className="flex-1">{preview.summary}</span>
          <Button size="sm" disabled={!!busy} onClick={() => void act("send", { action: "send" })} data-pieces-send-confirm>
            {busy === "send" ? <Loader2 className="animate-spin" /> : <Upload />} Send now
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setPreview(null)}>Cancel</Button>
        </div>
      ) : null}
      {note ? <p className="rounded-md border border-emerald-400/25 bg-emerald-400/5 p-3 text-sm text-emerald-200" data-pieces-note>{note}</p> : null}
      {error ? <p className="rounded-md border border-red-400/30 bg-red-400/10 p-3 text-sm text-red-200" data-pieces-error>{error}</p> : null}

      {!data ? null : shelves.length ? (
        shelves.map((s) => (
          <div key={s.kind} className="flex flex-col gap-2" data-pieces-shelf={s.kind}>
            <h3 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">{SHELF_LABEL[s.kind]}</h3>
            {s.pieces.map((p) => (
              <PieceItem key={p.slug} piece={p} open={open === p.slug} onToggle={() => setOpen(open === p.slug ? null : p.slug)} onSave={(b) => save(p.slug, b)} onCover={(f) => uploadCover(p.slug, f)} coverTick={coverTick} />
            ))}
          </div>
        ))
      ) : (
        <p className="text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm">Nothing here yet. Import from website, or add your first reflection below.</p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Title of a new reflection, letter or story" className="h-9 w-80" data-pieces-new-title onKeyDown={(e) => e.key === "Enter" && newTitle.trim() && void add()} />
        <Button size="sm" variant="secondary" disabled={!newTitle.trim() || !!busy} onClick={() => void add()} data-pieces-add>
          <Plus /> Add
        </Button>
      </div>
    </section>
  );
}

function PieceItem({ piece: p, open, onToggle, onSave, onCover, coverTick }: { piece: PieceRow; open: boolean; onToggle: () => void; onSave: (b: Record<string, unknown>) => Promise<boolean>; onCover: (f: File) => void; coverTick: number }) {
  const coverSrc = p.coverFile || p.localCover ? `/api/stories/pieces/cover?slug=${encodeURIComponent(p.slug)}&t=${coverTick}` : p.reel?.cover ? `${SITE}${p.reel.cover}` : typeof p.cover === "string" ? `${SITE}${p.cover}` : null;
  const st = STATE[p.state];
  return (
    <div className="rounded-xl border" data-piece={p.slug}>
      <button type="button" onClick={onToggle} className="hover:bg-accent/40 flex w-full items-center gap-3 rounded-xl p-2 text-left">
        {open ? <ChevronDown className="size-4 shrink-0" /> : <ChevronRight className="size-4 shrink-0" />}
        <span className="bg-muted flex h-14 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md">
          {coverSrc ? <img src={coverSrc} alt="" className="h-full w-full object-cover" onError={(e) => (e.currentTarget.style.visibility = "hidden")} /> : <ImageUp className="text-muted-foreground size-4" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">
            {p.title} {p.titleJa ? <span className="text-muted-foreground font-normal" lang="ja">{p.titleJa}</span> : null}
          </span>
          <span className="text-muted-foreground block truncate text-xs">
            {[p.posted, p.family, p.kind === "series" ? `${p.episodeCount} episodes` : null, p.song ? `Song: ${p.song.title}${p.song.status === "released" ? "" : " (coming soon)"}` : null].filter(Boolean).join(" · ")}
          </span>
        </span>
        {!p.hasCover && p.kind !== "series" ? <span className="rounded-full border border-amber-300/40 px-2 py-0.5 text-xs text-amber-200">Cover missing</span> : null}
        <span className={cn("rounded-full border px-2 py-0.5 text-xs", st.tone)} data-piece-state={p.state}>{st.label}</span>
      </button>
      {open ? <PieceEditor piece={p} coverSrc={coverSrc} onSave={onSave} onCover={onCover} /> : null}
    </div>
  );
}

const Field = ({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) => (
  <label className="flex flex-col gap-1 text-sm">
    <span className="text-muted-foreground text-xs">{label}</span>
    {children}
    {hint ? <span className="text-muted-foreground text-xs">{hint}</span> : null}
  </label>
);
const area = "bg-background min-h-24 rounded-md border px-3 py-2 text-sm leading-relaxed";

function PieceEditor({ piece: p, coverSrc, onSave, onCover }: { piece: PieceRow; coverSrc: string | null; onSave: (b: Record<string, unknown>) => Promise<boolean>; onCover: (f: File) => void }) {
  const init = () => ({
    title: p.title, titleJa: p.titleJa ?? "", kind: p.kind, family: p.family ?? "", posted: p.posted ?? "", published: p.published,
    capEn: p.caption?.en ?? "", capJa: p.caption?.ja ?? "", capId: p.caption?.id ?? "", wEn: p.words?.en ?? "", wJa: p.words?.ja ?? "",
    reelUrl: p.reel?.url ?? "", feeling: p.feeling ?? "", songTitle: p.song?.title ?? "", songStatus: p.song?.status ?? "coming",
  });
  const [f, setF] = useState(init);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (k: keyof ReturnType<typeof init>) => (e: { target: { value: string } }) => {
    setSaved(false);
    setF((x) => ({ ...x, [k]: e.target.value }));
  };
  const series = f.kind === "series";
  const submit = async () => {
    setSaving(true);
    const ok = await onSave({
      title: f.title, titleJa: f.titleJa, kind: f.kind, family: f.family, posted: f.posted, published: f.published,
      caption: { en: f.capEn, ja: f.capJa, id: f.capId }, ...(series ? {} : { words: { en: f.wEn, ja: f.wJa } }),
      reelUrl: f.reelUrl, feeling: f.feeling, songTitle: f.songTitle, songStatus: f.songStatus,
    });
    setSaving(false);
    setSaved(ok);
  };
  return (
    <div className="grid gap-4 border-t p-4 md:grid-cols-[180px_1fr]" data-piece-editor>
      <div className="flex flex-col gap-2">
        <div className="bg-muted flex aspect-[2/3] items-center justify-center overflow-hidden rounded-lg">
          {coverSrc ? <img src={coverSrc} alt="" className="h-full w-full object-cover" onError={(e) => (e.currentTarget.style.visibility = "hidden")} /> : <span className="text-muted-foreground p-3 text-center text-xs">No cover yet</span>}
        </div>
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" data-piece-cover-input onChange={(e) => { const file = e.target.files?.[0]; if (file) onCover(file); e.target.value = ""; }} />
        <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()} data-piece-cover>
          <ImageUp /> {coverSrc ? "Change the cover" : "Load the cover"}
        </Button>
        {p.coverFile ? <span className="text-xs text-amber-200">New cover: goes with the next Send to website.</span> : null}
        {p.reel?.url ? (
          <a href={p.reel.url} target="_blank" rel="noreferrer" className="text-muted-foreground inline-flex items-center gap-1 text-xs hover:underline">
            Open the Reel <ExternalLink className="size-3" />
          </a>
        ) : null}
        {p.state !== "not-sent" && p.published ? (
          <a href={`${SITE}/stories/${p.slug}/`} target="_blank" rel="noreferrer" className="text-muted-foreground inline-flex items-center gap-1 text-xs hover:underline">
            Its page on the website <ExternalLink className="size-3" />
          </a>
        ) : null}
      </div>
      <div className="flex flex-col gap-3">
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Title"><Input value={f.title} onChange={set("title")} /></Field>
          <Field label="Japanese title"><Input value={f.titleJa} onChange={set("titleJa")} lang="ja" /></Field>
          <Field label="What it is">
            <select value={f.kind} onChange={set("kind")} className="bg-background h-9 rounded-md border px-2 text-sm">
              {PIECE_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k as PieceKind]}</option>)}
            </select>
          </Field>
          <Field label="Family" hint="e.g. 命の詩 (Inochi no Uta)"><Input value={f.family} onChange={set("family")} lang="ja" /></Field>
          <Field label="First came out" hint="The website shows the newest first."><Input type="date" value={f.posted} onChange={set("posted")} /></Field>
          <Field label="Instagram Reel link"><Input value={f.reelUrl} onChange={set("reelUrl")} placeholder="https://www.instagram.com/reel/..." /></Field>
        </div>
        {series ? (
          <p className="text-muted-foreground text-xs">The {p.episodeCount} episodes keep their words as they are on the website; this page edits the series&apos; title, date, family, Reel and cover.</p>
        ) : (
          <>
            <div className="grid gap-3 md:grid-cols-3">
              <Field label="Caption (English)"><textarea value={f.capEn} onChange={set("capEn")} className={area} /></Field>
              <Field label="Caption (Japanese)"><textarea value={f.capJa} onChange={set("capJa")} className={area} lang="ja" /></Field>
              <Field label="Caption (Indonesian, optional)"><textarea value={f.capId} onChange={set("capId")} className={area} lang="id" /></Field>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="The Reel's words (English)" hint="The full text, line by line, when there is more than the caption."><textarea value={f.wEn} onChange={set("wEn")} className={cn(area, "min-h-40")} /></Field>
              <Field label="The Reel's words (Japanese)"><textarea value={f.wJa} onChange={set("wJa")} className={cn(area, "min-h-40")} lang="ja" /></Field>
            </div>
          </>
        )}
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="Feeling" hint="Leads to the website's “For yourself” songs.">
            <select value={f.feeling} onChange={set("feeling")} className="bg-background h-9 rounded-md border px-2 text-sm">
              <option value="">None</option>
              {PIECE_FEELINGS.map((x) => <option key={x.slug} value={x.slug}>{x.label}</option>)}
            </select>
          </Field>
          <Field label="Its song"><Input value={f.songTitle} onChange={set("songTitle")} placeholder="e.g. Sea of Clouds" /></Field>
          <Field label="The song is">
            <select value={f.songStatus} onChange={set("songStatus")} className="bg-background h-9 rounded-md border px-2 text-sm">
              <option value="coming">Coming soon</option>
              <option value="released">Released (its page links to it)</option>
            </select>
          </Field>
        </div>
        {p.problems.length ? <ul className="list-disc pl-5 text-xs text-amber-200">{p.problems.map((x) => <li key={x}>{x}</li>)}</ul> : null}
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.published} onChange={(e) => { setSaved(false); setF((x) => ({ ...x, published: e.target.checked })); }} data-piece-published /> On the website
          </label>
          <Button size="sm" disabled={saving} onClick={() => void submit()} data-piece-save>
            {saving ? <Loader2 className="animate-spin" /> : null} Save
          </Button>
          {saved ? <span className="text-xs text-emerald-200">Saved. Send to website when you are ready.</span> : null}
        </div>
      </div>
    </div>
  );
}
