import { ReleasesList } from "@/components/releases-view";

// Playlists (19 Dec 2026): Paul's Spotify playlists by theme or moment, the Compilations engine with kind "playlist".
export default function PlaylistsPage() {
  return <ReleasesList kind="playlist" />;
}
