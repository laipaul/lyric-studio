"use client";

// Prepare → Creation: the song's Style code (2 Dec 2026). The Midjourney --sref code or mood board code (with any --sw
// or --style raw) that goes at the end of every picture prompt of this song, so all its pictures share one look. Saved
// in song.json when the box is left; Copy puts it on the clipboard. The app never calls Midjourney.
import { useCallback, useEffect, useState } from "react";

import { api } from "@/lib/api";

export function StyleCodeBox({ projectId }: { projectId: string }) {
  const [saved, setSaved] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const send = useCallback(
    async (init?: RequestInit) => {
      try {
        const r = await api(`/api/songs/${projectId}/style-code`, init);
        const d = (await r.json()) as { code?: string | null; error?: string };
        if (!r.ok || d.error) throw new Error(d.error ?? `The studio answered ${r.status}`);
        setSaved(d.code ?? null);
        setText(d.code ?? "");
        setLoaded(true);
        return true;
      } catch (e) {
        setNote({ ok: false, text: (e as Error).message });
        return false;
      }
    },
    [projectId],
  );
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the song's code, read once it is shown
    void send();
  }, [send]);

  async function save() {
    if (text.trim() === (saved ?? "")) return;
    if (await send({ method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: text }) })) setNote({ ok: true, text: text.trim() ? "Saved." : "Removed." });
  }

  async function copy() {
    const code = text.trim();
    if (!code) return;
    await save();
    try {
      await navigator.clipboard.writeText(code);
      setNote({ ok: true, text: "Copied. Paste it at the end of any Midjourney prompt (the shot prompts already have it)." });
    } catch {
      setNote({ ok: false, text: "Your browser did not allow copying: select the text and press Ctrl+C." });
    }
  }

  if (!loaded) return note ? <p className="text-xs text-red-300">{note.text}</p> : null;
  return (
    <div data-style-code className="bg-card/40 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border p-2 text-xs">
      <label className="flex min-w-0 flex-1 items-center gap-1.5 font-medium" title="Your Midjourney style for this song: a --sref code or mood board code, with any --sw or --style raw. Paste it into every picture prompt of the song so they all share one look.">
        <span className="shrink-0">Style code</span>
        <input
          data-style-code-input
          value={text}
          maxLength={500}
          placeholder="e.g. --sref 1234567 --sw 150 --style raw"
          onChange={(e) => {
            setText(e.target.value);
            setNote(null);
          }}
          onBlur={() => void save()}
          onKeyDown={(e) => {
            if (e.key === "Enter") void save();
          }}
          className="bg-background min-w-0 flex-1 rounded-md border px-2 py-1 font-mono font-normal"
        />
      </label>
      <button type="button" data-style-code-copy disabled={!text.trim()} onClick={() => void copy()} className="text-brand shrink-0 hover:underline disabled:opacity-40 disabled:no-underline">
        Copy
      </button>
      {note ? (
        <span data-style-code-note className={note.ok ? "text-muted-foreground w-full" : "w-full text-red-300"}>
          {note.text}
        </span>
      ) : !text.trim() ? (
        <span className="text-muted-foreground w-full">Paste your Midjourney --sref or mood board code. It is added to every shot prompt of this song, so all its pictures share one look.</span>
      ) : null}
    </div>
  );
}
