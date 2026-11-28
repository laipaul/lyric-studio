// A number typed by the user: accepts a comma as the decimal mark as well as a dot ("13,8" = 13.8; Windows with a
// comma locale). Returns null for empty text or anything that is not one plain number ("1,2,3", "abc", "1e5").
export function parseDecimal(text: string): number | null {
  const t = text.trim();
  if (!/^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/.test(t)) return null;
  const n = Number(t.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}
