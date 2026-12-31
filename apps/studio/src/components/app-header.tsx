"use client";

import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { HelpDialog } from "@/components/help-dialog";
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

const ITEM = "flex shrink-0 items-center gap-3 rounded-lg border px-3 py-2 text-sm transition-colors";
const ON = "border-brand/30 bg-accent text-accent-foreground";
const OFF = "text-muted-foreground hover:text-foreground hover:bg-accent/50 border-transparent";

// The menu on the left (31 Dec 2026, Jen's design, chosen by Paul; before: a row at the top): lib/menu.ts, Production
// Studio, and Help at the bottom. The screens of Film kit and Website open under them. Inside a song, and in a narrow
// window, only the icons show (names as tooltips), so the clips and the timeline keep their room.
export function AppSidebar() {
  const pathname = usePathname();
  const { group, screen } = menuPlace(pathname);
  const compact = pathname.startsWith("/songs/");
  const label = compact ? "sr-only" : "sr-only lg:not-sr-only";
  const item = cn(ITEM, compact ? "justify-center px-0" : "justify-center px-0 lg:justify-start lg:px-3");

  return (
    <aside data-sidebar={compact ? "icons" : "full"} className={cn("bg-sidebar flex shrink-0 flex-col gap-6 overflow-y-auto border-r px-2 py-4", compact ? "w-14" : "w-14 lg:w-56 lg:px-3")}>
      <Link href="/" title="Lyric Studio" className={cn("flex items-center gap-3", compact ? "justify-center" : "justify-center lg:justify-start lg:px-2")}>
        {/* eslint-disable-next-line @next/next/no-img-element -- made from the brand logo */}
        <img src="/icons/icon-192.png" alt="" className="size-8 shrink-0 rounded-full" />
        <span className={label}>
          <span className="font-display text-brand block text-base leading-tight tracking-[0.1em] uppercase">Lyric Studio</span>
          <span className="text-muted-foreground block text-[10px] tracking-[0.14em] uppercase">Life Lyrics</span>
        </span>
      </Link>
      <nav aria-label="Menu" className="flex flex-col gap-1">
        {MENU.map((m) => (
          <div key={m.href} className="flex flex-col gap-1">
            <Link href={m.href} title={m.label} data-menu={m.label} aria-current={group === m ? "page" : undefined} className={cn(item, group === m ? ON : OFF)}>
              <FeatureIcon feature={m.feature} />
              <span className={label}>{m.label}</span>
            </Link>
            {group === m && m.screens.length ? (
              <div data-submenu={m.label} className={cn("flex flex-col gap-0.5", !compact && "lg:ml-5 lg:border-l lg:pl-2")}>
                {m.screens.map((s) => (
                  <Link key={s.href} href={s.href} title={s.label} aria-current={screen === s ? "page" : undefined} className={cn(item, "border-transparent py-1.5", screen === s ? "bg-accent text-accent-foreground" : OFF)}>
                    <FeatureIcon feature={s.feature} className="size-3.5" />
                    <span className={label}>{s.label}</span>
                  </Link>
                ))}
              </div>
            ) : null}
          </div>
        ))}
        <a href={PRODUCTION_STUDIO_URL} target="_blank" rel="noreferrer" title="Production Studio" className={cn(item, OFF)} data-production-studio>
          <FeatureIcon feature="soundCheck" />
          <span className={label}>Production Studio</span>
          <ExternalLink className={cn("ml-auto size-3", compact ? "hidden" : "hidden lg:block")} />
        </a>
      </nav>
      <div className="mt-auto">
        <HelpDialog className={cn(item, OFF, "w-full")} label={label} />
      </div>
    </aside>
  );
}

// The bar above every screen: where you are, a new version when there is one, and Tasks (live progress of the runs).
export function AppTopBar() {
  const pathname = usePathname();
  const { group, screen } = menuPlace(pathname);
  if (pathname.startsWith("/songs/")) return null; // a song's own header is its top bar (title, Tasks): the work gets the room
  return (
    <header className="flex h-14 shrink-0 items-center gap-4 border-b px-4 lg:px-6">
      <p className="text-muted-foreground flex min-w-0 items-center gap-2 truncate text-sm" data-where>
        {group ? (
          <>
            <span className={screen ? "" : "text-foreground font-medium"}>{screen ? <Link href={group.href} className="hover:text-foreground">{group.label}</Link> : group.label}</span>
            {screen ? (
              <>
                <span aria-hidden>/</span> <span className="text-foreground font-medium">{screen.label}</span>
              </>
            ) : null}
          </>
        ) : null}
      </p>
      <BarTools />
    </header>
  );
}

// Update (when there is a new version) and Tasks, at the end of the top bar or of a song's header.
export function BarTools() {
  return (
    <div className="ml-auto flex items-center gap-2">
      <UpdateButton />
      <TasksMenu />
    </div>
  );
}
