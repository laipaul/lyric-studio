"use client";

// "Going live…" → "Live" / "The website didn't update" (15 Dec 2026, Paul: "well at the moment it says green after
// seconds"): after a commit to the website, asks /api/website-live every 15 s until the deployed site has it (and the
// page answers with its title), for up to 10 minutes. packages/video/src/node/site-live.ts.
import { AlertTriangle, CheckCircle2, ExternalLink, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

type State = "pending" | "live" | "failed";
const commitOf = (url: string | null | undefined) => (url ?? "").match(/\/commit\/([0-9a-f]{7,40})/i)?.[1] ?? null;

export function useGoingLive(commitUrl: string | null | undefined, since: string | null | undefined, page?: string | null, title?: string | null): { state: State | null; buildsUrl: string | null } {
  const commit = commitOf(commitUrl);
  const [s, setS] = useState<{ state: State | null; buildsUrl: string | null }>({ state: commit ? "pending" : null, buildsUrl: null });
  useEffect(() => {
    if (!commit || !since) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const q = new URLSearchParams({ commit, since, ...(page ? { page } : {}), ...(title ? { title } : {}) });
    const ask = async () => {
      try {
        const r = await api(`/api/website-live?${q}`);
        const d = (await r.json()) as { state?: State; buildsUrl?: string };
        if (stop) return;
        if (d.state) setS({ state: d.state, buildsUrl: d.buildsUrl ?? null });
        if (d.state === "live" || d.state === "failed") return;
      } catch {
        // try again
      }
      if (!stop) timer = setTimeout(() => void ask(), 15_000);
    };
    setS({ state: "pending", buildsUrl: null });
    void ask();
    return () => {
      stop = true;
      if (timer) clearTimeout(timer);
    };
  }, [commit, since, page, title]);
  return s;
}

// The line under a send's result. compact: the Library card's chip text only.
export function GoingLive({ commitUrl, since, page, title, className }: { commitUrl: string | null | undefined; since: string | null | undefined; page?: string | null; title?: string | null; className?: string }) {
  const { state, buildsUrl } = useGoingLive(commitUrl, since, page, title);
  if (!state) return null;
  return (
    <span data-going-live={state} className={cn("inline-flex flex-wrap items-center gap-1.5 text-sm", state === "live" ? "text-emerald-200" : state === "failed" ? "text-red-200" : "text-amber-200", className)}>
      {state === "pending" ? <Loader2 className="size-4 animate-spin" /> : state === "live" ? <CheckCircle2 className="size-4" /> : <AlertTriangle className="size-4" />}
      {state === "pending"
        ? "Going live… (the website is being built, usually 1 to 3 minutes)"
        : state === "live"
          ? "Live on the website."
          : "The website didn't update: the build failed or has not finished after 10 minutes. Nothing is lost: the next send that builds puts it live."}
      {state === "failed" && buildsUrl ? (
        <a href={buildsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">
          See the builds <ExternalLink className="size-3" />
        </a>
      ) : null}
    </span>
  );
}
