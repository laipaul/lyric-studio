"use client";

// The Suno page (top menu, 20 Dec 2026, Paul: "integrate into Lyric Studio all the prompts I need") and the song's
// Suno prompt (Prepare → Song Details). One builder (SunoBuilder) for both: click a Style block or an Exclude list to
// add it to Suno's Styles / Exclude box (click again to take it out; what was typed in the box stays), click a section
// tag to put it in the lyrics at the cursor on a line of its own, set the sliders, then Copy each box into Suno.
// The library (styles, exclude lists, section tags) is edited below the builder on the Suno page:
// workspace\suno-prompts.json, removed entries can be restored. Pure rules: packages/video/src/suno-prompts.ts.
import { ChevronDown, Lightbulb, Music2, Plus, RotateCcw, Trash2, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { addToList, adviseSuno, clashesOf, DEFAULT_PROMPT, insertTag, listHas, LYRICS_LIMIT, MODEL_HELP, removeFromList, SLIDER_HELP, STYLE_LIMIT, SUNO_MODELS, SUNO_TIPS, SUNO_WORKFLOWS, tagsIn, WORKFLOW_LABEL, type SunoKind, type SunoPrompt, type SunoSongPrompt, type SunoWorkflow } from "@lyric/video/suno-prompts";
import type { SunoPage } from "@lyric/video/suno-prompts-node";

import { CopyButton } from "@/components/copy-button";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { FeatureIcon } from "@/lib/feature-icons";
import { cn } from "@/lib/utils";

const field = "bg-input/30 border-input w-full rounded-md border px-2 py-1.5 text-sm";
const KIND_LABEL: Record<SunoKind, string> = { style: "Style prompts", exclude: "Exclude lists", tag: "Section tags" };
const KIND_ONE: Record<SunoKind, string> = { style: "Style", exclude: "Exclude list", tag: "Section tag" };
const KIND_HELP: Record<SunoKind, string> = {
  style: "Goes in Suno's Styles box. Descriptors separated by commas.",
  exclude: "Goes in Advanced Options → Exclude. What Suno must leave out, separated by commas.",
  tag: "Goes in the lyrics, on its own line above the lines it belongs to. A colon adds directions: [Verse: whispered].",
};
const fresh = (): SunoSongPrompt => ({ ...DEFAULT_PROMPT, sliders: { ...DEFAULT_PROMPT.sliders } });

async function send<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await api(url, { cache: "no-store", ...init });
  const d = (await r.json()) as T & { error?: string };
  if (!r.ok || d.error) throw new Error(d.error ?? `The studio answered ${r.status}`);
  return d;
}
const post = (body: Record<string, unknown>) => send<SunoPage>("/api/suno-prompts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

// Grouped chips of one kind, in library order.
function groups(list: SunoPrompt[]): [string, SunoPrompt[]][] {
  const out = new Map<string, SunoPrompt[]>();
  for (const p of list) out.set(p.group ?? "Other", [...(out.get(p.group ?? "Other") ?? []), p]);
  return [...out];
}

// Saves a value 700 ms after the last change (like the title cards); flushes when the page closes.
function useAutosave(value: SunoSongPrompt | null, save: (v: SunoSongPrompt) => Promise<void>) {
  const first = useRef(true);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!value) return;
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => {
      setState("saving");
      save(value)
        .then(() => (setState("saved"), setError(null)))
        .catch((e: Error) => (setState("error"), setError(e.message)));
    }, 700);
    return () => clearTimeout(t);
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps -- save is the same action every time
  return { state, error };
}

export function SunoBuilder({ value, onChange, library, saved }: { value: SunoSongPrompt; onChange: (v: SunoSongPrompt) => void; library: SunoPrompt[]; saved: string | null }) {
  const lyricsBox = useRef<HTMLTextAreaElement>(null);
  const [tipsOpen, setTipsOpen] = useState(false);
  const styles = library.filter((p) => p.kind === "style");
  const excludes = library.filter((p) => p.kind === "exclude");
  const tags = library.filter((p) => p.kind === "tag");
  const clashes = clashesOf(value.style, value.exclude);
  const set = (patch: Partial<SunoSongPrompt>) => onChange({ ...value, ...patch });
  const toggle = (box: "style" | "exclude", p: SunoPrompt) => set({ [box]: listHas(value[box], p.text) ? removeFromList(value[box], p.text) : addToList(value[box], p.text) });
  const putTag = (tag: string) => {
    const el = lyricsBox.current;
    const at = el ? el.selectionStart : value.lyrics.length;
    const r = insertTag(value.lyrics, at, tag);
    set({ lyrics: r.text });
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(r.cursor, r.cursor);
    });
  };
  const used = tagsIn(value.lyrics).length;

  const advice = adviseSuno(value);
  return (
    <div data-suno-builder className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3 text-sm" data-suno-setup>
        <label className="flex flex-col gap-1">
          <span className="text-muted-foreground text-xs">How you make it in Suno</span>
          <select data-suno-workflow className={cn(field, "w-64")} value={value.workflow ?? ""} onChange={(e) => set({ workflow: (e.target.value || undefined) as SunoWorkflow | undefined })}>
            <option value="">Not said</option>
            {SUNO_WORKFLOWS.map((w) => (
              <option key={w} value={w}>
                {WORKFLOW_LABEL[w]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1" title={value.model ? MODEL_HELP[value.model] ?? "" : ""}>
          <span className="text-muted-foreground text-xs">Model</span>
          <input data-suno-model list="suno-models" className={cn(field, "w-36")} value={value.model ?? ""} onChange={(e) => set({ model: e.target.value || undefined })} placeholder="v6.1" />
          <datalist id="suno-models">
            {SUNO_MODELS.map((m) => (
              <option key={m} value={m}>
                {MODEL_HELP[m]}
              </option>
            ))}
          </datalist>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-muted-foreground text-xs">Vocal Gender (Advanced Options)</span>
          <select data-suno-gender className={cn(field, "w-36")} value={value.vocalGender ?? ""} onChange={(e) => set({ vocalGender: (e.target.value || undefined) as "female" | "male" | undefined })}>
            <option value="">Not set</option>
            <option value="female">Female</option>
            <option value="male">Male</option>
          </select>
        </label>
        <label className="flex items-center gap-2 pb-2" title="More credits. Suno: for songs over two minutes, covers close to the original, steady vocals and style.">
          <input type="checkbox" data-suno-max checked={!!value.maxMode} onChange={(e) => set({ maxMode: e.target.checked || undefined })} /> Max Mode
        </label>
        {value.model && MODEL_HELP[value.model] ? <span className="text-muted-foreground pb-2 text-xs">{MODEL_HELP[value.model]}</span> : null}
      </div>

      <section data-suno-advice className="flex flex-col gap-1 rounded-md border border-fuchsia-300/20 bg-fuchsia-300/5 p-3">
        <h3 className="flex items-center gap-2 text-sm font-medium">
          <Lightbulb className="size-4 text-fuchsia-300" /> Adviser
        </h3>
        {advice.length ? (
          <ul className="flex flex-col gap-1.5">
            {advice.map((a) => (
              <li key={a.id} data-suno-advice-item={a.id} data-level={a.level} className="flex items-start gap-2 text-sm">
                {a.level === "warn" ? <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-300" /> : <span className="text-muted-foreground mt-0.5 w-4 shrink-0 text-center">•</span>}
                <span className={a.level === "warn" ? "text-amber-100" : "text-muted-foreground"}>{a.text}</span>
                {a.fix ? (
                  <Button size="sm" variant="secondary" className="ml-auto h-7 shrink-0" data-suno-fix={a.id} onClick={() => onChange(a.fix!.prompt)}>
                    {a.fix.label}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p data-suno-advice-ok className="text-muted-foreground text-sm">{value.style || value.lyrics ? "Nothing to change: this prompt follows Suno's advice." : "Start with a style block or paste your lyrics: advice shows here as you write."}</p>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="flex flex-col gap-2" data-suno-box="style">
          <div className="flex items-center gap-2">
            <h3 className="font-medium">Styles</h3>
            <span data-suno-count="style" className={cn("text-xs", value.style.length > STYLE_LIMIT ? "text-amber-300" : "text-muted-foreground")}>
              {value.style.length} / ~{STYLE_LIMIT} characters
            </span>
            <CopyButton text={value.style} className="ml-auto" label="Copy Styles" />
          </div>
          <Chips list={styles} has={(p) => listHas(value.style, p.text)} onClick={(p) => toggle("style", p)} kind="style" />
          <textarea data-suno-style aria-label="Styles" rows={4} className={field} value={value.style} onChange={(e) => set({ style: e.target.value })} placeholder="Click a style above, or type: genre, tempo, instruments, voice, production, mood" />
        </section>
        <section className="flex flex-col gap-2" data-suno-box="exclude">
          <div className="flex items-center gap-2">
            <h3 className="font-medium">Exclude</h3>
            <span className="text-muted-foreground text-xs">Advanced Options → Exclude</span>
            <CopyButton text={value.exclude} className="ml-auto" label="Copy Exclude" />
          </div>
          <Chips list={excludes} has={(p) => listHas(value.exclude, p.text)} onClick={(p) => toggle("exclude", p)} kind="exclude" />
          <textarea data-suno-exclude aria-label="Exclude" rows={4} className={field} value={value.exclude} onChange={(e) => set({ exclude: e.target.value })} placeholder="What Suno must leave out, separated by commas" />
          {clashes.length ? (
            <p data-suno-clash className="text-xs text-amber-300">
              Both wanted and excluded: {clashes.join(", ")}. Take it out of one of the two boxes.
            </p>
          ) : null}
        </section>
      </div>

      <section className="flex flex-col gap-2" data-suno-box="lyrics">
        <div className="flex items-center gap-2">
          <h3 className="font-medium">Lyrics with section tags</h3>
          <span data-suno-count="lyrics" className={cn("text-xs", value.lyrics.length > LYRICS_LIMIT ? "text-amber-300" : "text-muted-foreground")}>
            {used} tag{used === 1 ? "" : "s"} · {value.lyrics.length} / ~{LYRICS_LIMIT} characters
          </span>
          <CopyButton text={value.lyrics} className="ml-auto" label="Copy Lyrics" />
        </div>
        <p className="text-muted-foreground text-xs">Paste the lyrics, put the cursor on the line where a section starts, then click a tag: it goes on its own line above. This is only for Suno; the song&apos;s lyrics.txt for the videos stays as it is.</p>
        <div className="flex flex-col gap-1" data-suno-tags>
          {groups(tags).map(([g, list]) => (
            <div key={g} className="flex flex-wrap items-center gap-1">
              <span className="text-muted-foreground w-24 shrink-0 text-xs">{g}</span>
              {list.map((p) => (
                <button key={p.id} type="button" data-suno-tag={p.id} title={p.note ?? p.name} onClick={() => putTag(p.text)} className="hover:border-brand rounded-full border px-2 py-0.5 font-mono text-xs">
                  {p.text}
                </button>
              ))}
            </div>
          ))}
        </div>
        <textarea ref={lyricsBox} data-suno-lyrics aria-label="Lyrics for Suno" rows={14} className={cn(field, "font-mono")} value={value.lyrics} onChange={(e) => set({ lyrics: e.target.value })} spellCheck={false} placeholder={"[Intro: solo grand piano]\n\n[Verse 1: tender, conversational]\n…"} />
      </section>

      <section className="flex flex-col gap-2" data-suno-sliders>
        <h3 className="font-medium">Sliders</h3>
        <div className="grid gap-3 md:grid-cols-4">
          {SLIDER_HELP.map((s) => (
            <label key={s.key} className="flex flex-col gap-1 text-sm" title={s.help}>
              <span>{s.label}</span>
              <span className="flex items-center gap-1">
                <input
                  type="number"
                  min={0}
                  max={100}
                  data-suno-slider={s.key}
                  className={cn(field, "w-20")}
                  value={value.sliders[s.key] ?? ""}
                  onChange={(e) => {
                    const n = e.target.value === "" ? undefined : Math.max(0, Math.min(100, Number(e.target.value)));
                    const sliders = { ...value.sliders };
                    if (n === undefined || Number.isNaN(n)) delete sliders[s.key];
                    else sliders[s.key] = n;
                    set({ sliders });
                  }}
                />
                %
              </span>
              <span className="text-muted-foreground text-xs">{s.help}</span>
            </label>
          ))}
        </div>
      </section>

      <div className="flex items-center gap-3 text-xs">
        <button type="button" data-suno-tips-toggle onClick={() => setTipsOpen((x) => !x)} className="text-muted-foreground hover:text-foreground flex items-center gap-1">
          <ChevronDown className={cn("size-3.5 transition-transform", tipsOpen ? "" : "-rotate-90")} /> How to write Suno prompts
        </button>
        {saved ? <span data-suno-saved className="text-muted-foreground ml-auto">{saved}</span> : null}
      </div>
      {tipsOpen ? (
        <ul data-suno-tips className="text-muted-foreground list-disc pl-6 text-xs">
          {SUNO_TIPS.map((t) => (
            <li key={t}>{t}</li>
          ))}
          <li>
            Suno&apos;s own help is short (<a className="underline" href="https://help.suno.com/en/articles/3161921" target="_blank" rel="noreferrer">Exclude</a>, <a className="underline" href="https://help.suno.com/en/articles/6141377" target="_blank" rel="noreferrer">the sliders</a>, <a className="underline" href="https://help.suno.com/en/articles/9010177" target="_blank" rel="noreferrer">music terms</a>). The tag syntax and the length limits come from creators&apos; tests, not from Suno.
          </li>
        </ul>
      ) : null}
    </div>
  );
}

function Chips({ list, has, onClick, kind }: { list: SunoPrompt[]; has: (p: SunoPrompt) => boolean; onClick: (p: SunoPrompt) => void; kind: SunoKind }) {
  if (!list.length) return <p className="text-muted-foreground text-xs">No {KIND_LABEL[kind].toLowerCase()} in the library yet: add them on the Suno page.</p>;
  return (
    <div className="flex flex-wrap gap-1">
      {list.map((p) => {
        const on = has(p);
        return (
          <button key={p.id} type="button" data-suno-block={p.id} data-on={on ? "1" : "0"} title={`${p.text}${p.note ? `\n\n${p.note}` : ""}`} onClick={() => onClick(p)} className={cn("rounded-full border px-2 py-0.5 text-xs", on ? "border-brand bg-brand/15 text-foreground" : "text-muted-foreground hover:border-brand")}>
            {on ? "✓ " : "+ "}
            {p.name}
          </button>
        );
      })}
    </div>
  );
}

const savedText = (s: { state: string; error: string | null }, where: string) => (s.state === "saving" ? "Saving…" : s.state === "saved" ? `Saved ${where}` : s.state === "error" ? `Not saved: ${s.error}` : null);

// The Suno page: the builder (its prompt kept in workspace\suno-prompts.json "draft") and the library.
export function SunoView() {
  const [page, setPage] = useState<SunoPage | null>(null);
  const [draft, setDraft] = useState<SunoSongPrompt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const autosave = useAutosave(draft, async (d) => void (await post({ action: "draft", draft: d })));

  useEffect(() => {
    send<SunoPage>("/api/suno-prompts")
      .then((p) => (setPage(p), setDraft(p.draft)))
      .catch((e: Error) => setError(e.message));
  }, []);
  const act = async (body: Record<string, unknown>) => {
    setError(null);
    try {
      setPage(await post(body));
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  };

  if (!page || !draft) return <p className={cn("p-6 text-sm", error ? "text-red-300" : "text-muted-foreground")}>{error ?? "Loading the Suno prompt adviser…"}</p>;
  return (
    <div data-suno-page className="flex flex-col gap-6 p-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display flex items-center gap-2 text-2xl">
          <FeatureIcon feature="suno" className="size-6" /> Suno prompt adviser
        </h1>
        <p className="text-muted-foreground max-w-3xl text-sm">
          Your Suno prompts in one place, with advice from Suno&apos;s help center as you write. Click the blocks you want, add the section tags to your lyrics, then copy each box into Suno&apos;s Advanced (Custom) mode. To keep the prompt with a song, use <b>Song Details → Suno prompt</b>.
        </p>
      </div>
      {error ? <p data-suno-error className="rounded-md border border-red-400/30 bg-red-400/10 px-3 py-2 text-sm text-red-200">{error}</p> : null}
      <section className="bg-card rounded-lg border p-4">
        <div className="mb-3 flex items-center gap-2">
          <h2 className="font-display text-lg">Build a prompt</h2>
          <Button size="sm" variant="ghost" className="ml-auto" data-suno-clear onClick={() => setDraft(fresh())} title="Empty the boxes (the library stays)">
            <RotateCcw /> Start again
          </Button>
        </div>
        <SunoBuilder value={draft} onChange={setDraft} library={page.prompts} saved={savedText(autosave, "on this page")} />
      </section>
      <SunoLibraryEditor page={page} act={act} />
    </div>
  );
}

function SunoLibraryEditor({ page, act }: { page: SunoPage; act: (b: Record<string, unknown>) => Promise<boolean> }) {
  const [adding, setAdding] = useState<SunoKind | null>(null);
  const [showRemoved, setShowRemoved] = useState(false);
  return (
    <div data-suno-library className="flex flex-col gap-6">
      {(["style", "exclude", "tag"] as const).map((kind) => (
        <section key={kind} data-suno-kind={kind} className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-lg">{KIND_LABEL[kind]}</h2>
            <span className="text-muted-foreground text-xs">{KIND_HELP[kind]}</span>
            <Button size="sm" variant="secondary" className="ml-auto" data-suno-add={kind} onClick={() => setAdding(kind)}>
              <Plus /> New {KIND_ONE[kind].toLowerCase()}
            </Button>
          </div>
          {adding === kind ? <PromptForm kind={kind} onCancel={() => setAdding(null)} onSave={async (p) => (await act({ action: "save", prompt: p })) && setAdding(null)} /> : null}
          <div className="grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(min(100%,22rem),1fr))]">
            {page.prompts
              .filter((p) => p.kind === kind)
              .map((p) => (
                <PromptCard key={p.id} prompt={p} act={act} />
              ))}
          </div>
        </section>
      ))}
      <div className="flex flex-wrap items-center gap-3 text-xs">
        {page.removed.length ? (
          <button type="button" data-suno-removed-toggle className="text-muted-foreground hover:text-foreground underline" onClick={() => setShowRemoved((x) => !x)}>
            {showRemoved ? "Hide" : "Show"} removed prompts ({page.removed.length})
          </button>
        ) : null}
        <button type="button" data-suno-add-seed className="text-muted-foreground hover:text-foreground underline" onClick={() => void act({ action: "add-missing-seed" })} title="The app's starting prompts that are neither in your library nor removed">
          Add the app&apos;s starting prompts that are missing
        </button>
        <span className="text-muted-foreground">Saved in {page.file}</span>
      </div>
      {showRemoved && page.removed.length ? (
        <ul className="flex flex-col gap-1 text-xs">
          {page.removed.map((p) => (
            <li key={p.id} data-suno-removed={p.id} className="flex items-center gap-2">
              <span className="text-muted-foreground w-24">{KIND_ONE[p.kind]}</span>
              <span>{p.name}</span>
              <Button size="sm" variant="secondary" onClick={() => void act({ action: "restore", id: p.id })}>
                Restore
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function PromptCard({ prompt, act }: { prompt: SunoPrompt; act: (b: Record<string, unknown>) => Promise<boolean> }) {
  const [editing, setEditing] = useState(false);
  if (editing) return <PromptForm kind={prompt.kind} start={prompt} onCancel={() => setEditing(false)} onSave={async (p) => (await act({ action: "save", prompt: { ...p, id: prompt.id } })) && setEditing(false)} />;
  return (
    <div data-suno-prompt={prompt.id} className="bg-card flex flex-col gap-1 rounded-lg border p-3 text-sm">
      <div className="flex items-center gap-2">
        <span className="font-medium">{prompt.name}</span>
        {prompt.group ? <span className="text-muted-foreground rounded-full border px-2 text-xs">{prompt.group}</span> : null}
      </div>
      <p className={cn("text-muted-foreground", prompt.kind === "tag" && "font-mono")}>{prompt.text}</p>
      {prompt.note ? <p className="text-muted-foreground text-xs italic">{prompt.note}</p> : null}
      <div className="mt-1 flex gap-2">
        <CopyButton text={prompt.text} />
        <Button size="sm" variant="ghost" data-suno-edit={prompt.id} onClick={() => setEditing(true)}>
          Edit
        </Button>
        <Button size="sm" variant="ghost" className="ml-auto" data-suno-remove={prompt.id} title="Remove (Restore at the bottom of the page)" onClick={() => void act({ action: "remove", id: prompt.id })}>
          <Trash2 className="size-4" />
        </Button>
      </div>
    </div>
  );
}

function PromptForm({ kind, start, onSave, onCancel }: { kind: SunoKind; start?: SunoPrompt; onSave: (p: Omit<SunoPrompt, "id">) => void; onCancel: () => void }) {
  const [name, setName] = useState(start?.name ?? "");
  const [text, setText] = useState(start?.text ?? "");
  const [group, setGroup] = useState(start?.group ?? "");
  const [note, setNote] = useState(start?.note ?? "");
  return (
    <form
      data-suno-form={kind}
      className="bg-card flex flex-col gap-2 rounded-lg border p-3 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ kind, name, text, group: group || undefined, note: note || undefined });
      }}
    >
      <span className="font-medium">{start ? `Edit ${KIND_ONE[kind].toLowerCase()}` : `New ${KIND_ONE[kind].toLowerCase()}`}</span>
      <input autoFocus aria-label="Name" data-suno-form-name className={field} value={name} onChange={(e) => setName(e.target.value)} placeholder="Name (e.g. Whispered outro)" />
      {kind === "tag" ? (
        <input aria-label="Tag" data-suno-form-text className={cn(field, "font-mono")} value={text} onChange={(e) => setText(e.target.value)} placeholder="[Outro – whispered]" />
      ) : (
        <textarea aria-label="Words" data-suno-form-text rows={3} className={field} value={text} onChange={(e) => setText(e.target.value)} placeholder={kind === "style" ? "solo concert grand piano, warm full low end, …" : "electric piano, synth piano, …"} />
      )}
      <div className="flex gap-2">
        <input aria-label="Group" data-suno-form-group className={field} value={group} onChange={(e) => setGroup(e.target.value)} placeholder="Group (e.g. Vocal, Piano)" />
        <input aria-label="Note" data-suno-form-note className={field} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note for you (optional)" />
      </div>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={!text.trim()} data-suno-form-save>
          Save
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

// Prepare → Song Details → Suno prompt: the prompt this song was made with (song.json "suno"), built the same way.
export function SongSunoField({ projectId }: { projectId: string }) {
  const [library, setLibrary] = useState<SunoPage | null>(null);
  const [value, setValue] = useState<SunoSongPrompt | null>(null);
  const [open, setOpen] = useState(false);
  const [hasPrompt, setHasPrompt] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const autosave = useAutosave(value, async (v) => {
    const r = await send<{ prompt: SunoSongPrompt | null }>(`/api/songs/${projectId}/suno`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: v }) });
    setHasPrompt(!!r.prompt);
  });

  useEffect(() => {
    Promise.all([send<SunoPage>("/api/suno-prompts"), send<{ prompt: SunoSongPrompt | null }>(`/api/songs/${projectId}/suno`)])
      .then(([lib, s]) => (setLibrary(lib), setValue(s.prompt ?? fresh()), setHasPrompt(!!s.prompt)))
      .catch((e: Error) => setError(e.message));
  }, [projectId]);

  if (!library || !value) return error ? <p className="text-sm text-red-300">{error}</p> : null;
  const draftHasWords = !!(library.draft.style || library.draft.exclude || library.draft.lyrics);
  return (
    <section data-song-suno className="flex flex-col gap-2 rounded-lg border p-4">
      <button type="button" data-song-suno-toggle className="flex items-center gap-2 text-left" onClick={() => setOpen((x) => !x)}>
        <ChevronDown className={cn("size-4 transition-transform", open ? "" : "-rotate-90")} />
        <Music2 className="size-4 text-fuchsia-300" />
        <span className="font-medium">Suno prompt</span>
        <span data-song-suno-state className="text-muted-foreground text-xs">{hasPrompt ? (value.style ? value.style.slice(0, 90) + (value.style.length > 90 ? "…" : "") : "saved") : "The prompt this song was made with in Suno: not saved yet"}</span>
      </button>
      {open ? (
        <>
          {draftHasWords ? (
            <div className="flex items-center gap-2 text-xs">
              <Button size="sm" variant="secondary" data-song-suno-from-page onClick={() => setValue({ ...library.draft, sliders: { ...library.draft.sliders } })}>
                Use the prompt from the Suno page
              </Button>
              <span className="text-muted-foreground">Replaces the boxes below with what is on the Suno page.</span>
            </div>
          ) : null}
          <SunoBuilder value={value} onChange={setValue} library={library.prompts} saved={savedText(autosave, "in song.json")} />
        </>
      ) : null}
    </section>
  );
}
