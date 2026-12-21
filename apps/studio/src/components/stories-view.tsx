"use client";

// The Stories page (12 Dec 2026, Paul: "a new section called Stories, like Bouquets"): the story behind every song
// and every EP of the website's artist. Paul writes the inspiration in one sentence; the story is written from it and
// the lyrics; its status says whether the website shows it (Suggestion from Claude: hidden · Draft · Final).
// Import from website fills what is empty here; Send to website sends every changed story in one commit.
// packages/video/src/node/stories.ts.
import { ChevronDown, ChevronRight, Download, ExternalLink, Loader2, MessageSquareQuote, Search, Sparkles, Upload } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { StoriesPage, StoriesSend, StoryEp, StorySong } from "@lyric/video/stories-node";
import { STATUS_HINT, STATUS_LABEL, STORY_STATUSES, storyFromAnswer, type JenMode, type StoryState, type StoryStatus } from "@lyric/video/stories";

import { EpSelect, NO_EP } from "@/components/library-view";
import { GoingLive } from "@/components/going-live";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { FeatureIcon } from "@/lib/feature-icons";
import { cn } from "@/lib/utils";

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await api(url, { cache: "no-store", ...init });
  const d = (await r.json()) as T & { error?: string };
  if (!r.ok || d.error) throw new Error(d.error ?? `The studio answered ${r.status}`);
  return d;
}
const post = (body: unknown) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const STATE: Record<StoryState, { label: string; tone: string }> = {
  empty: { label: "No inspiration yet", tone: "text-muted-foreground border-border" },
  "needs-story": { label: "Inspiration only", tone: "text-amber-200 border-amber-300/40" },
  "to-review": { label: "Suggestion to review", tone: "text-sky-200 border-sky-300/40" },
  "not-sent": { label: "Not sent yet", tone: "text-amber-200 border-amber-300/40" },
  "on-site": { label: "On the website", tone: "text-emerald-200 border-emerald-300/40" },
  "no-page": { label: "No page on the website yet", tone: "text-muted-foreground border-border" },
};
type Filter = "all" | "write" | "review" | "unsent" | "site";
const FILTERS: Record<Filter, { label: string; test: (s: { state: StoryState }) => boolean }> = {
  all: { label: "All", test: () => true },
  write: { label: "To write", test: (s) => s.state === "empty" || s.state === "needs-story" },
  review: { label: "Suggestions to review", test: (s) => s.state === "to-review" },
  unsent: { label: "Not sent yet", test: (s) => s.state === "not-sent" },
  site: { label: "On the website", test: (s) => s.state === "on-site" },
};

export function StoriesList() {
  const [data, setData] = useState<StoriesPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [preview, setPreview] = useState<StoriesSend | null>(null);
  const [query, setQuery] = useState("");
  const [epPick, setEpPick] = useState(""); // the EP picker: "" = all, NO_EP = songs without an EP
  const [filter, setFilter] = useState<Filter>("all");

  const load = useCallback(() => call<StoriesPage>("/api/stories").then(setData).catch((e: Error) => setError(e.message)), []);
  useEffect(() => {
    void load();
  }, [load]);

  const act = async (what: string, body: Record<string, unknown>) => {
    setBusy(what);
    setError(null);
    setNote(null);
    try {
      const d = await call<StoriesPage & { result?: { summary: string }; send?: StoriesSend }>("/api/stories", post(body));
      setData(d);
      if (d.result) setNote(d.result.summary);
      if (d.send) {
        if (d.send.status === "preview") setPreview(d.send);
        else {
          setPreview(null);
          setNote(d.send.summary);
        }
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const save = useCallback(async (body: Record<string, unknown>) => {
    try {
      setData(await call<StoriesPage>("/api/stories", post(body)));
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  }, []);

  // Ask Jen: her error is shown next to her buttons (not only at the top of the page).
  const jen = useCallback(async (body: Record<string, unknown>): Promise<string | null> => {
    try {
      setData(await call<StoriesPage>("/api/stories", post(body)));
      return null;
    } catch (e) {
      return (e as Error).message;
    }
  }, []);

  const q = query.trim().toLowerCase();
  const show = useCallback((s: { state: StoryState; inspiration: string; story: string }, name: string) => FILTERS[filter].test(s) && (!q || [name, s.inspiration, s.story].some((x) => x.toLowerCase().includes(q))), [filter, q]);
  const groups = useMemo(() => {
    if (!data) return [];
    const byId = new Map(data.songs.map((s) => [s.id, s]));
    const out: { ep: StoryEp | null; songs: StorySong[] }[] = data.eps.map((ep) => ({ ep, songs: ep.songs.map((id) => byId.get(id)).filter((s): s is StorySong => !!s) }));
    out.push({ ep: null, songs: data.songs.filter((s) => !s.ep) });
    return out
      .filter((g) => !epPick || (epPick === NO_EP ? !g.ep : g.ep?.ep === epPick))
      // Searching an EP's name shows all its songs (12 Dec 2026, Paul searched "the night" and saw only some of them).
      .map((g) => {
        const epHit = !!q && !!g.ep && g.ep.ep.toLowerCase().includes(q);
        return { ep: g.ep && show(g.ep, g.ep.ep) ? g.ep : null, epName: g.ep?.ep ?? null, songs: g.songs.filter((s) => (epHit ? FILTERS[filter].test(s) : show(s, s.title))) };
      })
      .filter((g) => g.ep || g.songs.length);
  }, [data, show, q, filter, epPick]);
  const counts = useMemo(() => {
    const all = [...(data?.eps ?? []), ...(data?.songs ?? [])];
    return Object.fromEntries((Object.keys(FILTERS) as Filter[]).map((f) => [f, all.filter(FILTERS[f].test).length])) as Record<Filter, number>;
  }, [data]);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 p-6" data-stories-page>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-brand flex items-center gap-2 text-xl tracking-[0.14em] uppercase">
            <FeatureIcon feature="story" className="size-5" /> Inspirations
          </h1>
          <p className="text-muted-foreground max-w-3xl text-sm">
            The story behind every song and every EP, for its page on the website. Write the inspiration in one sentence; the story is written from it and the lyrics. A Suggestion from Claude stays off the website until you choose Draft or Final.
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" disabled={!!busy || !data?.ready} onClick={() => void act("import", { action: "import" })} data-stories-import>
              {busy === "import" ? <Loader2 className="animate-spin" /> : <Download />} Import from website
            </Button>
            <Button size="sm" disabled={!!busy || !data?.ready} onClick={() => void act("preview", { action: "send", preview: true })} data-stories-send>
              {busy === "preview" ? <Loader2 className="animate-spin" /> : <Upload />} Send to website
            </Button>
          </div>
          {data?.lastSend ? <span className="text-muted-foreground text-xs">Last sent {when(data.lastSend.at)}</span> : data?.lastImport ? <span className="text-muted-foreground text-xs">Last imported {when(data.lastImport.at)}</span> : null}
          {data?.lastSend?.commitUrl && Date.now() - new Date(data.lastSend.at).getTime() < 30 * 60_000 ? <GoingLive commitUrl={data.lastSend.commitUrl} since={data.lastSend.at} className="text-xs" /> : null}
          {data && !data.ready ? <span className="text-xs text-amber-200">Needs WEBSITE_GITHUB_TOKEN in D:\videomaker\.env (the same as Bouquets).</span> : null}
        </div>
      </div>

      {preview ? (
        <div data-stories-confirm className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-300/30 bg-amber-300/5 p-3 text-sm">
          <span className="flex-1">{preview.summary}</span>
          {preview.songs.length || preview.eps.length ? (
            <Button size="sm" disabled={!!busy} onClick={() => void act("send", { action: "send" })} data-stories-send-confirm>
              {busy === "send" ? <Loader2 className="animate-spin" /> : <Upload />} Send now
            </Button>
          ) : null}
          <Button size="sm" variant="ghost" onClick={() => setPreview(null)}>
            {preview.songs.length || preview.eps.length ? "Cancel" : "Close"}
          </Button>
        </div>
      ) : null}
      {note ? <p className="rounded-md border border-emerald-400/25 bg-emerald-400/5 p-3 text-sm text-emerald-200" data-stories-note>{note}</p> : null}
      {error ? <p className="rounded-md border border-red-400/30 bg-red-400/10 p-3 text-sm text-red-200">{error}</p> : null}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="text-muted-foreground absolute top-2.5 left-2 size-4" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search songs and stories" className="h-9 w-64 pl-8" />
        </div>
        {data?.eps.length ? <EpSelect eps={data.eps.map((e) => e.ep).sort((a, b) => a.localeCompare(b))} value={epPick} onChange={setEpPick} /> : null}
        {(Object.keys(FILTERS) as Filter[]).map((f) => (
          <button key={f} type="button" onClick={() => setFilter(f)} data-stories-filter={f} aria-pressed={filter === f} className={cn("rounded-full border px-3 py-1 text-xs", filter === f ? "border-brand bg-brand/10 text-foreground" : "text-muted-foreground hover:bg-accent")}>
            {FILTERS[f].label} <span className="opacity-60">{counts[f]}</span>
          </button>
        ))}
      </div>

      {!data ? null : groups.length ? (
        groups.map((g) => (
          <section key={g.epName ?? "_singles"} className="flex flex-col gap-2" data-stories-group={g.epName ?? "singles"}>
            <h2 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">{g.epName ? `EP · ${g.epName}` : "Singles and songs without an EP"}</h2>
            {g.ep ? <StoryItem key={`ep:${g.ep.ep}`} kind="ep" name={g.ep.ep} item={g.ep} onSave={(b) => save({ action: "save-ep", ep: g.ep!.ep, ...b })} onJen={(mode) => jen({ action: "jen", mode, ep: g.ep!.ep })} /> : null}
            {g.songs.map((s) => (
              <StoryItem key={s.id} kind="song" name={s.title} href={`/songs/${s.id}`} item={s} onSave={(b) => save({ action: "save-song", id: s.id, ...b })} onJen={(mode) => jen({ action: "jen", mode, id: s.id })} />
            ))}
          </section>
        ))
      ) : (
        <p className="text-muted-foreground rounded-xl border border-dashed p-8 text-center text-sm">{data.songs.length ? "Nothing here with this filter." : `No songs by ${data.artist} yet.`}</p>
      )}
    </div>
  );
}

// Jen's failures in plain words: what Paul can do about them.
function jenProblem(error: string | null): string | null {
  if (!error) return null;
  if (/OPENAI_API_KEY/.test(error)) return error;
  if (/incorrect api key|invalid api key|invalidated|revoked|401/i.test(error)) return "OpenAI refused the key in D:\\videomaker\\.env (it is wrong, revoked or expired). Make a new key at platform.openai.com → API keys, put it on the line OPENAI_API_KEY=… in D:\\videomaker\\.env, save it, and try again (no restart needed).";
  if (/quota|billing|insufficient/i.test(error)) return "OpenAI says the account has no credit left: add credit at platform.openai.com → Billing, then try again.";
  return `Jen could not answer: ${error}`;
}

// One song or EP: a line, opened to write.
type Jen = (mode: JenMode) => Promise<string | null>; // null: answered; else the reason it failed
function StoryItem({ kind, name, href, item, onSave, onJen }: { kind: "song" | "ep"; name: string; href?: string; item: StorySong | StoryEp; onSave: (b: Record<string, unknown>) => Promise<boolean>; onJen: Jen }) {
  const [open, setOpen] = useState(false);
  const state = STATE[item.state];
  const first = item.inspiration.trim() || item.story.trim().split("\n")[0] || "";
  return (
    <div className={cn("bg-card rounded-xl border", kind === "ep" && "border-rose-200/25")} data-story-item={kind} data-story-name={name} data-story-state={item.state}>
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-3 p-3 text-left" data-story-toggle>
        {open ? <ChevronDown className="size-4 shrink-0" /> : <ChevronRight className="size-4 shrink-0" />}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-center gap-2 text-sm font-medium">
            {kind === "ep" ? <span className="rounded bg-rose-200/15 px-1.5 text-[10px] tracking-wide text-rose-100 uppercase">EP</span> : null}
            {kind === "ep" ? `The story of ${name}` : name}
          </span>
          <span className="text-muted-foreground truncate text-xs italic">{first || "Add one sentence: who or what this came from."}</span>
        </span>
        {item.story.trim() ? <span className="text-muted-foreground hidden text-xs sm:inline">{STATUS_LABEL[item.storyStatus]}</span> : null}
        <span className={cn("shrink-0 rounded-full border px-2 py-0.5 text-[11px]", state.tone)} data-story-badge>
          {state.label}
        </span>
      </button>
      {open ? <StoryEditor kind={kind} href={href} item={item} onSave={onSave} onJen={onJen} /> : null}
    </div>
  );
}

function StoryEditor({ kind, href, item, onSave, onJen }: { kind: "song" | "ep"; href?: string; item: StorySong | StoryEp; onSave: (b: Record<string, unknown>) => Promise<boolean>; onJen: Jen }) {
  const [inspiration, setInspiration] = useState(item.inspiration);
  const [story, setStory] = useState(item.story);
  const saved = useRef({ inspiration: item.inspiration, story: item.story });
  const [savedNote, setSavedNote] = useState(false);
  const blur = async (field: "inspiration" | "story", value: string) => {
    if (saved.current[field] === value) return;
    if (await onSave({ [field]: value })) {
      saved.current[field] = value;
      setSavedNote(true);
    }
  };
  const [asking, setAsking] = useState<JenMode | null>(null);
  const [jenError, setJenError] = useState<string | null>(null);
  const ask = async (mode: JenMode) => {
    await blur("inspiration", inspiration);
    await blur("story", story);
    setAsking(mode);
    setJenError(null);
    setJenError(jenProblem(await onJen(mode)));
    setAsking(null);
  };
  const useJen = async () => {
    const text = storyFromAnswer(item.jen?.text ?? "");
    if (!text) return;
    setStory(text);
    if (await onSave({ story: text, storyStatus: "suggested" })) {
      saved.current.story = text;
      setSavedNote(true);
    }
  };
  const sc = "soundCheck" in item ? item.soundCheck : null;
  const setStatus = (s: StoryStatus) => void onSave({ storyStatus: s, story }).then((ok) => ok && ((saved.current.story = story), setSavedNote(true)));
  return (
    <div className="flex flex-col gap-3 border-t p-3" data-story-editor>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">Inspiration <span className="text-muted-foreground text-xs font-normal">· one sentence, in your words</span></span>
        <textarea value={inspiration} onChange={(e) => (setInspiration(e.target.value), setSavedNote(false))} onBlur={() => void blur("inspiration", inspiration)} rows={2} maxLength={2000} data-story-input="inspiration" placeholder={kind === "ep" ? "What the EP is about, the thread through its songs…" : "Who or what this song came from…"} className="bg-background border-input focus-visible:ring-brand/40 rounded-md border px-3 py-2 text-sm leading-relaxed outline-none focus-visible:ring-2" />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">{kind === "ep" ? "The story of the EP" : "The story behind the song"} <span className="text-muted-foreground text-xs font-normal">· an empty line between paragraphs; a paragraph starting with &gt; shows as a large quote</span></span>
        <textarea value={story} onChange={(e) => (setStory(e.target.value), setSavedNote(false))} onBlur={() => void blur("story", story)} rows={12} maxLength={20000} data-story-input="story" className="bg-background border-input focus-visible:ring-brand/40 rounded-md border px-3 py-2 text-sm leading-relaxed outline-none focus-visible:ring-2" />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted-foreground text-xs">Status:</span>
        {STORY_STATUSES.map((s) => (
          <button key={s} type="button" title={STATUS_HINT[s]} onClick={() => setStatus(s)} data-story-status={s} aria-pressed={item.storyStatus === s} className={cn("rounded-full border px-3 py-1 text-xs", item.storyStatus === s ? "border-brand bg-brand/10" : "text-muted-foreground hover:bg-accent")}>
            {STATUS_LABEL[s]}
          </button>
        ))}
        <span className="text-muted-foreground text-xs">{STATUS_HINT[item.storyStatus]}</span>
        <span className="flex-1" />
        {savedNote ? <span className="text-xs text-emerald-300" data-story-saved>Saved. Send to website when you are ready.</span> : null}
        {href ? (
          <Link href={href} className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs underline">
            Open the song <ExternalLink className="size-3" />
          </Link>
        ) : null}
      </div>

      <div className="flex flex-col gap-2 rounded-lg border border-violet-300/20 bg-violet-300/5 p-3" data-story-jen>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-violet-100">Ask Jen</span>
          <span className="text-muted-foreground text-xs">your artistic director (ChatGPT). Only your sentence and the lyrics: nothing invented about you.</span>
          <span className="flex-1" />
          <Button size="sm" variant="secondary" disabled={!!asking} onClick={() => void ask("suggest")} data-jen-ask="suggest">
            {asking === "suggest" ? <Loader2 className="animate-spin" /> : <Sparkles />} Suggest a story
          </Button>
          <Button size="sm" variant="secondary" disabled={!!asking || !story.trim()} onClick={() => void ask("critique")} data-jen-ask="critique">
            {asking === "critique" ? <Loader2 className="animate-spin" /> : <MessageSquareQuote />} Critique this story
          </Button>
        </div>
        {asking ? <p className="text-muted-foreground text-xs">Jen is reading… (about a minute)</p> : null}
        {jenError ? <p className="rounded-md border border-red-400/30 bg-red-400/10 p-2 text-xs text-red-200" data-jen-error>{jenError}</p> : null}
        {item.jen ? (
          <div className="flex flex-col gap-2" data-jen-answer={item.jen.mode}>
            <p className="text-muted-foreground text-xs">
              Jen&apos;s {item.jen.mode === "suggest" ? "suggestion" : "critique"}, {when(item.jen.at)} · {item.jen.model}
            </p>
            <div className="bg-background max-h-80 overflow-auto rounded-md border p-3 text-sm leading-relaxed whitespace-pre-line">{item.jen.text}</div>
            {item.jen.check ? (
              <p className="rounded-md border border-amber-300/30 bg-amber-300/10 p-2 text-xs text-amber-100" data-jen-check>
                {item.jen.check} Fix the last line before you use it, or ask Jen again.
              </p>
            ) : null}
            {item.jen.mode === "suggest" ? (
              <div>
                <Button size="sm" variant="outline" onClick={() => void useJen()} data-jen-use>
                  Use as the story (as a Suggestion)
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {sc ? (
        <details className="rounded-lg border p-3" data-story-soundcheck>
          <summary className="cursor-pointer text-sm font-medium">
            Sound Check notes <span className="text-muted-foreground text-xs font-normal">· {sc.reviews.length ? `${sc.reviews.length} review${sc.reviews.length === 1 ? "" : "s"}` : "no review yet"}</span>
          </summary>
          <div className="mt-2 flex flex-col gap-3">
            {sc.reviews.map((r, i) => (
              <div key={i} className="text-sm">
                <p className="text-muted-foreground text-xs">
                  {r.reviewer} · {r.date}
                  {r.basis === "lyrics" ? " · from the lyrics" : r.basis === "listened" ? " · listened" : ""}
                </p>
                <p className="leading-relaxed whitespace-pre-line">{r.summary.length > 900 ? `${r.summary.slice(0, 900).trimEnd()}…` : r.summary}</p>
              </div>
            ))}
            <Link href={`/soundcheck/${encodeURIComponent(sc.key)}`} className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs underline">
              Open in Sound Check <ExternalLink className="size-3" />
            </Link>
          </div>
        </details>
      ) : null}
    </div>
  );
}
