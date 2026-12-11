import { connection } from "next/server";
import { Suspense } from "react";

import { CardPreview } from "@/components/bouquet-card-preview";

// "Preview on card": the website's real love card with this bouquet (a version, or a picture to compare), on a phone
// and on a desktop, A and B side by side.
export default function BouquetCard({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<div className="text-muted-foreground p-8 text-sm">Loading…</div>}>
      <Inner params={params} />
    </Suspense>
  );
}

async function Inner({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug } = await params;
  return <CardPreview slug={slug} />;
}
