import Link from "next/link";

import { FeatureIcon } from "@/lib/feature-icons";
import { MENU } from "@/lib/menu";

// A menu group's own page (Film kit, Website): one tile per screen, with what it is for in one line.
export function MenuTiles({ href }: { href: string }) {
  const group = MENU.find((g) => g.href === href)!;
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-8" data-menu-page={group.label}>
      <div className="flex flex-col gap-1">
        <h1 className="flex items-center gap-2 text-3xl">
          <FeatureIcon feature={group.feature} className="size-6" /> {group.label}
        </h1>
        <p className="text-muted-foreground text-sm">{group.about}</p>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {group.screens.map((s) => (
          <li key={s.href}>
            <Link href={s.href} data-menu-tile={s.label} className="bg-card hover:border-brand/60 flex h-full flex-col gap-2 rounded-xl border p-5 transition-colors">
              <span className="flex items-center gap-2 font-medium">
                <FeatureIcon feature={s.feature} className="size-5" />
                {s.label}
              </span>
              <span className="text-muted-foreground text-sm">{s.about}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
