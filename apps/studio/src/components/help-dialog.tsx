"use client";

import { CircleHelp } from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FeatureIcon } from "@/lib/feature-icons";
import { MENU } from "@/lib/menu";

const STAGES: [string, string][] = [
  ["1 Song", "Assets, Lyrics Sync, Song Details."],
  ["2 Clips", "Creation, where you make your clips. A new song opens here."],
  ["3 Edit", "Storyboard, Shape, Make, Compare looks."],
  ["4 Review", "Watch your videos, keep the good ones, and get them ready to post."],
  ["5 Publish", "The song's page on the website."],
];

// Help, at the bottom of the menu: where everything is (before 31 Dec 2026 evening: a card on the Songs page).
export function HelpDialog({ className, label }: { className: string; label: string }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" title="Help" data-help className={className}>
          <CircleHelp className="size-4 shrink-0" />
          <span className={label}>Help</span>
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl" data-help-dialog>
        <DialogHeader>
          <DialogTitle className="text-2xl">Where everything is</DialogTitle>
          <DialogDescription className="text-muted-foreground text-sm">The menu on the left is the same on every screen. The stages of a song open in any order.</DialogDescription>
        </DialogHeader>
        {MENU.map((g) => (
          <section key={g.href} className="flex flex-col gap-1.5 border-t pt-3 text-sm">
            <h3 className="flex items-center gap-2 font-medium">
              <FeatureIcon feature={g.feature} /> {g.label}
            </h3>
            <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[8rem_1fr]">
              {(g.screens.length ? g.screens.map((s) => [s.label, s.about]) : STAGES).map(([name, about]) => (
                <div key={name} className="contents">
                  <dt>{name}</dt>
                  <dd className="text-muted-foreground">{about}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </DialogContent>
    </Dialog>
  );
}
