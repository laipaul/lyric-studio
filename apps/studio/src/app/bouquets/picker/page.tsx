import { connection } from "next/server";
import { Suspense } from "react";

import { PickerPreview } from "@/components/bouquet-card-preview";

// A weekly collection in the website's real flowers picker (?week=<Monday>).
export default function Picker({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  return (
    <Suspense fallback={<div className="text-muted-foreground p-8 text-sm">Loading…</div>}>
      <Inner searchParams={searchParams} />
    </Suspense>
  );
}

async function Inner({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  await connection();
  const { week } = await searchParams;
  return <PickerPreview week={week ?? ""} />;
}
