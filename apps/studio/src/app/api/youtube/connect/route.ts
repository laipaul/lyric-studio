// "Connect YouTube": sends the browser to Google's consent page; Google sends it back to /api/youtube/callback.
// Desktop OAuth clients accept any http://localhost (or 127.0.0.1) port, so the studio's own address is used.
import { resolveWorkspaceDir } from "@lyric/db";

import { connectUrl } from "@lyric/video/youtube-channel";

import { page } from "@/lib/youtube-page";

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  try {
    return Response.redirect(connectUrl(resolveWorkspaceDir(), `${origin}/api/youtube/callback`), 302);
  } catch (error) {
    return new Response(page("YouTube is not set up yet", (error as Error).message), { status: 400, headers: { "Content-Type": "text/html; charset=utf-8" } });
  }
}

