"use client";

// The moving cover's effect (16 Dec 2026, Paul: "each song might need different effects"): four choices, saved here,
// sent by Publish. In Publish under the moving-cover preview (the song's own cover, or its EP's, shared by its songs)
// and in the EP checklist.
import { useState } from "react";

import { COVER_EFFECTS, type CoverEffect } from "@lyric/video/website";

import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

export function CoverEffectPicker({ value, onSite, target, onChange, className }: {
  value: CoverEffect;
  onSite?: CoverEffect;
  target: { id: string; scope: "song" | "ep" } | { ep: string };
  onChange?: (e: CoverEffect) => void;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hint = COVER_EFFECTS.find((e) => e.value === value)?.hint;
  const pick = async (effect: CoverEffect) => {
    setBusy(true);
    setError(null);
    try {
      const r = await api("/api/cover-effect", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...target, effect }) });
      const d = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) throw new Error(d.error ?? "Not saved");
      onChange?.(effect);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={cn("flex flex-col gap-1 text-xs", className)} data-cover-effect={value}>
      <label className="text-muted-foreground flex items-center gap-2">
        Effect
        <select className="bg-background text-foreground h-7 flex-1 rounded-md border px-1.5" value={value} disabled={busy} onChange={(e) => void pick(e.target.value as CoverEffect)} data-cover-effect-select>
          {COVER_EFFECTS.map((e) => (
            <option key={e.value} value={e.value}>{e.label}</option>
          ))}
        </select>
      </label>
      {hint ? <p className="text-muted-foreground">{hint}</p> : null}
      {onSite && onSite !== value ? <p className="text-brand" data-cover-effect-pending>Saved here: goes to the website with Publish.</p> : null}
      {error ? <p className="text-red-300">{error}</p> : null}
    </div>
  );
}
