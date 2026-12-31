import { existsSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { MENU, menuPlace } from "../../../apps/studio/src/lib/menu";

const APP = path.resolve(__dirname, "../../../apps/studio/src/app");

describe("the top menu", () => {
  it("every item and screen leads to a real page", () => {
    for (const { href } of MENU.flatMap((g) => [g, ...g.screens])) expect(existsSync(path.join(APP, href, "page.tsx")), href).toBe(true);
  });
  it("every screen that was in the old menu is still reached", () => {
    expect(MENU.flatMap((g) => [g.href, ...g.screens.map((s) => s.href)])).toEqual(
      expect.arrayContaining(["/", "/themes", "/film-looks", "/collections", "/characters", "/bouquets", "/stories", "/releases", "/playlists", "/pinned"]),
    );
  });
  it("knows where a page belongs", () => {
    const at = (p: string) => [menuPlace(p).group?.label ?? null, menuPlace(p).screen?.label ?? null];
    expect(at("/")).toEqual(["Songs", null]);
    expect(at("/songs/abc")).toEqual(["Songs", null]);
    expect(at("/film-kit")).toEqual(["Film kit", null]);
    expect(at("/characters/amelie")).toEqual(["Film kit", "Characters"]);
    expect(at("/releases")).toEqual(["Website", "Compilations"]);
    expect(at("/suno")).toEqual([null, null]);
  });
});
