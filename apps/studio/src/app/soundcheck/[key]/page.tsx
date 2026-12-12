import { connection } from "next/server";
import { Suspense } from "react";

import { SoundCheckSongView } from "@/components/soundcheck-view";

// One song in Sound Check: what was measured, what was heard, what Jen thinks, the history and the audience.
export default function SoundCheckSongPage({ params }: { params: Promise<{ key: string }> }) {
  return (
    <Suspense fallback={<div className="text-muted-foreground p-8 text-sm">Loading…</div>}>
      <Song params={params} />
    </Suspense>
  );
}

async function Song({ params }: { params: Promise<{ key: string }> }) {
  await connection();
  const { key } = await params;
  return <SoundCheckSongView songKey={key} />;
}
