import { connection } from "next/server";
import { Suspense } from "react";

import { ReleaseDetail } from "@/components/releases-view";

// One playlist: its songs in order, the Spotify playlist link, its moment, Send to website.
export default function PlaylistPage({
  params,
}: {
  params: Promise<{ name: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="text-muted-foreground p-8 text-sm">Loading…</div>
      }
    >
      <Playlist params={params} />
    </Suspense>
  );
}

async function Playlist({ params }: { params: Promise<{ name: string }> }) {
  await connection();
  const { name } = await params;
  return <ReleaseDetail name={decodeURIComponent(name)} kind="playlist" />;
}
