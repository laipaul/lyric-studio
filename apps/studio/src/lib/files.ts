// Which workspace files the studio may serve: a song's cover, its own clips and what "pnpm make"
// wrote into its export folders (song folders songs/<artist>/<title>/, and songs not migrated yet in
// projects/<id>/), plus clip thumbnails and the song itself (audio preview). Never the database, .studio\ or anything else.
const UUID = "[0-9a-f-]{36}";
const RUN = "\\d{4}-\\d{2}-\\d{2}_\\d{4}(?:-\\d+)?";
const SONG = `(?:projects/${UUID}|songs/[^/]+/[^/]+)`;
export const COVER_FILE = new RegExp(`^(?:projects/${UUID}/audio|songs/[^/]+/[^/]+)/cover\\.(jpg|jpeg|png|webp)$`, "i");
export const EXPORT_FILE = new RegExp(`^${SONG}/exports/${RUN}/(?:[a-z0-9-]+/)?(v\\d+\\.(mp4|srt|qa\\.txt|manifest\\.json)|thumbnail\\.jpg|publish\\.txt|[^/]+\\.lrc)$`, "i");
export const VIDEO_FILE = new RegExp(`^${SONG}/exports/${RUN}/(?:[a-z0-9-]+/)?v\\d+\\.mp4$`, "i");
export const SONG_CLIP_FILE = /^songs\/[^/]+\/[^/]+\/clips\/[^/]+\.(mp4|m4v|mov|webm|jpe?g|png|webp)$/i;
// Paul's own Spotify Canvas and his Instagram Reels (Prepare → Assets, 14 Dec 2026).
export const SONG_CANVAS_FILE = /^songs\/[^/]+\/[^/]+\/(?:canvas\.mp4|single-cover\.(?:jpe?g|png|webp)|reels\/[^/]+\.(mp4|mov|m4v))$/i;
// A song's Creation space (Prepare → Creation): pictures and videos from anywhere, and the takes animated here.
export const SONG_PICTURE_FILE = /^songs\/[^/]+\/[^/]+\/pictures\/(?:[^/]+\.(jpe?g|png|webp|mp4|m4v|mov|webm)|takes\/[^/]+\.mp4)$/i;
// A shared collection's clips (the Collections page plays them on hover).
export const COLLECTION_CLIP_FILE = /^(?:collections|clips)\/[^/]+\/[^/]+\.(mp4|m4v|mov|webm|jpe?g|png|webp)$/i;
// A theme's own picture (Themes page → Theme cover).
export const THEME_COVER_FILE = /^themes\/[^/]+\/(?:cover\.(jpg|png|webp)|cover-video\.(mp4|mov|m4v|webm))$/i;
// A Film look's reference still (Film looks page).
export const FILM_LOOK_STILL_FILE = /^film-looks\/[^/_][^/]*\/still\.(jpg|png|webp)$/i;
// A compilation's own cover (Compilations page, 15 Dec 2026): workspace\releases\<name>.cover.jpg.
export const RELEASE_COVER_FILE = /^releases\/[^/_][^/]*\.cover\.(jpg|png|webp)$/i;
// "Pick a frame from a video": the frames pulled out for picking (workspace\frames\<session>\, kept a day).
export const FRAME_FILE = /^frames\/[0-9a-f-]{36}\/frame_\d+\.jpg$/i;
// thumbs/first/: a singer card's first frame on the Storyboard (1l, 28 Nov 2026).
export const THUMB_FILE = new RegExp(`^thumbs/(?:${UUID}|first/[0-9a-f]{40})\\.jpg$`, "i");
// The song itself (the Lyrics tab's audio preview). Songs keep their own file names: any WAV/MP3 at the top
// of a song folder may be the song, so those are served only when the database names them as a song
// (isSongAudio); song.wav|mp3 and the old projects\<id>\audio\ files as before.
export const SONG_AUDIO_FILE = new RegExp(`^(?:projects/${UUID}/audio/[^/]+|songs/[^/]+/[^/]+/song)\\.(wav|mp3)$`, "i");
export const SONG_FOLDER_AUDIO = /^songs\/[^/]+\/[^/]+\/[^/]+\.(wav|mp3)$/i;

// Caption / publish templates in the brand folders (for "open folder").
export const TEMPLATE_FILE = /^brand\/(?:[^/]+\/)?publish-[a-z-]+\.txt$/;

export function allowedFile(relative: string, isSongAudio?: (relative: string) => boolean): boolean {
  if (relative.split("/").some((part) => part === ".." || part === "." || part.startsWith(".studio"))) return false;
  return COVER_FILE.test(relative) || EXPORT_FILE.test(relative) || SONG_CLIP_FILE.test(relative) || SONG_CANVAS_FILE.test(relative) || SONG_PICTURE_FILE.test(relative) || COLLECTION_CLIP_FILE.test(relative) || THEME_COVER_FILE.test(relative) || FILM_LOOK_STILL_FILE.test(relative) || RELEASE_COVER_FILE.test(relative) || THUMB_FILE.test(relative) || FRAME_FILE.test(relative) || SONG_AUDIO_FILE.test(relative) || (!!isSongAudio && SONG_FOLDER_AUDIO.test(relative) && isSongAudio(relative));
}
