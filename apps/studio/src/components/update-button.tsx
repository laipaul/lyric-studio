"use client";

// The header's Update button (11 Dec 2026, Paul: "how would i remember all these cmds"). It appears when GitHub has a
// newer Lyric Studio, lists what is new, and on a click updates the app (your changes are kept), which restarts by
// itself; this window waits and reloads when the new version answers. No commands to run.
import { Download, Loader2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

type Check = { behind: number; changes: string[]; error: string | null; state: "idle" | "running" | "done" | "failed"; log: string };

async function commitNow(): Promise<string | null> {
  try {
    const r = await fetch("/api/health", { cache: "no-store", signal: AbortSignal.timeout(3000) });
    return ((await r.json()) as { commit?: string }).commit ?? null;
  } catch {
    return null; // restarting
  }
}

export function UpdateButton() {
  const [check, setCheck] = useState<Check | null>(null);
  const [open, setOpen] = useState(false);
  const [updating, setUpdating] = useState<{ from: string | null; since: number; down: boolean } | null>(null);

  const load = useCallback(async (now = false) => {
    try {
      const r = await fetch(`/api/app-update${now ? "?now" : ""}`, { cache: "no-store" });
      if (r.ok) setCheck((await r.json()) as Check);
    } catch {
      // the app is restarting
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(() => void load(), 4000); // after the page has settled
    const every = setInterval(() => void load(), 30 * 60_000);
    return () => (clearTimeout(first), clearInterval(every));
  }, [load]);

  // While updating: wait for the app to go away and come back with another version, then reload.
  useEffect(() => {
    if (!updating) return;
    const t = setInterval(() => {
      void (async () => {
        const c = await commitNow();
        if (!c) return setUpdating((u) => (u && !u.down ? { ...u, down: true } : u));
        if (c !== updating.from) return location.reload();
        // Still the old version: the update may have stopped before the restart (it says why).
        const r = await fetch("/api/app-update", { cache: "no-store" }).catch(() => null);
        const s = r?.ok ? ((await r.json()) as Check) : null;
        if (s?.state === "failed" || (s?.state === "done" && Date.now() - updating.since > 30_000)) {
          setUpdating(null);
          setCheck(s);
          setOpen(true);
        }
      })();
    }, 3000);
    return () => clearInterval(t);
  }, [updating]);

  const start = async () => {
    const from = await commitNow();
    await fetch("/api/app-update", { method: "POST" });
    setOpen(false);
    setUpdating({ from, since: Date.now(), down: false });
  };

  if (updating)
    return (
      <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-3 bg-black/80 text-center" data-app-updating>
        <Loader2 className="text-brand size-8 animate-spin" />
        <p className="text-lg font-medium">Updating Lyric Studio…</p>
        <p className="text-muted-foreground max-w-sm text-sm">
          {updating.down ? "Building and starting the new version. This window reloads by itself (usually 2 to 4 minutes)." : "Getting the new version. Your songs and pictures are not touched."}
        </p>
      </div>
    );
  if (!check || (!check.behind && check.state !== "failed")) return null;
  return (
    <div className="relative">
      <Button size="sm" variant={check.state === "failed" ? "destructive" : "default"} onClick={() => setOpen((x) => !x)} data-app-update>
        <Download /> {check.state === "failed" && !check.behind ? "Update stopped" : `Update${check.behind > 1 ? ` (${check.behind} new)` : ""}`}
      </Button>
      {open ? (
        <div className="bg-popover absolute right-0 z-50 mt-2 w-96 rounded-xl border p-3 text-sm shadow-lg" data-app-update-panel>
          {check.state === "failed" ? (
            <div className="mb-3 flex flex-col gap-1">
              <p className="text-destructive font-medium">The last update stopped. Nothing is lost.</p>
              <pre className="bg-muted max-h-40 overflow-auto rounded p-2 text-[11px] whitespace-pre-wrap">{check.log || "No details."}</pre>
              <p className="text-muted-foreground text-xs">Show this to Claude, or try again.</p>
            </div>
          ) : null}
          {check.behind ? (
            <>
              <p className="font-medium">A newer Lyric Studio is ready</p>
              <ul className="text-muted-foreground my-2 list-disc space-y-0.5 pl-4 text-xs">
                {check.changes.map((c) => (
                  <li key={c}>{c.split(" (")[0].split(":").slice(0, 2).join(":")}</li>
                ))}
              </ul>
              <p className="text-muted-foreground mb-3 text-xs">The app restarts by itself (2 to 4 minutes). Your work, files and keys are kept. A video or picture being made right now would be stopped: wait until Tasks is empty.</p>
            </>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
              Later
            </Button>
            <Button size="sm" onClick={() => void start()} data-app-update-start>
              <Download /> Update now
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
