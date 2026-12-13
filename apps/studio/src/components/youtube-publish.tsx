"use client";

import { Check, ExternalLink, Link2, Search, Upload } from "lucide-react";
import { useEffect, useState } from "react";

import { CopyButton } from "@/components/copy-button";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

type Status = { folder: string; client: boolean; connected: boolean; channel: { id: string; title: string } | null };
type Found = { id: string; title: string; publishedAt: string; privacy?: string; thumbnail?: string; url: string };

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

// Post → a YouTube video (13 Dec 2026): publishing in three steps. 1) open YouTube Studio's upload page; 2) the title,
// description (with chapters), tags and files are the Post panel's own, above and below; 3) the app finds the uploaded
// video on Paul's channel (read-only) and saves its link in the song's links, which Publish sends to the website.
// Uploading from here comes once Google has audited the app (API uploads stay locked private until then).
export function YouTubePublish({ projectId, onLinked }: { projectId: string; onLinked?: () => void }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [linked, setLinked] = useState<string | null>(null);
  const [found, setFound] = useState<{ matches: Found[]; latest: Found[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paste, setPaste] = useState("");

  const loadStatus = () =>
    api("/api/youtube", { cache: "no-store" })
      .then((r) => r.json())
      .then((s: Status) => setStatus(s))
      .catch(() => setStatus(null));
  useEffect(() => {
    void loadStatus();
    api(`/api/songs/${projectId}/links`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { links?: { service: string; url: string }[] }) => setLinked(d.links?.find((l) => l.service === "youtube")?.url ?? null))
      .catch(() => undefined);
  }, [projectId]);

  const find = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api(`/api/songs/${projectId}/youtube`, { cache: "no-store" });
      const body = (await r.json()) as { matches?: Found[]; latest?: Found[]; linked?: string | null; error?: string };
      if (!r.ok || body.error) throw new Error(body.error ?? "Could not read the channel");
      setFound({ matches: body.matches ?? [], latest: body.latest ?? [] });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const saveLink = async (url: string) => {
    setBusy(true);
    setError(null);
    try {
      if (linked && linked !== url) await api(`/api/songs/${projectId}/links`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "remove", url: linked }) });
      const r = await api(`/api/songs/${projectId}/links`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "add", url }) });
      const body = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok || body.error) throw new Error(body.error ?? "Could not save the link");
      setLinked(url);
      setFound(null);
      setPaste("");
      onLinked?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const row = (v: Found) => (
    <li key={v.id} className="flex items-center gap-3" data-youtube-found={v.id}>
      {v.thumbnail ? (
        // eslint-disable-next-line @next/next/no-img-element -- YouTube's own thumbnail of the video
        <img src={v.thumbnail} alt="" className="aspect-video w-24 shrink-0 rounded object-cover" />
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col text-xs">
        <span className="truncate font-medium">{v.title}</span>
        <span className="text-muted-foreground">
          {day(v.publishedAt)}
          {v.privacy ? ` · ${v.privacy}` : ""}
        </span>
      </div>
      <Button size="sm" variant={linked === v.url ? "secondary" : "default"} disabled={busy || linked === v.url} onClick={() => void saveLink(v.url)}>
        {linked === v.url ? <Check /> : <Link2 />} {linked === v.url ? "Linked" : "Use this link"}
      </Button>
    </li>
  );

  return (
    <section className="border-brand/30 bg-brand/5 flex flex-col gap-3 rounded-lg border p-3 text-sm" data-youtube-publish>
      <h3 className="font-medium">Publish on YouTube</h3>
      <ol className="text-muted-foreground flex list-decimal flex-col gap-1 pl-5 text-xs">
        <li>
          Open YouTube&apos;s upload page and drag in the video (Save it below, or Open folder).
          <Button size="sm" variant="secondary" className="ml-2" asChild>
            <a href="https://www.youtube.com/upload" target="_blank" rel="noreferrer" data-youtube-upload>
              <Upload /> Open YouTube upload
            </a>
          </Button>
        </li>
        <li>Copy the title, description (chapters included) and tags from here, and set the thumbnail.</li>
        <li>Once it is up, get its link back: the song&apos;s page on the website shows the video at the next Publish.</li>
      </ol>

      {linked ? (
        <p className="flex flex-wrap items-center gap-2 text-xs" data-youtube-linked>
          <Check className="size-3.5 text-emerald-300" /> Linked:
          <a href={linked} target="_blank" rel="noreferrer" className="text-brand underline-offset-2 hover:underline">
            {linked.replace(/^https?:\/\//, "")} <ExternalLink className="inline size-3" />
          </a>
        </p>
      ) : null}

      {status?.connected ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => void find()} disabled={busy} data-youtube-find>
              <Search /> {busy ? "Looking…" : linked ? "Find it again on my channel" : "Find it on my channel"}
            </Button>
            {status.channel ? <span className="text-muted-foreground text-xs">{status.channel.title}</span> : null}
          </div>
          {found ? (
            found.matches.length ? (
              <ul className="flex flex-col gap-2">{found.matches.map(row)}</ul>
            ) : (
              <div className="flex flex-col gap-2 text-xs">
                <p className="text-muted-foreground">No video on the channel has this song&apos;s title yet (YouTube can take a minute after the upload). The latest uploads:</p>
                <ul className="flex flex-col gap-2">{found.latest.map(row)}</ul>
              </div>
            )
          ) : null}
        </div>
      ) : status ? (
        <div className="text-muted-foreground flex flex-col gap-2 text-xs" data-youtube-setup>
          {status.client ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" asChild>
                <a href="/api/youtube/connect" target="_blank" rel="noreferrer">
                  Connect YouTube (once)
                </a>
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void loadStatus()}>
                Done, check again
              </Button>
              <span>Lets the app see your channel&apos;s videos, read-only, to bring their links back.</span>
            </div>
          ) : (
            <p className="flex flex-wrap items-center gap-2">
              To bring links back by itself, save your Google OAuth client file (Desktop app) as <code>client.json</code> in
              <code>{status.folder}</code>
              <CopyButton text={status.folder} label="Copy folder" />
              <Button size="sm" variant="ghost" onClick={() => void loadStatus()}>
                Check again
              </Button>
            </p>
          )}
        </div>
      ) : null}

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const url = paste.trim();
          if (!/^https?:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(url)) return setError("Paste a YouTube link (youtube.com/watch?v=… or youtu.be/…)");
          void saveLink(url);
        }}
      >
        <input
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
          placeholder="…or paste the video's link"
          className="bg-background min-w-56 flex-1 rounded-md border px-2 py-1 text-xs"
          data-youtube-paste
        />
        <Button size="sm" variant="secondary" type="submit" disabled={busy || !paste.trim()}>
          <Link2 /> Save link
        </Button>
      </form>
      {error ? <p className="rounded-md border border-red-400/30 bg-red-400/10 p-2 text-xs text-red-200">{error}</p> : null}
    </section>
  );
}
