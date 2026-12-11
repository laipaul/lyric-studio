import { connection } from "next/server";
import { Suspense } from "react";

import { BouquetPage } from "@/components/bouquets-view";

// One bouquet card: its words, the pack (wrapped, half-open, open, close-up, held by the bride), versions and lock.
export default function Bouquet({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<div className="text-muted-foreground p-8 text-sm">Loading…</div>}>
      <Card params={params} />
    </Suspense>
  );
}

async function Card({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug } = await params;
  return <BouquetPage slug={slug} />;
}
