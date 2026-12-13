// Google's answer to "Connect YouTube" (?code&state, or ?error): saves the sign-in in WORKSPACE_DIR\youtube\token.json.
import { resolveWorkspaceDir } from "@lyric/db";

import { finishConnect } from "@lyric/video/youtube-channel";

import { page } from "@/lib/youtube-page";

const html = (title: string, text: string, status = 200) => new Response(page(title, text), { status, headers: { "Content-Type": "text/html; charset=utf-8" } });

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  if (q.get("error")) return html("YouTube not connected", q.get("error") === "access_denied" ? "Access was not allowed on Google's page." : `Google said: ${q.get("error")}`, 400);
  try {
    const channel = await finishConnect(resolveWorkspaceDir(), q.get("code") ?? "", q.get("state") ?? "");
    return html("YouTube connected", `Lyric Studio can now see the videos of "${channel.title}" and put their links on your songs. It cannot change or upload anything.`);
  } catch (error) {
    return html("YouTube not connected", (error as Error).message, 400);
  }
}
