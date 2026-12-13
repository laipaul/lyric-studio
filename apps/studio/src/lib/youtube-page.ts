// A small plain page for the YouTube sign-in steps (opened in its own tab, outside the app's layout).
export function page(title: string, text: string): string {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  return `<!doctype html><meta charset="utf-8"><title>${esc(title)}</title><body style="background:#111;color:#eee;font:15px system-ui;padding:48px;max-width:640px;margin:auto"><h1 style="font-size:20px">${esc(title)}</h1><p>${esc(text)}</p><p style="color:#999">You can close this tab and go back to Lyric Studio.</p></body>`;
}
