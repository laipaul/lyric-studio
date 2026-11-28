import { describe, expect, it } from "vitest";
import { parseDecimal } from "../../../apps/studio/src/lib/number";

describe("parseDecimal", () => {
  it("accepts a dot or a comma as the decimal mark", () => {
    expect(parseDecimal("13.8")).toBe(13.8);
    expect(parseDecimal("13,8")).toBe(13.8);
    expect(parseDecimal(" 10 ")).toBe(10);
    expect(parseDecimal(",5")).toBe(0.5);
    expect(parseDecimal("7,")).toBe(7);
    expect(parseDecimal("-1,5")).toBe(-1.5);
  });
  it("returns null for empty text and garbage", () => {
    for (const t of ["", "  ", "abc", "1,2,3", "1.2.3", "1,2.3", "1e5", "10 s", ",", "."]) expect(parseDecimal(t)).toBeNull();
  });
});
