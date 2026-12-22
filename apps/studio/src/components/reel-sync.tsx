"use client";

// Sync Reels (22 Dec 2026, Paul: "songs without any reels still appear on my website as reels"; data-reel-sync,
// data-reel-sync-open, data-reel-sync-row, data-reel-sync-send): the website shows exactly the Reels each song has an
// Instagram link for here (Song Details → Links), in that order, with a picture from the Reel video. The button
// shows what would change first; nothing reaches the website before "Sync Reels on the website".
import { Clapperboard, Loader2, X } from "lucide-react";
import { useState } from "react";

import type { ReelSyncResult } from "@lyric/video/reel-sync-node";

import { GoingLive } from "@/components/going-live";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

export function ReelSyncButton() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<"preview" | "send" | null>(null);
  const [plan, setPlan] = useState<ReelSyncResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sentAt, setSentAt] = useState<string | null>(null);

  const run = async (preview: boolean) => {
    setBusy(preview ? "preview" : "send");
    setError(null);
    try {
      const r = await api("/api/website/reels", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ preview }) });
      const j = (await r.json()) as ReelSyncResult & { error?: string };
      if (!r.ok) throw new Error(j.error ?? "The website could not be read.");
      setPlan(j);
      if (j.status === "sent") setSentAt(new Date().toISOString());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="relative" data-reel-sync>
      <Button size="sm" variant="secondary" onClick={() => { setOpen(true); setPlan(null); setSentAt(null); void run(true); }} data-reel-sync-open>
        <Clapperboard /> Sync Reels
      </Button>
      {open ? (
        <div className="bg-popover absolute right-0 z-50 mt-2 flex w-[30rem] flex-col gap-3 rounded-lg border p-4 shadow-xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-medium">Reels on the website</p>
              <p className="text-muted-foreground text-xs">The website shows only the Reels a song has an Instagram link for here (Song Details → Links), with a picture from the Reel video.</p>
            </div>
            <button type="button" aria-label="Close" className="text-muted-foreground hover:text-foreground" onClick={() => setOpen(false)}><X className="size-4" /></button>
          </div>
          {busy === "preview" ? <p className="text-muted-foreground flex items-center gap-2 text-sm"><Loader2 className="size-4 animate-spin" /> Reading the website and the Reel videos…</p> : null}
          {error ? <p className="text-sm text-red-300">{error}</p> : null}
          {plan ? (
            <>
              <p className="text-sm">{plan.summary}</p>
              {plan.rows.length ? (
                <ul className="flex max-h-72 flex-col gap-1 overflow-auto text-xs">
                  {plan.rows.map((r) => (
                    <li key={r.page} className="flex justify-between gap-3 border-b py-1" data-reel-sync-row={r.page}>
                      <span>{r.title}</span>
                      <span className="text-muted-foreground shrink-0">
                        {r.before} → {r.after}
                        {r.removed ? ` · ${r.removed} removed` : ""}
                        {r.added.length ? ` · ${r.added.length} added` : ""}
                        {r.pictures ? ` · ${r.pictures} new picture${r.pictures === 1 ? "" : "s"}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
              {plan.untouched.length ? <p className="text-muted-foreground text-xs">Left as they are (not in Lyric Studio): {plan.untouched.join(", ")}.</p> : null}
              {plan.status === "preview" ? (
                <Button size="sm" disabled={!!busy} onClick={() => void run(false)} data-reel-sync-send>
                  {busy === "send" ? <Loader2 className="animate-spin" /> : null} Sync Reels on the website
                </Button>
              ) : null}
              {plan.status === "sent" && plan.commitUrl && sentAt ? <GoingLive commitUrl={plan.commitUrl} since={sentAt} className="text-xs" /> : null}
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
