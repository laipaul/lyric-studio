"use client";

// Hide from website / Show on website (15 Dec 2026, Paul: "then I need a button on Lyric Studio to do that", after
// taking two EPs and their songs off the site). A song's page (Publish tab) or a whole EP with its songs (the Library's
// EP checklist): one commit that only switches the pages' "published"; nothing is deleted, and Publish keeps a hidden
// page hidden. Asks first, listing the pages. packages/video/src/node/site-visibility.ts.
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import type { VisibilityResult } from "@lyric/video/site-visibility";

import { GoingLive } from "@/components/going-live";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

export function SiteVisibilityButton({ songId, ep, className, onChange }: { songId?: string; ep?: string; className?: string; onChange?: () => void }) {
  const [state, setState] = useState<VisibilityResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<VisibilityResult | null>(null);
  const q = songId ? `id=${encodeURIComponent(songId)}` : `ep=${encodeURIComponent(ep ?? "")}`;
  const load = useCallback(async () => {
    try {
      const r = await api(`/api/site-visibility?${q}`);
      const d = (await r.json()) as VisibilityResult & { error?: string };
      if (!r.ok || d.error) throw new Error(d.error ?? `The studio answered ${r.status}`);
      setState(d);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [q]);
  useEffect(() => {
    void load();
  }, [load]);
  if (error && !state) return null; // no token, or not on the website: nothing to hide
  if (state && !state.items.length) return null;
  // Shown when every page is shown; an EP with some pages hidden offers Hide for the rest.
  const anyShown = !!state?.items.some((i) => i.published);
  const visible = !anyShown; // what the button would set
  const change = state?.items.filter((i) => i.published !== visible) ?? [];
  const label = ep ? (visible ? "Show EP on website" : "Hide EP from website") : visible ? "Show on website" : "Hide from website";
  const go = async () => {
    setBusy(true);
    try {
      const r = await api("/api/site-visibility", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(songId ? { id: songId } : { ep }), visible }) });
      const d = (await r.json()) as VisibilityResult & { error?: string };
      if (!r.ok || d.error) throw new Error(d.error ?? `The studio answered ${r.status}`);
      setDone(d);
      setState(d);
      setAsk(false);
      onChange?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className={cn("inline-flex flex-col gap-1", className)}>
      <Button variant="outline" size="sm" className="h-9" disabled={!state || busy} onClick={() => { setError(null); setAsk(true); }} data-site-visibility={!state ? "loading" : anyShown ? "shown" : "hidden"}>
        {!state || busy ? <Loader2 className="animate-spin" /> : visible ? <Eye /> : <EyeOff />} {label}
      </Button>
      {done ? (
        <span className="text-muted-foreground text-xs" data-site-visibility-done>
          {done.summary} <GoingLive commitUrl={done.commitUrl} since={done.at} className="text-xs" />
        </span>
      ) : null}
      <Dialog open={ask} onOpenChange={setAsk}>
        <DialogContent data-site-visibility-ask>
          <DialogHeader>
            <DialogTitle>{label}?</DialogTitle>
            <DialogDescription>
              {visible ? "This shows the page again on your website." : "This hides the page; nothing is deleted."} {change.length === 1 ? "This page:" : `These ${change.length} pages:`}
            </DialogDescription>
          </DialogHeader>
          <ul className="flex flex-col gap-1 text-sm" data-site-visibility-list>
            {change.map((i) => (
              <li key={i.path} className="flex items-center gap-2">
                {visible ? <Eye className="text-muted-foreground size-4" /> : <EyeOff className="text-muted-foreground size-4" />}
                {i.kind === "ep" ? `The EP page: ${i.title}` : i.title}
              </li>
            ))}
          </ul>
          {state?.missing.length ? <p className="text-muted-foreground text-xs">Not on the website: {state.missing.join(", ")}.</p> : null}
          {error ? <p className="text-sm text-red-300">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setAsk(false)}>
              Cancel
            </Button>
            <Button onClick={() => void go()} disabled={busy || !change.length} data-site-visibility-confirm>
              {busy ? <Loader2 className="animate-spin" /> : null} {label}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </span>
  );
}
