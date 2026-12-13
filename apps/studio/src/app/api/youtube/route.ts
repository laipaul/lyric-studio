// YouTube connection status (youtube-channel.ts): is the Google OAuth client saved, is the channel connected.
import { resolveWorkspaceDir } from "@lyric/db";
import { connection } from "next/server";

import { youtubeStatus } from "@lyric/video/youtube-channel";

export async function GET() {
  await connection();
  return Response.json(youtubeStatus(resolveWorkspaceDir()));
}
