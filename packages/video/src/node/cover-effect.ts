// The moving cover's effect (16 Dec 2026, Paul: "you still give the different choices per song because each song might
// need different effects"). Chosen in Publish (under the moving-cover preview) and in the EP checklist, saved here
// only: the song's in its .studio\website.json, the EP's in workspace\stories\eps\<EP>.json. Publish sends it as
// layers.effect (the song's own layers in its page, an EP's in content/releases/<EP>.json); nothing goes live before.
import type { Workspace } from "@lyric/db";
import { isCoverEffect, type CoverEffect } from "../website";
import { readEp, writeEp } from "./stories";
import { readWebsiteFile, writeWebsiteFile } from "./website";

export type EffectTarget = { id: string } | { ep: string };

export function chosenCoverEffect(ws: Workspace, t: EffectTarget): CoverEffect | undefined {
  const v = "id" in t ? readWebsiteFile(ws, t.id).coverEffect : t.ep.trim() ? readEp(ws, t.ep.trim()).coverEffect : undefined;
  return isCoverEffect(v) ? v : undefined;
}

export function setCoverEffect(ws: Workspace, t: EffectTarget, effect: unknown): CoverEffect {
  if (!isCoverEffect(effect)) throw new Error("Unknown effect: choose Rise over, See-through, Title in front or Sky title.");
  if ("id" in t) writeWebsiteFile(ws, t.id, { coverEffect: effect });
  else if (t.ep.trim()) writeEp(ws, t.ep.trim(), { coverEffect: effect });
  else throw new Error("No EP given.");
  return effect;
}

// What Publish puts in a page's or release's layers: the effect chosen here, when it has layers and the effect differs
// from what the file says. null: nothing to change.
export function withEffect<T extends object>(json: T, effect: CoverEffect | undefined): T | null {
  const layers = (json as { layers?: unknown }).layers;
  const L = layers && typeof layers === "object" ? (layers as Record<string, unknown>) : null;
  if (!effect || !L || !L.back || !L.front || L.effect === effect) return null;
  return { ...json, layers: { ...L, effect } };
}
