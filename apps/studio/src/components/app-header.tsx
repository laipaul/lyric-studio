"use client";

import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { TasksMenu } from "@/components/tasks-menu";
import { UpdateButton } from "@/components/update-button";
import { FeatureIcon } from "@/lib/feature-icons";
import { MENU, menuPlace } from "@/lib/menu";
import { cn } from "@/lib/utils";

// Suno adviser and Sound Check moved to Production Studio (22 Dec 2026, Paul: "move Suno adviser, Sound Check to
// Production Studio"; they work there since 22 Dec). The menu now opens Production Studio itself. Their old pages
// (/suno, /soundcheck) stay in the app, out of the menu, until asking Gemini or Jen, a new measurement run and the
// Spotify import are confirmed there; Song Details keeps its Suno prompt.
const PRODUCTION_STUDIO_URL = "http://localhost:8130"; // Production Studio's own dashboard (D:\\LifeLyrics\\ProductionStudio)

const ITEM = "flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors";
const ON = "bg-accent text-accent-foreground";
const OFF = "text-muted-foreground hover:text-foreground";

// The header: the app's name and icon, the menu (lib/menu.ts), and the Tasks menu (live progress of the runs). Inside
// Film kit and Website a second row keeps their screens one click apart.
export function AppHeader() {
  const { group, screen } = menuPlace(usePathname());

  return (
    <>
      <header className="flex h-14 shrink-0 items-center gap-6 border-b px-4">
        <Link href="/" className="flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- made from the brand logo */}
          <img src="/icons/favicon-32.png" alt="" className="size-6" />
          <span className="font-display text-brand text-sm tracking-[0.18em] uppercase">Lyric Studio</span>
        </Link>
        <nav aria-label="Menu" className="flex gap-1">
          {MENU.map((item) => (
            <Link key={item.href} href={item.href} data-menu={item.label} aria-current={group === item ? "page" : undefined} className={cn(ITEM, group === item ? ON : OFF)}>
              <FeatureIcon feature={item.feature} className="size-3.5" />
              {item.label}
            </Link>
          ))}
          <a href={PRODUCTION_STUDIO_URL} target="_blank" rel="noreferrer" className={cn(ITEM, OFF)} data-production-studio>
            <FeatureIcon feature="soundCheck" className="size-3.5" />
            Production Studio
            <ExternalLink className="size-3" />
          </a>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <UpdateButton />
          <TasksMenu />
        </div>
      </header>
      {group?.screens.length ? (
        <nav aria-label={group.label} data-submenu={group.label} className="bg-card/40 flex h-10 shrink-0 items-center gap-1 overflow-x-auto border-b px-4">
          {group.screens.map((s) => (
            <Link key={s.href} href={s.href} aria-current={screen === s ? "page" : undefined} className={cn(ITEM, "py-1", screen === s ? ON : OFF)}>
              <FeatureIcon feature={s.feature} className="size-3.5" />
              {s.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </>
  );
}
