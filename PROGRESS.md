# Progress

## Latest steps

_The most recent steps (keep about 5). Everything earlier, in full: docs/history.md._

### Jen's design, second part: the song page (branch jen-song-page, to be seen by Paul)
- The five stages in a row under the title (before: a rail on the left); the song's header is the page's top bar. Same
  stages, tabs and links; every stage gets 76 px more width. Details: docs/screens.md.
- Jen's Clips screen (moments, Feeling / World / Shots / Make / Watch) is not a new look but new work: the agreed next steps.

### Jen's design, first part: the menu on the left and the Songs page ✅ (to verify on the PC)
- Paul, 31 Dec 2026, chose the design made with ChatGPT ("Jen", Lyric_Studio_Redesign.html).
- Menu on the left (icons only inside a song), Help and Tasks once each; Songs page with counters, a list and a Selected
  song panel that closes; the big cards one click away. Same screens and addresses. Details: docs/screens.md.
- Tests: opening-tab.test.ts (stage, view), library-status.test.ts (songStatus), e2e/library.e2e.ts.
- Paul saw the pictures and said "ok go". Next: the song page, then Film kit and Website in the same layout.

### Lyric Studio around the clips, step 1: the menu and the stages ✅ (to verify on the PC)
- Paul, 31 Dec 2026: "reorganize lyrics studio to fit that goal of creating the best video clips for my songs", then "ok go".
- Header: Songs · Film kit · Website · Production Studio (was ten items). Song page: Song · Clips · Edit · Review · Publish
  (was Prepare · Shape · Make · Review · Publish). Same screens, same addresses, old links work. Details: docs/screens.md.
- A song opens where it was left; a first visit opens Clips. A help card on the Songs page says where everything went.
- Tests: menu.test.ts, opening-tab.test.ts; the browser tests follow the new places.
- Next (agreed order, one at a time): prompts kept with each clip; the parts of a clip (Muse with several shots first);
  checks before paying and after watching; dances saved on their own.

### One desktop icon for Lyric Studio ✅
- Paul, 31 Dec 2026: he expected a restart to bring the new version, then "too many options need tidying up".
- The desktop **Lyric Studio** icon (open.pyw) opens the app, gets the newest version first when there is one, and restarts it when stuck; never during work. "Restart Lyric Studio" and "update Videomaker" moved to D:\videomaker\Spare icons. Details: docs/launcher.md. Test: services/audio/tests/test_open.py.

### Library: a new song without a release date shows first ✅ (to verify on the PC)
- Paul, 25 Dec 2026: his new song "Letter To Myself" seemed missing; with no release date it was card 161 of 162.
- Sort "Release date" now puts songs without a date first, most recently added first (not released yet = being worked
  on). An EP with a dated song stays at its date; dated songs and the other sorts are unchanged.

### Restart Lyric Studio: a desktop icon ✅
- Paul, 24 Dec 2026: "make me a new restart button for Lyric Studio in similar pattern as the others", then "remake a clearer icon to distinguish between the 3".
- Desktop icon **Restart Lyric Studio** (now open.pyw --restart): stops and starts only Lyric Studio, never while it makes or sends something. The three restart icons now show their studio's own emblem with a round arrow in the corner. Details: docs/launcher.md. Test: services/audio/tests/test_open.py.

### Muse Video 2 as an Animate model ✅ (to verify on the PC)
- Paul, 23 Dec 2026: one picture (BridetestUpscale, Something About You And Me) was made with Muse Video 2 and with
  Seedance draft + Make final, same prompt, side by side (about $1.14). Paul chose "Muse".
- WaveSpeed's **Muse Video 2 720p** (meta/muse-video-2/image-to-video) is a new WaveSpeed choice in Creation → Model
  (your defaults and each picture's own Model). 4–30 s, $0.08/s ($0.40 for 5 s, WaveSpeed's docs). Its request is only
  image, prompt and duration; the picture's shape picks the aspect ratio. It always makes sound, which is removed on
  arrival like every take, so the video's audio stays the song. Takes show "Muse Video 2 720p". Story shots only (no
  lip-sync). Seedance stays the default until Paul says otherwise.

### Sync Reels: the website shows only the Reels Lyric Studio has ✅ (to verify on the PC)
- Paul, 22 Dec 2026: "There are many songs without any reels but they still appear on my website as reels. Advise a cleanup and sync", then "go".
- Library → **Sync Reels**: shows what would change, then one commit. Each page keeps only the Reels whose Instagram link the song has (Song Details → Links); a Reel with the song's cover as picture gets a frame of its Reel video (song folder reels\ or Master). Publish follows the same rule.
- Tests: packages/video/test/reel-sync.test.ts (+ website.test.ts).

### Stories & reflections: the website's Stories page, managed here ✅ (to verify on the PC)
- Paul, 21 Dec 2026: "put them under Stories", "sort them by latest one first", "i will load the cover in lyric studio where missing".
- Stories page gains **Stories & reflections** on top: shelves Love stories (series in episodes), Reflections, Letters, Short stories, newest first. Each piece: cover (Load the cover), title, Japanese title, kind, family, date, Instagram Reel link, caption EN/JA/ID, words EN/JA (kept exactly as written), feeling, song + status, "On the website".
- Saved in workspace\stories\pieces\<slug>.json (cover in pieces\<slug>\cover.*); Import from website and **Send to website** (one commit: content/stories/<slug>.json + the cover as public/media/stories/reflections/<slug>-<hash>.<ext>, a new name each time). Send is blocked while a piece has a problem (e.g. "Cover missing" on a piece that is on the website).
- Tests: packages/video/test/story-pieces.test.ts, story-pieces-node.test.ts.

### Suno prompt adviser: prompt library, builder and advice from Suno's help center ✅ (to verify on the PC)
- Paul, 20 Dec 2026: "integrate into Lyric Studio all the prompts I need", then "make it part of the Suno prompt adviser I need"; the whole help.suno.com read (models, sliders, Exclude, Covers, Add Vocals, Voices, Personas, Extend, Replace Section, Remaster, MIDI, glossary).
- New top menu page **Suno adviser** (/suno) and **Song Details → Suno prompt** (song.json "suno"); library in workspace\suno-prompts.json (seeded, removed entries restorable). Details: docs/screens.md "Suno prompt adviser".
- Paul's production principle (20 Dec 2026): no synth pads (they mask the voice): excluded by default, a warning when Styles asks for pads.
- Test: packages/video/test/suno-prompts.test.ts. To check on the PC: Suno adviser in the top menu; click Soulful female vocal + Concert grand piano, paste lyrics, Tag the sections, Copy each box into Suno.
- Next (not built): Sound Check's "Style prompt" reading the song's Suno prompt (Sound Check is keyed by master folder, not by song).

### Playlists: Spotify playlists by theme or moment, sent to the website ✅ (to verify on the PC)
- 19 Dec 2026, Paul: "make playlists by theme or moments so visitors on my website can click save". New header item **Playlists**: works like Compilations (pick the songs, put them in order, cover), plus the playlist's Spotify link, a theme or moment and a few words; **Send to website** makes its page (content/collections/<slug>.json, kind "playlist").
- Check on the PC: click Update; Playlists → New playlist → tick songs → paste the Spotify link (Share → Copy link to playlist) → pick a moment → Send to website shows what would be sent.
- The website's playlist page (Save on Spotify) is a separate preview on the website's branch until Paul approves it.
- Same evening: several moments per playlist, For someone / For myself, a personal introduction, Draft / On the website on each tile, and **Add 10 suggested drafts** (I Love You, Our Wedding Day, Still Choosing You, I'm Here For You, In Loving Memory to launch first; Will You Marry Me, Missing You, Words I Never Said, Healing A Broken Heart, Lonely Nights). Tests: releases.test.ts.

### Pinned: EPs and songs the website puts first, by season ✅ (to verify on the PC)
17 Dec 2026, Paul: "put forward certain EPs or songs like Instagram reel pin to profile", then "like the seasonal calendar which EP or songs fit the mood".
- New header page **Pinned** (/pinned): **All year** pins and **seasons** (name, from day, to day), up to 3 EPs or songs each, with ←/→ order and × to unpin. "Today" says what the site shows now.
- Starts from a calendar suggested by mood (Christmas, New Year, Valentine's Day, Wedding season); nothing goes live before **Send to website** (one commit of content/pins.json).
- Website: the home page and Releases show the pins first with a pin mark; a season's pins come first while it is on (visitor's own date, ?today=02-10 to test), then the All year ones, at most 3; a pinned EP leaves its usual place.
- Tests: packages/video/test/site-pins.test.ts.

### Moving cover: an Effect per song and per EP ✅ (to verify on the PC)
16 Dec 2026, Paul: "you still give the different choices per song because each song might need different effects".
- Publish → under the moving-cover preview: **Effect** = Rise over / See-through / Title in front / Sky title; the preview plays it (Rise over: the title holds still and the person rises in front of it).
- The song's own cover, or its EP's (shared by the EP's songs; also in the Library's EP checklist).
- Saved here only; Publish sends it as layers.effect (the page, or the EP's release file, one commit). Nothing goes live before.
- The website side (placement and depths per effect) is built separately on the site's title-rules branch.
- Tests: packages/video/test/website.test.ts ("the moving cover's effect").

### Instagram Reel links per song, sent to the website ✅ (to verify on the PC)
Paul, 16 Dec 2026: "can u link all my Instagram reels to lyrics studio per song ?"
- New link type **Instagram Reel** (song-links.ts `instagramReel`): a pasted instagram.com/reel/… or /p/… link is
  recognised as one (the profile link stays "Instagram"); a song can have several.
- **Publish** sends them to the page's Reels (src/website.ts reelLinks, planSiteSong): a Reel the page lacks fills
  the first Reel with no link (the app's Reel cover keeps its place), else is added with the song's cover. The site's
  Reels, covers and captions are never removed or changed. "Ready for the website" now points to Song Details → Links.
- 51 approved links written into the songs' song.json on 16 Dec 2026 (list: project file
  instagram-reels/All Reels to Lyric Studio songs - proposed.csv). Tests: website, song-links.

### Bouquet clips ✅ (to verify on the PC)
Paul, 15 Dec 2026: "i agree go" (the bouquet plan, step 2). For every bouquet line of a website song page, a short MP3
of the song cut on the beat around that line (a 2.5 to 6 s lead-in from a quiet bar or a line start, `at` where the line is sung; end two bars
after the phrase, faded; 30 s at most), so the person receiving the bouquet hears the line sung. Written to the site
in one commit: public/media/clips/<slug>-<sha1 of the lines, 8>.mp3 and lyricOptions[i].clip {src, from, to} (seconds
of the song, the .lrc timebase). `pnpm bouquet-clips [slugs] [--branch b] [--dry]`; Publish runs it for the song in
the background. Lines not found in the timed lyrics are listed, not cut. (packages/video/src/node/bouquet-clips.ts)

### Hide from website / Show on website ✅ (to verify on the PC)
Paul, 15 Dec 2026: "then I need a button on Lyric Studio to do that" (after taking Echoes Of Broken Hearts, 10 Shades Of
Love and their songs off the site). Publish tab: Hide from website / Show on website; the Library's EP checklist: Hide EP
from website / Show EP (the EP's page and all its songs, one commit). Asks first, listing the pages; only "published"
changes, nothing is deleted; "Going live…" afterwards. Hidden songs: grey "Hidden" Website chip, "Hidden from website" in
the checklist. Publish, Stories and Compilations already keep a hidden page hidden (they start from the site's file).
(packages/video/src/node/site-visibility.ts, /api/site-visibility, components/site-visibility.tsx)

### Library: an EP's songs stay together in track order (Release date sort) ✅ (to verify on the PC)
Paul, 15 Dec 2026: "the order of the Almost Memories is wrong". Its singles came out week by week, so sorting each song by its
own date showed the EP backwards (4, 5, 6, 3, 2, 1). Now the songs of one EP stay together in track order, placed by the
EP's newest song; songs without an EP as before (library-status.ts sortSongs).

### "Going live": green only once the website really has it ✅ (to verify on the PC)
Paul, 15 Dec 2026: "well at the moment it says green after seconds" (the Cloudflare builds were failing and nothing went
live). After Publish, Compilations → Send to website and Stories → Send: "Going live…" (amber) until the deployed site
has that commit (the site's /version.json, written by every build, website commit 5808164; a later commit counts, by
GitHub's compare) and the page answers with its title, checked every 15 s; then "Live on the website." (green). Not
live 10 minutes after sending: red "The website didn't update", with a link to the Cloudflare builds. The Library's
Website chip does the same for songs sent in the last half hour (amber "Going live…", red "Website ✗"). node/site-live.ts.

### Library: a Checklist on every song card, and an EP checklist ✅ (to verify on the PC)
Paul, 15 Dec 2026: "by EP or song it'll be good to see what's missing by clicking on a Status or Checklist icon on that
song card". Each card of the website's artist has a Checklist chip after Website: green ✓ when nothing blocks Publish,
amber with a count when something does; a click lists what blocks, then the steps (as in Publish), each with Open. With
an EP chosen in the Library, "EP checklist" lists its songs in track order with what each still needs; a song opens its
own list. One source for all three: node/publish-checks.ts (the Publish tab's own rules), read once when the Library
opens (about 10 to 15 s for every song; the chips show a spinner until then).

### Publish: "Do this next" and a lock until the lyrics are timed ✅ (to verify on the PC)
Paul, 15 Dec 2026: "when I click on Publish, you list the stuff to be done before Publish is allowed". Publish opens with
"Do this next": 1 Vocal stem, 2 Lyrics Sync, 3 Publish, 4 Story, 5 Bouquet lines, 6 YouTube link, the next one highlighted,
each with Open. Publish needs the Lyrics Sync now (it makes the 30-second preview and the lyrics that light up), on top of
cover, lyrics, Spotify link and a video; pressed while something is missing it shows "Before you can publish" with an Open
per item (no publish anyway), also for a page already live. The vocal stem stays recommended: without it the app times
the lyrics on the vocals it separates itself (Demucs), as for the early Riffusion songs. Story, bouquet lines and YouTube
are reminders only. Live songs not timed yet (they publish again once synced): Almost, Angel in the Light, Chasing
Shadows, I love her always, Maybe it was Me, Stay with Me.

### Compilations (was Releases): order, cover, album links, Send to website ✅ (to verify on the PC)
Paul, 15 Dec 2026: "we already have Releases in place, check if that fits and rename as Compilations". Top menu Compilations
(/releases). A compilation (a best-of) lists songs that stay on their own EPs. New: ↑ / ↓ per song (the order), Cover (a
picture beside the file, workspace\releases\<name>.cover.jpg), Spotify and Apple Music album links, Release date, and
Send to website (a preview first, then one commit: content/collections/<slug>.json in the best-love-songs-2026 format,
each song linked to its own page, plus the cover; what the site already has there, intro, moving cover, published,
stays). Best Love Songs 2025 is set up in it (all 15 songs in Spotify's order; the Library's "Without You" is the Remix). Make all asks
which platforms: All platforms (the default) or Only: <one platform> (Paul mostly wants Only: YouTube).
Known: the older test "Make all: only what is missing" already failed before this step.

### YouTube: the thumbnail keeps the logo when the video has none ✅ (to verify on the PC)
Paul, 14 Dec 2026: new emblem set as the channel's YouTube watermark, so his brand.json now has logo.platforms []
(no burned-in logo in new videos, no double logo). The 1280x720 thumbnail keeps the emblem (workspace\brand\logo.png,
the old one kept as logo-previous.png).

### Publish: "saved, waiting for Publish" in Ready for the website ✅ (to verify on the PC)
Paul, 13 Dec 2026 (Love Is A Good Thing: YouTube link saved, still open on the live list): a link, release date or track
number the app has but the live page does not shows "Saved here, not on the website yet: click Publish" (upload icon),
counted apart ("1 saved, waiting for Publish"). The list reads the live page again when the window comes back into
view (at most every 15 s), besides after each Publish. Test: website.test.ts "saved in the app".

### Post: every post's files and text saved in the master song folder ✅ (to verify on the PC)
Paul, 13 Dec 2026: "when i post first save all the required stuff like the mp4, thumbnail onto my D drive lifelyrics
master song folder under Videomaker so that it's easy to find later". Opening a video in Post copies the video,
captions (.srt), thumbnail, cover and a "<song> - <platform> - text.txt" (title, description with chapters and tags,
or caption and hashtags) into D:\LifeLyrics\Master\<song folder>\Videomaker\, with the Post panel's names. The song
folder is found by title like Sound Check (a new one is made when there is none); files already there with the same
size are left alone, a changed one moves to Videomaker\_replaced\ first. "Saved in … (Open)" shows under the panel.
Code: packages/video/src/node/master-copy.ts, api/songs/[id]/master-copy. Tests: packages/video/test/master-copy.test.ts.

### Update button: the update is no longer stopped together with the app ✅ (to verify on the PC)
Paul, 13 Dec 2026: "this button update is very slow". It was not slow: it died. logs\update.log ended at "Stopping
Lyric Studio..." (as on 12 Dec): Stop Lyric Studio killed the update with the app, so the app stayed down until Paul
started it by hand. The button now has Windows start the update (WMI Win32_Process.Create), outside the app's
processes; "cmd /c start" stays as the fallback. A normal update takes about 2-3 minutes, mostly the studio build,
the same as from the command line.

### YouTube: publish a lyric video from the Post tab, chapters, link back to the song ✅ (to verify on the PC)
Paul, 13 Dec 2026: "can we automate the publishing of my YT lyric video?" Route chosen: assisted now, full upload
after Google's audit (API uploads from an unaudited Google project are locked private for good). Post → a YouTube
video → **Publish on YouTube**: 1) Open YouTube upload; 2) copy title, description and tags as before; the
description now carries **chapters** (one per song section at its first sung line, 0:00 first, >= 3 chapters of
>= 10 s, else none; `{{chapters}}` in publish-template.txt places them, otherwise before the hashtag line);
3) **Find it on my channel** (read-only, youtube.readonly) lists the channel's videos with the song's title,
lyric videos first, and **Use this link** saves it as the song's YouTube link (Publish sends it to the website), or
paste the link. One-time setup: Google Cloud project, YouTube Data API v3, OAuth consent screen (External, In
production), "Desktop app" OAuth client JSON saved as WORKSPACE_DIR\youtube\client.json, then Connect YouTube
(token in WORKSPACE_DIR\youtube\token.json). Next: one-click upload (videos.insert, thumbnail, schedule) once the audit
passes. Tests: packages/video/test/youtube-publish.test.ts.

### Sound Check: every master measured, four indicators per song, Gemini listens, Jen advises ✅ (to verify on the PC)
Paul, 12 Dec 2026, with Jen (ChatGPT) and Gemini: "Build Sound Check in Lyric Studio", "Technical audit of 334 masters".
Top menu **Sound Check**: every song folder of D:\LifeLyrics\Master measured (read only, ~10 min for 321 masters:
`pnpm soundcheck`, or Measure new songs): loudness (BS.1770, checked against ffmpeg), true peak, range, tone,
stereo, silence, clipping; BPM and key as estimates; possible AI artefacts with where to listen and the lyric sung
there. Four separate indicators per song (artistic, production, audience, exposure) and Jen's suggested action.
**Ask Gemini to listen** (blind: the WAV only), **Ask Jen** (artistic director, on OPENAI_API_KEY; her notes never
count in the scores), Copy for Jen / Paste Jen's answer, your own score /10, production history (found on disk +
your answers), Spotify for Artists CSV for audience and exposure (Paul's all-time Songs export imported 12 Dec: 164 songs, 156 linked to a master; that export has streams only, so exposure is ranked by streams and Audience response waits for listeners and saves). Tests: packages/video/test/soundcheck.test.ts,
services/audio/tests/test_soundcheck.py.

### Stories: the story behind every song and EP, sent to the website ✅ (to verify on the PC)
Paul, 12 Dec 2026: "the stories ... managed from lyric studio please", "a new section called Stories like Bouquets".
Top menu **Stories**: each EP's story, then its songs, then singles. Open one to write the **Inspiration** (one
sentence), the **story**, and its **status** (Suggestion from Claude = hidden on the website · Draft · Final).
**Import from website** brings the stories already on the site (fills only what is empty here); **Send to website**
sends every changed story in one commit. Publish no longer sends the story (it links to Stories). Under each story:
**Ask Jen** (Suggest a story / Critique this story, from your sentence and the lyrics only; "Use as the story") and the
song's **Sound Check notes**. Jen's closing quote is checked against the lyrics (word for word, a complete thought, not
cut at a dash): a problem shows in amber under her suggestion (12 Dec). The Update banner no longer says "Update
stopped" once the app runs the newest code built after the update began (12 Dec: the update's window was stopped after
"Stopping Lyric Studio...", the desktop shortcut finished it). Tests:
packages/video/test/stories.test.ts, website.test.ts "Stories", apps/studio/e2e/stories.e2e.ts.

### Update button in the app (no more .cmd files) ✅ (to verify on the PC)
Paul, 11 Dec 2026: "how would i remember all these cmds". The header shows **Update (N new)** when a newer Lyric Studio
is on GitHub, with what is new; **Update now** does what Get Latest did (your changes kept, keys rescued, install,
rebuild, restart) in its own window, and the page reloads by itself on the new version. Day to day: the desktop
"Lyric Studio" shortcut to start it, and this button. Details: docs/launcher.md.

### Bouquets: "Don't use this video"; Animate all switched off ✅ (to verify on the PC)
Paul, 11 Dec 2026: "how do i unselect the video of one of the bouquet". Under a video in use: "Don't use this
video" (the card and Preview on card go back to the pictures' cross-fade; every take is kept, "use the newest again"
brings it back). **Remove videos** (with a confirm) takes every take of that kind off the bouquet: the files move to v<n>\_removed\<time>\ (never deleted), and "Restore N removed videos" brings them back. The list's badges and "With videos" count only videos in use. Animate all is off (Paul stopped
the AI videos); Send to website never sends videos.

### Bouquets: Send to website includes the sharp copies ✅ (to verify on the PC)
Paul, 11 Dec 2026: "Stop the AI videos, we keep the original crossfade, just sharpen the bouquet picture". Send to
website now also sends each sharp copy next to its picture as "<name>@2x.webp" (public/media/card); the website uses
it as the 2x source on high-resolution screens (site change ready, live after Paul's OK). The video tools stay in
Lyric Studio but nothing sends videos to the site.

### Bouquets: a natural Opening (the paper falls away, no shrinking) ✅ (to verify on the PC)
Paul, 11 Dec 2026: "the paper disappears like shrinking, so unnatural"; "the opening is fine with little animation,
just to see the flowers move a little, just to feel real". The Opening video now:
- **How the paper leaves** (data-opening-style): "Paper falls away (Paul's prompt)" (default: locked camera, only
  the outer paper moves, opens to the sides along its creases, peels forward and falls out of the bottom of the
  frame at full size, then a hold on the open bouquet) or "Paper folds down into the collar". Both say the paper never
  shrinks, fades or vanishes and the flowers only stir; the list of what must not happen goes to Veo as its negative
  prompt and at the end of the prompt for the others.
- **Through the half-open picture** (data-opening-steps, on by default when there is one): Kling 4.0 passes through
  it itself (keyframes, one 5 s video, $0.71); the others make wrapped → half-open and half-open → open (4 s each,
  both at once) and join them, the half-open frame shown once (Veo $1.60, 8 s).
- Takes say how they were made (Kling·½ = through half-open, ·F = folds), also in Preview on card's take list.
- Preview on card: after the Opening, the card goes on with the open picture (it used to flash the wrapped first
  frame of the video), and the video no longer shows a dark square on the card (it blends only while it plays).

### Bouquets: Held by the bride and Close-up on a locked bouquet ✅ (to verify on the PC)
Paul, 11 Dec 2026: "the held by the bride is not clickable". The Reels pictures (Close-up, Held by the bride) are not
part of Lock, so a locked version can get them too (Make under each, the try picker, Use this one). An empty tile is
clickable and points to the controls; with no locked character it links to Characters ("Lock a character first").

### Bouquets: videos side by side, in Tasks; sharp copies for phone screens ✅ (to verify on the PC)
Paul, 11 Dec 2026: "do i have to wait for each panel"; "add it to the tasks like the others"; "when you try to see
the bouquet enlarged the quality is a bit blurry".
- Videos run at the same time: each Make (Opening, Loop, Held) is its own job (bouquet.json clipJobs, take number kept
  from the start); "Make all N · $X"; you can leave the page. Every bouquet job (pictures, videos, sharp copies) shows
  in the header's Tasks menu with its cost, and opens the bouquet; Clear finished hides them.
- **Sharp copies** (card header, $0.042; list "Sharp copies for N · $X", four bouquets at a time, the three pictures of each at once): the three
  website pictures upscaled (WaveSpeed image-upscaler 4K, $0.01) and cut out again: <view>_cut2x.webp 1620 x 1820 for
  sharp phone screens, and a crisper 810 x 910 one (the old one kept in v<n>\_replaced\). Preview on card uses the
  sharp copy as srcset 2x; "In use, without the sharp copies" shows the card as the site is today, for before / after.
  The website itself does not use them yet (a site change, after Paul's OK); a sharpened bouquet shows Not on site.

### Bouquets: see at a glance what each bouquet has ✅ (to verify on the PC)
Paul, 11 Dec 2026: "how do i know which one are created ?" Each tile shows small badges (Opening video, Loop video,
Close-up, Held by the bride picture and video; lit when made) and "Not on site" when a locked version has not been
sent yet ("On site" when the website has it). Filters with counts: All, With videos, No video yet, Not on the website
yet, Drafts. bouquet.json sentVersion is set by Import and Send to website.

### Bouquets: videos, and the real love card and flowers picker inside Lyric Studio ✅ (to verify on the PC)
Paul, 11 Dec 2026: "i need video too not static images"; "i can't judge by pictures only i need to see the full user
experience".
- **Videos** on a bouquet card: Opening (wrapped to open: first and last frame), Loop (the open bouquet breathing, ends
  where it starts) and Held by the bride (Reels). Kling 4.0 ($0.71 for 5 s), Seedance 2.5 Flash ($1.08) or Seedance 2.5
  ($1.62) or Veo 3.1 (6 s, $1.20; made in 9:16 and cropped back to the bouquet), 720p, sound removed; the cost is on the button, the cap applies. Every take kept; the viewer plays them with
  a frame back / forward and Play both in Side by side. Videos are not part of Lock and do not go to the website.
- **Preview on card**: the website's real love card (fetched live, its song and fonts from the site) with this
  bouquet's pictures and videos from Lyric Studio, on a phone or a desktop, with For / From / words, A and B side by
  side (any version, any Opening take, or a picture to compare, cut out on first use for $0.004). The Opening video plays when the
  bouquet is opened, the Loop replaces the open picture (preview only: the live card is unchanged).
- **Preview in the picker** (Weekly collections): a song page with that collection as this week's, the pictures from
  Lyric Studio; Preview the gift opens the card with them. Test: apps/studio/e2e/bouquets.e2e.ts.

### Bouquets: see every picture big, and compare side by side ✅ (to verify on the PC)
Paul, 11 Dec 2026: "too small i can't open in a big screen viewer ?"
- Click any picture on a bouquet card (the pack, a try, a compare picture, the one it was made from): it opens full
  screen. Zoom with the wheel, a double-click or + / -, drag to look around, ← → or the strip to go through every
  picture of the version, Side by side (S) to put two next to each other with the same zoom. "Use this one" on a try.
- **Compare** on the card: Add pictures from anywhere (other models, tests, your own), kept in the card's compare\
  folder, never sent to the website; "Use as the open bouquet" makes one a try (then cut out as usual).
- On the Bouquets list, ⤢ on a tile shows all bouquets big, one after another.
- Winter blue's four test paintings (Flash on the site, Pro direct, WaveSpeed Pro 2K, Seedream 4.5) were put in its
  compare folder. Test: apps/studio/e2e/bouquets.e2e.ts (viewer, side by side, compare pictures, use one).

### Get Latest keeps changes made on this PC ✅ (to verify on the PC)
11 Dec 2026: Get Latest stopped because three app files had been changed on the PC (the release date work of 9 Dec,
never sent to GitHub). Now scripts/update.mjs puts the PC's changes aside (git stash, new files too), gets the new
version and puts them back on top. If they clash, the new version is installed and the changes stay whole in
"git stash list" ("Kept by the update <date>") for Claude to bring back. Nothing is committed or lost.
Test: packages/video/test/update-script.test.ts.

### Bouquets: a card per bouquet, the weekly collections, Send to website ✅ (to verify on the PC; needs WAVESPEED_API_KEY to paint, WEBSITE_GITHUB_TOKEN to send)
Paul, 11 Dec 2026: "add that in videomaker as Bouquets like characters"; "I like everything in one place to manage";
"build everything there and exportable to my website"; "keep the website lean"; "like characters same principle, a
card, generation tools etc"; "think of all what we designed today what will help build it automatically in the app".
- Top menu **Bouquets** (flower, pink; /bouquets, /bouquets/<slug>; components/bouquets-view.tsx; node/bouquets.ts,
  bouquets.ts). A card per bouquet: name, meaning (shown under the name), the flowers in words (the prompt), petal
  colour, season, Featured, Returning favourite, In the website's default set, House style reference.
- **The pack**: Open (painted first, from your picture if any and the two house style references), Half-open and
  Wrapped (from the open one), cut out (WaveSpeed background remover) and fitted to the website's 810 x 910 WebP with a
  240 x 270 thumb; Close-up and Held by the bride (one of your locked characters) for Reels. Featured bouquets use Nano
  Banana Pro (2K, $0.126), the others Nano Banana 2 (1K, $0.063); "Compare both" paints each picture with both, pick
  under it. The cost shows on every button, a cap stops a make above it. Every try kept; Lock / New version like Characters.
- **Weekly collections** tab: every Monday's ten bouquets; "Plan <next Monday>" suggests a week by Paul's rules (the
  featured first and in season, not featured in the last 4 weeks; 2nd and 3rd clearly different colours; 2-3 returning
  favourites, best sellers first once the site counts sends; friendship, tenderness and joy covered; 5+ changes).
- **Import from website** (once): the 43 bouquets with their pictures as locked v1, the 13 weeks and each song's lead
  bouquets (GitHub with the token, else the folder D:\videomaker\life-lyrics-website). Nothing here is replaced.
- **Send to website**: shows what would go, then one commit: bouquets (the site's own fields and file names kept),
  pictures that changed, weeks, and each song's giftBouquet / leadBouquets. Never removes a bouquet from the site.
- **Prepare → Assets → Bouquets on the love card**: the song's bouquets, the first is its signature one (song.json "bouquets").
- Check on the PC: `cd D:\videomaker` → Get Latest Lyric Studio.cmd → Bouquets → Import from website (43 bouquets,
  13 weeks) → open a bouquet, New version, Make pack (cost first) → Lock → Send to website (shows what would go first).
- Tests: packages/video/test/bouquets.test.ts; browser: apps/studio/e2e/bouquets.e2e.ts.

### Publish: the 5th stage sends a song to the website ✅ (to verify on the PC; needs the token once)
Paul, 8 Dec 2026: "if i load once in videomaker and you can get the website to read these assets it is optimizing my
time ... then we need a button to release to website too from the app"; then "a new button called Publish and inside
to be publishable we'll need a checklist of social links, min a canva or reel or YT available, add optional a story
about the song, inspiration etc."
- The song page's rail has a 5th stage, **5 Publish** (globe), after Review. Its line: "N to do" / "Ready to publish"
  / "Published 8 Dec". Only songs of WEBSITE_ARTIST (default Life Lyrics) can be published.
- **The checklist**: needed: cover, lyrics (not for an instrumental), Spotify link, a Canvas, Reels or YouTube video
  (a kept video in the app, or a YouTube link); recommended: Apple Music and YouTube links; optional: **The story**
  and **Behind the scenes**, written right there (saved when the box is left, in .studio\website.json). Each missing
  item has **Open** to the tab where it is fixed. **Publish** stays off until the needed ones are done.
- **Publish** sends the song to the website's GitHub repo (laipaul/life-lyrics-website) in ONE commit: the page
  content/songs/<slug>.json and its web-sized media in public/media/ (cover 1000 px, YouTube thumbnail 1280, Reels
  cover 720, Canvas loop 540 px wide, silent H.264, made with FFmpeg). Netlify rebuilds the site by itself (about a
  minute). The thumbnail, Reels cover and Canvas come from the newest APPROVED video of each platform, else the
  newest kept one (never a try or a discarded one). Lyrics: "*" hook stanzas become [Chorus] (as the website's
  importer). A story from the app sets storyStatus "final".
- **Never lose a website edit** (per field): empty in the app = the site keeps its own; empty on the site, or still
  what the app sent last time = the app's value goes up; changed in the website's admin since = Publish lists it
  ("Changed on the website since the app last sent it") with **Keep the website's** / **Use the app's**, and sends
  nothing until Paul picks. Media go up only when new or when the app's file changed. If the admin saved while the
  app was sending, it starts again on top of it (the branch only moves forward). A click with nothing new: "Already
  up to date".
- Setup once: a fine-grained GitHub token (only the website repo, Contents read and write) as WEBSITE_GITHUB_TOKEN in
  D:\videomaker\.env (Publish shows the steps). Optional WEBSITE_REPO, WEBSITE_BRANCH, WEBSITE_URL, WEBSITE_ARTIST.
- Code: src/website.ts (pure: publishChecklist, planSiteSong, convertLyrics, slugify), src/node/website.ts
  (songForSite, chosenVideo, publishToWebsite via the GitHub git data API, websiteView, publishStatus,
  setWebsiteTexts), /api/songs/<id>/website (GET, PUT texts, POST publish), components/publish-stage.tsx, the stage
  in song-stages.tsx. Tests: vitest website (11, with a stand-in GitHub), e2e website.e2e.ts (8 checks),
  song-stages e2e updated (5 stages; 209 checks pass). Build passes.

### Timing script: the video model is told when the words land ✅ (to verify on the PC; Paul's test first)
Paul, 6 Dec 2026 (from the TopView tutorial: "AI cannot hear the music, so hand it the timing"): option 1 only.
- A video model gets the voice (singing) or nothing (Animate), so it guesses when words land and where the music
  lifts. The app knows: each line's sung start and end, the bar lines and the music's big moments (build, lift, falls
  quiet ...). The **timing script** says them in seconds from the request's own first frame, at most 480 characters:
  "0.0-1.0 waits, mouth closed; 1.0-3.5 sings "..."; 3.5-4.0 a breath, mouth closed; bar lines at ...; the music lifts at ...".
- Singing takes (InfiniteTalk, in parts too, and the MV Generator with its extra voice before and after) get it after
  the cue. Animate takes on a shot of the shot list get "strong beats at ...: let the main movements land on them"
  from the bar line where that shot's line starts; a loose picture gets none. Never any words for B-roll.
- **Off by default.** Lyrics Sync → a singing line → Takes & making → **Test timing script**: two 480p drafts of the
  same lines at once, the same in every way except the script ("Timing test · with script" / "Timing test · without").
  If the one with the script lands better, tick **Timing script** in Creation → Your defaults: every new take gets it.
- Held last notes (6 Dec, Paul's test on line 32: her mouth closed on "too" while the song held it): the vocal stem's
  pauses set where each line really ends (never past the next line); a hold of 0.4 s or more is said ("holding the
  last word "too" from 4.6, mouth open on its vowel, until 6.2, then closes"). No breath is said during a hold.
- Held words (6 Dec, second fix: Wedding Day "And today is yours too" lasts 17 s, "yours" held 7.6 s): the script now
  uses the alignment's word times; a word of 1.2 s or more is told on its own ("5.4-13.0 holds "yours"; 13.0-21.1 holds
  "too"") with one rule: the mouth stays open on its vowel, without new words, until the hold ends.
- Each take keeps the cues it was sent with (song time); a singing take with them shows a **timing** badge (the text
  on hover).
- Code: timing-script.ts (pure), node/timing-cues.ts, singer.ts (startTimingTest, withSingTiming), animate.ts
  (withMoveTiming, creation.json "timing"), singer route action "timing-test". Tests: timing-script.test (5),
  singer-engine (+1), animate (defaults). Build passes.

### Style code per song ✅ (to verify on the PC)
Paul, 2 Dec 2026 (after the Midjourney --sref advice): one Midjourney style per song, so every picture shares one look.
- Prepare → Creation: a **Style code** box under Film look. Paste a --sref code or mood board code, with any --sw or
  --style raw; it is saved in song.json "styleCode" when you leave the box. **Copy** puts it on the clipboard.
- Every shot prompt in Production gets it at the end (a bare number becomes --sref; its --sw / --style win over the
  Film look's; the picture shape stays the song's). The Library card says "Style code" (the code on hover).
- The app never calls Midjourney: it keeps the code and hands it back.
- Tests: style-code.test (saving, emptying, cleaning), shot-prompt.test (+3); build passes.

### Lyrics-only YouTube video when the song has no clips ✅ (to verify on the PC)
Paul, 29 Nov 2026: "In Make, a song with no clips cannot produce any video. Add a lyrics-only fallback."
- **Make** stays enabled for YouTube when the Storyboard is empty: Reels, TikTok, Shorts and Canvas show "Needs clips"
  (greyed, their counts kept for later), the buttons make YouTube only, and the yellow "First: add your clips" is
  replaced by a neutral note "No clips: this will be a lyrics-only video over the cover art." (no cover: "…over the
  theme's background (add a cover in Prepare → Assets to show it)"). Compare looks still needs clips and says so.
- **Prepare**: "Add your clips" is still on the to-do list but no longer blocks (Prepare says "N to check").
- **Shape** (Paul: "what happens at Shape then?"): a song with no clips opens on YouTube and shows the lyrics-only
  video in the viewer (cover or theme background, title, lyrics on the timeline); the Shots lane says "No clips: a
  lyrics-only video over your cover art for the whole song …". Reels, TikTok and Shorts read "· needs clips" in the
  platform list and show a plain note instead of a red error (storyboard.ts needsClips, shape-board.tsx).
- **The video**: the whole song with synced lyrics, title card, logo, end-screen window and theme look as usual.
  Background: the cover art (the YouTube cover layout: slow zoom and gentle drift, the blurred cover filling the 16:9
  behind it), else a new "background" layout = the theme's own background (its "Background without a clip": gradient,
  plain colour or blurred cover; the default gradient when the song has no theme). Thumbnail and publish.txt as usual.
- **Safety**: a run asking only Reels / TikTok / Shorts / Canvas / films for a song without clips stops with a plain
  message; with YouTube too, YouTube is made and each other platform says "<Platform> needs clips". Songs with clips:
  nothing changes. (make.ts noClips, youtube.ts chooseLayout noClips, song-stages.ts, generate-panel.tsx.)
- Tests: make.test "a song with no clips" (both backgrounds, Reels alone refused, YouTube + Reels), youtube.test
  (layout choice), song-stages.test, song-stages e2e (209 checks); two real 1920x1080 renders checked frame by frame;
  studio build passes.

### Fix: the Shape playhead keeps following after you slide ahead ✅ (to verify on the PC)
- Paul: "it follows at first but when you slide the move bar ahead it stops following". A hand scroll while playing
  stopped following until the next Play; with Follow off nothing brought the line back.
- Now: following picks up again by itself 1.5 s after the last hand scroll; any jump ends the pause; with Follow off
  the timeline pages to keep the line in view while playing (shape-board.tsx).
- Tests: storyboard e2e +2 checks (not run here: it needs the audio service); build passes.

### Fix: "13,8" works, and a greyed Save says why ✅ (to verify on the PC)
Paul, 28 Nov 2026 (line 32's cut-away: "Save greyed, nothing happens"). In Lyrics Sync's clip dialog (Cut away to
B-roll, and picking a clip for a line), Hide from / to and "Start in the clip at" take a comma as well as a dot
(apps/studio/src/lib/number.ts parseDecimal; test parse-decimal.test.ts). Under Save, one reason when it cannot work:
"Pick a clip first", "Type the times as seconds, e.g. 10.8", "The end must be after the start", "The take is only N s
long". A failed save shows its message inside the dialog. Checked in the browser: 10,8 to 13,8 with a clip picked
turns Save on (nothing saved). (Bug fix by a Sonnet subagent, checked here.)

### The singer card shows the words she sings, level with the B-roll cards ✅ (to verify on the PC)
Paul, 28 Nov 2026: "i want to see the lines she's singing only meaning what line 15 means"; "make the text align with
the B roll card too so that looks good". The S card lists each sung line with its words ("L15: You're beautiful",
"L16: And today is yours too") under its title "S1 · L15–16", and its text rows sit at the same heights as the B-roll
cards beside it (name, "+ cast" row, title). Checked in the browser on Wedding Day (rows level to the pixel).

### Fix: a cut-away clip keeps its place in your story order ✅ (to verify on the PC; plan v9)
Paul, 28 Nov 2026: "the Shape doesn't start with shot 1". Wedding Day's Reel started with card 2: card 1 (BeginningClip)
is also the cut-away at the end of line 32, and the planner reserved a cut-away clip like a story clip pinned to a line,
so it left the story flow. A cut-away now only covers its moment; the clip still plays at its own place in the order.
Checked on the real song (dry run): the Reel starts BeginningClip, Bride in front of mirror, close-up…, 24 shots, the
line 32 cut-aways unchanged. Every saved shot plan is planned again once (v9). src/shots.ts covers, anchors.ts cover,
compose.ts; test cover-story-order.test.ts. (Bug fix by a Sonnet subagent, checked here.)

### The singers are cards in the Storyboard ✅ (to verify on the PC)
Paul, 28 Nov 2026: "i want to see these singing cards in the story board with the first frame of the singing clip as
the card picture"; "i don't care about the V1 singer line at the top". Prepare → Storyboard now shows S1, S2… as cards
in the story row, right after the story card they follow in the video (read from the newest saved shot plan; a singer
no plan has yet, like an ending, goes at the end of the row, or after the story clip pinned to the line before it).
Yellow outline, "🔒 Singer · in time", the lines it sings ("S1 · L15–16"), the singing clip's first frame as its
picture (workspace\thumbs\first\, remade when the clip changes) and "Set in Lyrics Sync". Not draggable: the story
cards keep their numbers and order. The "V1 Singer, locked to the song" line is gone. Wedding Day: S1 after card 5,
S2 after 8, S3 after 15, S4 and S5 after 18. src/singer-places.ts (test singer-places.test.ts), node/story-line.ts
songSingerCards, the assets API's singerCards.

### A music video from the end of the song is found again ✅ (to verify on the PC)
Paul, 28 Nov 2026: his ending take "Wedding DayTake5 Ending.mp4" (made on WaveSpeed from an exact cut of the master,
3:33.90-3:51.64) was refused: "its sound is not this song (it matches 0%)". Cause: the matcher's FFT read every lag
past 2:44 (half its window) as a negative lag and threw it away, so any video starting later than 2:44 in the song
could never be found (src/music-video.ts bestLag). Fixed, and the search now compares like with like (a quiet tail is
no longer beaten by a loud stretch). Take5: found at 3:33.90, score 1.0, drift 0 (before: 0:37.5, 0.4%). Clips 1-3
unchanged (1:02.6, 1:22.4, 1:56.1, ~0.99). Tests: music-video (+4: the quiet tail, a short excerpt near the end, two
from the start); suite 160 files, 1590 passed.

### "Find its shots again" on a music video ✅ (to verify on the PC)
Paul, 28 Nov 2026: "this part still blips in the middle" (lines 15-16), then "i don't see the button". A video matched
to the song showed its panel in Creation with no way to find its shots again, so WeddingDaySingingClip1 kept its old
false split (2 shots, a 0.2 s held-frame bridge between them on lines 15-16). Now the panel has **Find its shots again**:
it re-checks the video with the robust check (Clip1 → 1 shot), rewriting only the video's shots; takes and anchors stay,
the takes of the old split listed under "From an earlier split of the video (they stay where they are)". Then **Use on
its lines** on the single shot cuts ONE take for lines 15-16 ("WeddingDaySingingClip1 shot 1-2.mp4", line 15 through 16)
in place of the two old anchors (the old clips set to Omit, never deleted). Checked on a copy of Wedding Day: Reel v1
then has one singing shot across lines 15-16 (6.4 s, the whole clip, no hold, no B-roll between). Tests: music-video-node
(+2); suite 160 files, 1586 passed.

### Your clips play in your order, on the same lines ✅ (to verify on the PC; plan v8)
Paul, 28 Nov 2026: "if I put the clips in a certain sequence I expect them to play in that order, else I'm confused if the
app makes decisions to cut them for me resulting in lines being not in sync"; then "the dissolve from Canva never alters
the speed it just blends the clips" (no slow motion the user did not choose). What changed (docs/pacing-and-cuts.md):
(1) the time a singing shot frees goes to the clip that FOLLOWS it starting earlier, also when that is a story anchor
(an anchor may start before its line), only at its own speed; else the B-roll before the singer plays on; (2) where
neither can, nothing is decided silently: the next story clip fills it and a note names the creative choices ("line 17:
3.6 s to fill after the singing clip: let Worried Girl start earlier (a clip of 8 s), or add a longer singing take");
(3) when a video is planned again, Shape's notes and Make's run notes list every story clip that now starts on another
lyric line than in the plan Paul saw ("X: was line 19, now line 18"; normally empty).
- Wedding Day Reel v1: every story clip up to line 17 is back on its line; no singer frozen (one 0.2 s hold between two
  singers); no B-roll under 1 s. **Line 17 stays open:** Worried Girl (anchored on line 19) is 5.2 s and would need 8 s
  at normal speed; the B-roll before has 0.27 s left; so the next story clip fills the 3.6 s and the clips after line 17
  are still one place early, with the note. A Worried Girl of 8 s or more, or a longer singing take for line 17, puts
  them back by itself.
- Plan v8: Paul's saved plan is planned again once; Shape lists the clips that move. Tests: story-lines (6).

### A singer never freezes; music videos are no longer split on false alarms ✅ (to verify on the PC)
Paul, 28 Nov 2026: "the end of this singing video freezes a bit", "there is a slight cut too here", "the singing clip 1
is one video, why was it cut?". Measured on Wedding Day's Reel v1 (dry run): a singing shot was kept on screen until the
next regular cut after its line, longer than its footage, so its last frame froze (line 17: 8.13 s on screen for 4.50 s
of footage, 109 frames frozen; line 25: 16; line 15: 6).
- A singing shot now ends where its footage ends: on the latest beat that still covers the line's sung end plus the
  0.3 s release, else exactly at its last frame; the B-roll of the story order takes the rest with the soft fade. If the
  footage ends before the line is sung, a note says what would fix it ("a longer take or another shot would cover the
  whole line"). After: 0 frozen frames on lines 16, 17, 25, 32; a bridge of at most 6 frames (0.2 s) between two
  different singing clips instead of a B-roll flash (lines 15-16).
- Music videos: WeddingDaySingingClip1 is ONE continuous shot; its split at 3.6 s was a false alarm (picture change
  0.017, like ordinary movement, on a ~24 fps clip). Shot finding now needs a real change (summed over 120 ms, at least
  0.2). "Use on its lines" on a shot whose neighbouring shot of the same video is on the next line cuts them as ONE take
  (the generator's own change kept); new shot cuts no longer trim 80 ms on an edge shared with a neighbour. Existing
  records are not rewritten: Paul presses "This is a music video of this song" on Clip1 again (one shot), then "Use on
  its lines" for lines 15-16.
- Lip sync audited per singing shot (lines 15, 16, 17, 25, 32): every one starts exactly on its take's frame for that
  song time, at 1.00x. Saved shot plans are planned again once (plan v6).
- Tests: singer-footage-end (new), music-video (a 24 fps portrait = one shot), music-video-node (joined take); suite
  158 files, 1575 passed.

### Singer back in the shots row; singing lines that follow each other; Singer panel fixes ✅ (to verify on the PC)
Paul, 28 Nov 2026, after testing the MV Generator on Wedding Day lines 15-16.
- **Shape** (Paul: "the singer part shows in same frame but gets an outline colour and the storyboard number stays
  same"; then "only a yellow line around the singing clips"): the singing shots are back in the shots row, in their place
  and with their shot numbers, with a yellow outline and "🔒 Singer · in time" (no drag or slip); the separate V1 lane
  and the What plays strip are gone. Each lyric line
  on the timeline starts with its number ("L15: You're beautiful"), never in the video.
- **Lines 15-16 "squeezed and late"** (measured: the lips were never out of time): the lead-in rule had picked a later
  beat for line 15 (0.67 s shorter for nothing) and line 16's clip waited for a beat after its footage began while line
  15's last frame was held 14 frames. Now the lead-in and the fade can only move a singer's cut EARLIER, and a singing
  clip that follows another one comes in as soon as its own footage starts (off the beat if needed), the other playing
  on in time. Held frames on lines 15-16: 14 → 6 (the 0.125 s hole between the generator's two shots + 2 skipped frames).
  Next for it: cut two shots of the same music video at their shared edge (no 80 ms trim each side), which removes the
  hole for new shots.
- **Singer panel:** the MV take's cut check misfired on a still portrait (WaveSpeed's ~24 fps converted to 30 gave a
  "change" every 5 frames): now measured on the video as returned, summed over 120 ms with a minimum; Paul's take has
  ONE real cut (a quick dissolve at 0:05.0) instead of 17 warnings; cuts in one warning line. A new take never replaces
  what already sings on its lines (it waits as "New — compare"). Each take says "from <picture>". **Make this take /
  Make draft** on each waiting line (its cost on the button). A line sung from a video keeps InfiniteTalk unless chosen;
  the bar's Make skips a line it cannot make with a note instead of refusing everything.
- Not made: the before/after render of lines 15-16 (the permission check refused setting up a copy of the older version).
- Tests: singer-continuity (6), singer-engine (new), mv-singer (cuts on a 25 fps portrait, a crossfade, collapsed
  warnings, no replacing), and the suite.

### Singing clips enter with a breath; Shape's lanes tidied ✅ (to verify on the PC)
Paul, 28 Nov 2026: "Still not fixed: every singing clip starts too sharply." Found on Wedding Day's Reel, line 15 (a
music-video shot): the fade was there, but the singer was cut in on the first beat after her footage began, while
line 14 was still being sung, so she appeared mid-phrase; the fade ended off the beat; the take's first frame
"popped". Now, one rule for the change from B-roll to the singer (src/tracks.ts V2_V1_CHANGE), for every singing
source (InfiniteTalk, MV Generator, music-video shots):
- the singer comes in about 0.4 s before the line's first sung word (her breath in), at song time and 1.00x, on the
  latest beat that allows it, never before her footage (+2 frames: the first 2 frames of a generated take are
  skipped); she holds about 0.3 s after the line so the note releases;
- the B-roll before her fades out over that lead-in and the fade ENDS on the beat; the B-roll after her fades in
  over the release; the singer is never moved, slowed, frozen or faded;
- new MV Generator takes keep 0.4 s / 0.3 s of the extra second they are made with (earlier takes stay as they are);
- a clip whose footage starts right on the line has no breath to show: a plain-words note says so, the fade softens it.
- Before / after (real renders, song 0:59.8-1:05.8): D:\LifeLyrics\Master\Wedding Day\Line 15 before-after\ —
  before: cut at 1:02.77 mid "...be you"; after: cut at 1:03.43, the fade ending on the beat at 1:03.83, the singer
  0.43 s before "You're beautiful".
- Saved shot plans are planned again once (plan v5). (Wedding Day's storyboards\reels-1.json was re-saved by the running
  studio during the diagnosis and briefly restored to an older copy; the studio saved it again at 16:27: nothing lost.)
- Shape's lanes (Paul: "fix both"): the lane names in their own column beside the timeline (they no longer cover clips
  or lyrics); V1 a compact row (a thin "no singing" row when the video has none); What plays taller and clearer
  (green singer, blue B-roll, black with a red edge for nothing, white fades).
- Tests: singing-soft-transitions (five source kinds: lead-in, the fade ending on a beat, release, skipped frames, the
  singer exact on every frame, the no-breath note, cut choices win), anchors, mv-singer. Known, for Part D: this music-
  video shot holds its last frame about 0.5 s before the next cut.

### Two-layer timeline, Part B1: see the layers ✅ (to verify on the PC)
Paul, 28 Nov 2026: "go b1" (Part B split: B1 shows the layers, B2 edits by layers). Display only; editing unchanged.
- **Shape's timeline**, top to bottom: Lyrics · **V2 B-roll** (the story clips and cut-aways, edited as before; where V2
  is empty over the singer, a dashed "singer shows ↓") · **V1 Singer** (one green segment per singing take, "🔒 1.00×
  · in time", no dragging; a cut-away over it dimmed; a click opens its shot) · **What plays** (green singer, grey
  B-roll, black nothing; the soft 0.4 s changes marked) · **A1 Song** (the waveform and this video's window, the energy
  band under it). Lane names stay at the left while scrolling. Worked out from the planned shots (@lyric/video
  layers.ts), so the lanes always match the video.
- **Prepare → Storyboard:** the singer markers ("🔒 line 15", with the take's picture), read only; a click opens Lyrics
  Sync. The story line below is V2.
- Checked in the browser on Wedding Day's Reel: 5 singer segments (lines 15, 16, 17, 25, 32), 17 B-roll shots on V2
  and no singing shot left there, 7 soft changes; the 5 markers in the Storyboard, a click opens Lyrics Sync.
- Tests: layers (6: one segment per take with its cut-aways, V2, what plays shot by shot with no gap or overlap, the
  soft changes, a later out-of-time use is its own segment, two takes back to back). Full suite: 155 files pass.

### Two-layer timeline, Part A: the tracks ✅ (Paul to run pnpm tracks:check; gate for Part B)
Paul, 28 Nov 2026: "go for two layer timeline". No visible change. Every song now has its edit as a pro editor's
tracks in `<song folder>\tracks.json`: **V1 Singer** (singing clips locked to song time, 1.00x) and **V2 B-roll** (the
story line, story clips on their lines, B-roll over a stretch, cut-aways over the singer); A1 is the song, read only.
They are made from song.json "anchors" and clips.json "order" / "inserts" the first time and again whenever those
change (the screens still write the old fields in Part A), and Make reads its edit back through them. Room for a
video's own B-roll (Part B) is in the file. The soft change between the layers (today's fix) is a rule of the drawing,
not stored.
- **`pnpm tracks:check`**: plans every video of every song twice without rendering (the edit straight from the files,
  and through the tracks) and compares the render props, the anchor report, the line slots and the plan fingerprint
  (so saved shot plans stay as they are). Changes no file. Run on Paul's PC on 28 Nov 2026: **identical: all 32
  video(s) of 10 song(s)** (Wedding Day: 5 singing segments, 31 story clips, 2 on lines; Something About You And Me:
  18 singing segments, 64 story clips, 4 on lines).
- Code: src/tracks.ts (fromEdit / toEdit / fingerprint), node/tracks.ts, node/tracks-check.ts, make.ts (editSource,
  writeTracks), scripts/tracks-check.ts; docs/data-model.md "Tracks".
- Tests: tracks (5: the edit as tracks and back, exactly), tracks-node (7: made, kept, made again on a change, a video's
  own B-roll kept, nothing written by the check, the report).
- **Gate passed:** Paul ran `pnpm tracks:check` himself on 28 Nov 2026: "identical: all 32 video(s) of 10 song(s)".

### Dry vocal for lips ✅ (to verify on the PC)
Paul, 28 Nov 2026: "an optional preparation step per song ... Never used for the soundtrack." In Lyrics Sync → Singer,
**Dry vocal for lips: Prepare dry vocal** (tick **also the lead only**) makes, on this PC and once per stem, the vocal
stem without its reverb (anvuew's MelBand RoFormer de-reverb) and the lead vocal only (anvuew's BS RoFormer karaoke, then
the de-reverb), kept in .studio\lipsync-audio\. **Lips follow** now offers: the vocal stem / the dry vocal (no
reverb) / the lead vocal only (dry) / the whole song. A dry vocal made earlier with UVR is still used. Never in a video:
the video always plays the song (CLAUDE.md exception extended to the lead only).
- Models chosen on Wedding Day's stem (RTX 5060 laptop, GPU used): de-reverb 25 s per minute of vocal, pauses 40 dB
  quieter (UVR DeEcho-DeReverb: 22 dB), the singing kept; lead only 41 s per minute (Wedding Day's backing vocals are
  24-28 dB under the lead, so it changes little there). Licences: anvuew's models GPL-3.0 (fine for local use);
  becruily's karaoke model left out (no licence stated).
- Install fix: `pnpm audio:setup --dereverb` also installs audioread (audio-separator needs it without declaring it).
- Found while listening: Suno's vocal stem (and Suno's own separation) has already lost the soft end of "beautiful"
  (1:04.7-1:05.3), so no de-reverb of it can bring it back, and the lips close there. The vocal separated from the
  master here (Kim's MelBand RoFormer, 22 s per minute) keeps it (-27 dB vs -63 dB after the de-reverb). **Next for
  this step, after Paul listens** (D:\LifeLyrics\Master\Wedding Day\Dry vocal compare, files 6 and 7): make the dry
  vocal from the master's separated vocal instead of the stem.
- Tests: animate (52, incl. lead only, the old UVR copy kept, the state while made, Prepare without a stem),
  test_dereverb.py (5).

### Soft entry and exit for every singing clip ✅ (to verify on the PC)
Paul, 28 Nov 2026: "the transition INTO singing clips is harsh again (hard cut)". Cause: the 22 Nov fix faded a
singing take in over its OWN lead-in (the frames before its line), so it only worked for InfiniteTalk takes with room
before the line; music-video shots (cut exactly at the generator's shot change), MV Generator takes (trimmed exactly)
and the singer coming back after a cut-away got a hard cut. Now, Paul's rule, for every singing source and the Mini
film: the singer is never moved, slowed or faded; the B-roll before it plays on past the cut and fades OUT over the
singer's first 0.4 s, and the B-roll after it fades IN over the singer's last 0.4 s; the cut stays on the beat. A
clip's own "comes in with: cut", the crisp style or an all-cuts variation still give a hard cut; a B-roll with no
footage left gives a hard cut with a plain-words note (never a frozen frame). Remotion and HyperFrames draw it from
the same props (ShotProps.tailOver); the clips sit in their own layer, so the fading B-roll never covers the lyrics.
Saved shot plans are planned again once (the old one kept as .previous.json). Code: handles.ts, compose.ts,
LyricVideo.tsx, hf/compile.ts, props.ts, storyboard*.ts, make.ts (plan v4); docs/pacing-and-cuts.md.
Tests: singing-soft-transitions (12, every source, the singer exact on every frame), handles, anchors; full suite
153 files, 1526 passed, 2 skipped. Not rendered for real yet: look at one Reel with a singing take, one MV Generator
take and a cut-away return.

### Clean test baseline on Windows ✅
Paul, 28 Nov 2026: "I want a clean baseline before the migration." The full suite on his PC went from 24 failing tests
to none: 152 test files, 1510 tests pass, 2 skipped (the HyperFrames network check needs Linux strace: it runs in the
cloud check). No product bug was found; only tests changed:
- Slow real renders under load: longer timeouts (performance-script, style).
- PC setup / Windows: the database closed before a temp folder is deleted (song-links), temp-folder cleanup retried
  while the browser lets go (hf-parity), line endings compared without CRLF (update-script), the network render check
  only on Linux (hf-network), a stream-copied WAV excerpt may end up to 0.08 s long on this FFmpeg build (lipsync-song;
  the excerpt's times in slot.json are exact).
- Outdated tests: to-dos now open Assets (song-stages, since 11 Nov), the YouTube hashtags are the song's tags
  (make, since 11 Nov), a changed section saves the shot plan again with a note (make, since 2e-1), the lights-dim
  ending is a known HyperFrames gap (textboard-make). The 2e-1 reference videos were recorded again (dissolve handles of
  22 Nov and the lights-dim ending), with machine-specific cache names left out, every prop compared.

### Music Video Generator as a second singing engine ✅ (to verify on the PC, needs WAVESPEED_API_KEY)
Paul, 28 Nov 2026: "In my tests, WaveSpeed's Music Video Generator gives better lip sync than InfiniteTalk." In Prepare →
Lyrics Sync → Singer, each group (its first line) now has **Engine**: InfiniteTalk (default) or **MV Generator**; the
choice is remembered for the song. With MV Generator:
- **Sent** (WaveSpeed's docs read 28 Nov 2026): ONE picture (the line's picture), the voice of Lips follow for the take's
  song range plus 1 s before and after, the fixed rules ("Keep exactly the woman, face, outfit, setting and light from
  the image. ONE continuous shot, no cuts, no transitions, no other people, no text.") + the take's lip prompt + a new
  **Scene and mood** box per group, the **MV shape** (9:16 default, 16:9) and the Resolution (now also **1080p**, MV
  Generator only). The voice goes as it is (no breathing-room silencing: a silent stretch can make it cut to a story
  scene). A video as the singer is refused in plain words (it needs a picture).
- **Cost first:** per second of the voice sent (handles included), whole seconds, at least 3 s: $0.03 / $0.06 / $0.12 a
  second at 480p / 720p / 1080p; your cap applies; Retake draft = 480p.
- **Back:** sound removed, the extra second cut off each end, placed at its song time like an InfiniteTalk take (New —
  compare, nudge, Approve, face check, Make final); labelled **MV Generator** with its cost. A length off the voice sent
  by more than 0.1 s, or a cut / crossfade inside it, shows as a warning on the take ("The model added a cut at 0:03.2");
  never stretched.
- Known: WaveSpeed says the generator is multi-shot by design; one picture and "ONE continuous shot" are asked, but a take
  may still come back with a cut (the warning says where). Not yet sent to WaveSpeed for real from the app.
- Tests: mv-singer (12: price, request body, trim and placement, length and cut warnings, a video refused, engine saved);
  singer.e2e.ts has the MV Generator flow (runs in the cloud check); checked in the browser on a test song (stand-in
  WaveSpeed): the take came back 8.73 s for its 8.73 s range, silent, on line 2 at 65.77 s.

### Shape: Singing / B-roll labels and "B-roll here" ✅ (to verify on the PC)
Paul, 27 Nov 2026: "build it" (after asking how pros work). Lyrics Sync is where the singing is aligned; Shape is where
you decide what the viewer sees, while listening.
- Every shot on Shape's timeline says **Singing · in sync** or **B-roll** (empty planned shots: "no take yet").
- **B-roll here**, by the play buttons, for the shot under the playhead: on B-roll, **Insert at playhead** (about a bar,
  the shot plays on after it from where it was) or **Replace this shot**; on the singer, **Cut away to B-roll** (she
  comes back in time); on an empty planned shot, **Fill this shot**. Then pick a clip.
- On B-roll already there: − / + moves its end a beat, **Take out** removes it. Starts and ends land on the beat.
- Saved in the same edit Make uses (clips.json "inserts", the take's cut-aways): what Shape shows is what you get.
- A film only uses clips of its own shape: the Film 16:9 has no B-roll until you add 16:9 clips (the picker says so).

### Synced is not "in the video": honest labels ✅ (to verify on the PC)
Paul, 27 Nov 2026: "build fix 1", and "are we not mixing two things: lip sync no singer and show clip no singing".
- Lyrics Sync has two parts (Paul: "only 2 parts: singing clip and no singing, the B-roll"): **Singing (lips in time)**
  holds the singing clip on the line and what can sing it; **B-roll (no singing)** holds the story clip, or on a singing
  line its cut-aways (**Cut away to B-roll**, formerly Hide a moment). The music-video shots sit in the
  singing column, next to the lip-sync choice (which now says "— no lip-sync take made here" when none).
- A shot on its line says **Synced**, not "In use". A 16:9 shot says "16:9 shot · only in your 16:9 videos (YouTube,
  Film 16:9)"; the music video's tile says it once, with "make it again at 9:16" for the other shape.
- Shape: on the Film 9:16, a line whose singing shot is 16:9 says "16:9 shot: not in this video" on its dashed box,
  with the full reason in its tooltip and the notes.

### Singing shots over the Mini film ✅ (to verify on the PC)
Paul, 27 Nov 2026: "I don't see the singing clip on my video" → "yes over the film". A Mini film played only the planned
shots and ignored everything placed on lyric lines, so singing takes and music-video shots never showed. Now a singing
clip on its lines plays over the film there, in time with the song (the singer on the sung lines, the story shots
around them, as a performance cut), and the planned shots fill the rest. Checked on Something About You And Me: the
Film 16:9 shows the bride singing on lines 1–3, 8–19 and 26–30. Its music video is 16:9, so the Film 9:16 cannot use
it (the film says so): make a 9:16 music video for the vertical film and Reels. A film with a saved shot plan keeps it
until something it is made from changes.

### Cut while it plays ✅ (to verify on the PC)
Paul, 27 Nov 2026: "build it now" (how pros work: multicam). In Prepare → Lyrics Sync, **Cut while it plays** opens a
player: the song plays, the picture in use plays above it in time, and under it only the options of the moment playing
(at most 9: never the whole song). Click one (or press 1–9) and the song plays on. **Singer** pass: each sung line, its
singing takes and music-video shots (★ the app's pick); **Story** pass: each planned shot, its takes and videos and the
music-video shots that play then. Space play / pause, ← → previous / next moment. Every click is your pick; the app
never replaces it. Start from "Use the best for every line" as the rough cut, then watch and fix.

### Music-video shots where you work ✅ (to verify on the PC)
Paul, 27 Nov 2026: "once I loaded the music video, I should see each video next to each shot planned and also on the
lip-sync screen; we don't need a visualizer on the upload screen". Also on 27 Nov: **Add pictures or videos** at the
top of Creation (drop a file anywhere on the page outside a shot's box). Now:
- **Creation:** the music video's tile is short: its summary, Use every singing shot, the 1080p button; the shot list is
  folded under "Show its shots".
- **Production:** under each planned shot, **From your music videos** lists the shots that play at that moment (a
  singing shot only on its own lines) with **Use for this shot**: it fills the planned shot (a singing one stays in time
  on its lines).
- **Lyrics Sync:** each line shows its music-video shots (★ the app's pick, why in plain words, "Use on this line"),
  and **Use the best for every line** sits above the lines (it replaces the Best shot panel that was in Creation).
  A Lyrics Sync singing take or a shot you picked stays as it is; a story clip shown on a line gives way to the best
  singing shot (Paul: "Yes, replace them"; the clip stays in the Storyboard).

### Best shot for each line across music videos ✅ (to verify on the PC)
Paul, 27 Nov 2026: "yes". Make two or three music videos of the same stretch (other pictures or words): each sung line
then has several shots. In Creation (Story room and Production), **Best shot for each line** shows, per line, the shot
the app picks and why in plain words (same face all along, the whole line in one shot, room before and after, 1080p,
another video than the line before), with **Other takes (n)** to swap any line ("Use this one": your pick, the app never
replaces it). **Use the best for every line** cuts every singing shot and checks its face on this PC (free, nothing is
sent), then puts the best one on each line, in time with the song. Lines you set yourself (a Lyrics Sync take, a story
clip, a shot you picked) are never touched. Then "Make the shots in use 1080p" on each music video makes them sharp.
Not measured yet: how good the lips look (swap by eye). Shows once two music videos of the song are found in it.

### Music-video shots made 1080p ✅ (to verify on the PC, needs WAVESPEED_API_KEY)
Paul, 27 Nov 2026: "go both". A music video comes at 480p or 720p; its shots are now drafts, so **Make final**
(WaveSpeed Video Upscaler Pro, about $0.04 a second) makes any of them 1080p, and on the music video's tile **Make the
shots in use 1080p** does every singing shot on its lines at once (cost first, under your cap). Each final takes its
draft's place on its lines at the same song time, so the lips stay in time; the shot list marks it "1080p".

### Make a music video from the app (WaveSpeed) ✅ (to verify on the PC, needs WAVESPEED_API_KEY)
Paul, 27 Nov 2026: "go". Prepare → Creation → **Make a music video…**: pick 1 to 3 pictures of the singer, the stretch
of the song (your latest Reel's section by default, read from its manifest; or "these lines", cut from the bar before
the first line to a bar after the last; or the whole song), 9:16 or 16:9, 720p or 480p, and the scenes in your words
(the app adds "the same person in every shot, no microphone" and your Film look). The cost shows first and nothing is
sent above your cap; the request is sent once, never retried. The song's stretch is copied to a temporary file (the
song is only read). It runs in the Tasks menu (about 3-6 minutes per minute of song; Get result, free, if the studio
stops) and comes back as its own video in Creation, already found in the song and split into shots: then "Use every
singing shot" or pick shots. Not yet sent to WaveSpeed for real from the app (request as WaveSpeed's API page shows it).

### Music videos made elsewhere: their shots on their lines, in time ✅ (to verify on the PC)
Paul, 27 Nov 2026: WaveSpeed's Music Video Generator made "the same bride singing in different scenes and camera
angles", lips in time ("the lip sync on this 13 s song extract is very good"). Now in Prepare → Creation, on a video:
- **"This is a music video of this song"**: the app matches the video's sound against the song file (only read) and
  finds where it sits in the song, to the sample (checked on Paul's two test videos: the whole song at 0:00, and a
  13 s extract of Here With Me at 1:01.9, both a perfect match, no drift), then finds its shots (the generator's very
  short crossfades: 37 shots in the 3:52 test video, 4 in the extract).
- Each shot shows its song time and its lines; **Use on its lines** cuts it out (without sound) as a singing take of
  the video and puts it on its lines, locked to the song, exactly like a Lyrics Sync singing take (face check after,
  local and free). A shot with no sung line: **Send to Storyboard**. **Use every singing shot** does all of them.
- A video whose sound is not this song says so in plain words and stays an ordinary video.
- The video's own sound is never kept; the video's audio stays the song. What it cost on WaveSpeed is shown as an
  estimate ($0.03/s at 480p, $0.06/s at 720p).
- Known limits: below 720p the shots are soft on a 1080p video (said on the tile); no upscale button for these shots
  yet; the app does not yet send the request to WaveSpeed itself (Paul makes the video on wavespeed.ai).

### MAGI-2 as an Animate model ✅ (to verify on the PC)
Paul, 27 Nov 2026: "add magi-2". WaveSpeed's **MAGI-2 1080p** (sand-ai/magi-2/image-to-video) is a fourth WaveSpeed
choice in Creation → Model (your defaults and each picture's own Model). The picture is the first frame and its shape
picks the aspect ratio; native 1080p (no Make final needed); 4–30 s; $0.08/s ($0.40 for 5 s), cheaper than Seedance
2.5 Flash at 720p. Sent without sound, so the video's audio stays the song. Takes show "MAGI-2 1080p". Story shots
only: MAGI-2 cannot lip-sync to a supplied voice (its reference route takes audio only as a style reference), so
singing stays on InfiniteTalk. Not yet sent to WaveSpeed for real (request shape from its docs, 27 Nov 2026).

### Takes QA: takes of at most 8 s, face check on every take, Trim to good part ✅ (to verify on the PC)
Paul, 26 Nov 2026: "Find out why this take was 13 s when slots are capped at ~8 s" and "Aiko take 2 at ~0:09: the face
turns into a flat white mask".
- **Why 13 s:** the ~8 s cap belonged to the Storyboard's singing slots (singing-slots.ts), not to Lyrics Sync's
  Singer. The Singer's piece was lead-in (≈1.7 s) + line 21 (≈7.8 s) + a 2-bar tail (≈3.4 s), and anything over 10 s
  was made in parts CHAINED from the last frame of the part before: part 2 started from a generated frame, not from
  Aiko's picture. The collapse at 0:09 sits in part 2.
- **At most 8 s per take** (InfiniteTalk; one table per model, LIPSYNC_MAX_TAKE_MS): lines in a row with the same
  picture are split at sung-line boundaries into separate takes, **each from the original picture**; the Singer says so
  on the group ("lines 21-24 in takes of at most 8 s: this one sings line 21"). A single line longer than that on its
  own stays whole (made in parts as before). The tail after the last line is now **1 bar** (was 2). Takes made before
  still count as made (their end may differ).
- **Face check on every returned take** (local, free; face.py takecheck: about 5 frames a second against the picture it
  was made from: face found, SFace similarity, sharpness, skin texture; judged by src/take-qa.ts): **face collapse**
  (texture or sharpness collapses: a flat, smeared or white face), **face drift** (similarity drops well below the
  take's own level), **face lost** (no face after it was seen), each at least 0.4 s. Saved on the take (take.qa):
  a red badge "face collapse from 0:09", a red span on the player's strip; "face ✓" when steady. A take with a face
  problem counts as "to redo" in the review bar until approved.
- **Trim to good part**: a new take (nothing deleted) ending where the face goes wrong, its start at the same song
  time (still in sync); the lines it no longer covers need a take again; it takes the place of the take in use.
  Refused (in plain words) when the face goes wrong at the start or before the first line is sung: Retake draft.
- **Fix (same day): every part of a long line starts from the picture.** Paul's 720p take of line 21 (12 s, 2 parts)
  turned Aiko's face into a white mask mid-take: part 2 was generated from the LAST FRAME of part 1 (a generated
  image, copied again: the model exaggerates its flaws). Now each part is generated from the original picture; the
  join goes in the middle of a measured breath (the vocal's own pause) inside the window, else a downbeat outside a
  sung line, else a downbeat. A small re-frame can show at the join; no drift. Same price (a moved join can change a
  part's rounded seconds slightly). Done by a Sonnet helper, checked (animate.test.ts: same picture for every part,
  the join in a breath).
- **Then (Paul: "avoid splitting a continuous singing performance whenever the model supports the required
  duration"): one InfiniteTalk request per passage.** Research (WaveSpeed's docs): InfiniteTalk takes up to 10 minutes
  of audio in one request, and inside the call it continues from its own frames with the reference picture as a
  separate identity anchor (MeiGen's sparse-frame design); the WaveSpeed API exposes no way to do that across calls.
  So a group of lines in a row with the same picture is ONE take in ONE request (LIPSYNC_MAX_TAKE_MS and
  LIPSYNC_ONE_REQUEST_MS: InfiniteTalk 600 s). The 8 s split and the parts (each from the picture) stay in the code
  for a model with a short limit. The white-mask diagnosis (chained part 2) is plausible but not confirmed: a
  take:inspect command (part boundary vs the face check's start, frames around the join) is offered, not built.
  LongCat-Video-Avatar (continuation + reference identity) has no hosted API found (open weights, too big for 8 GB).
- Needs the face packages (pnpm audio:setup --face, already installed for Characters); without them the take says
  "face checks not installed".
- Tests: take-qa.test.ts (7: collapse / drift / lost / blip, 8 s split at line boundaries, the check saved, Trim);
  real face.py run in the cloud: a portrait whose face turns into a white patch at 4.0 s is flagged from 4.2 s;
  singer.e2e.ts updated (one request under 10 s; its 2-line block test runs with a 14 s max).

### Fix: the singer missed the first words; the take player shows what the model heard ✅ (to verify on the PC)
Paul's first draft (line 21 "(Oh) There's something about you and me", 26 Nov 2026): "we hear the previous line before
she sings, then she takes a big breath and starts; 'Oh there's something' is not good, the rest is good."
- Cause: the breathing room silenced the voice sent to the model from the LYRIC TIMING: the lead-in (where the end of
  line 20 is still sung) and the pickup "(Oh)", sung just before line 21's timed start, were silenced, so the model
  breathed while singing was heard and never heard "Oh there's something".
- Fix (done by a Sonnet helper, checked): the pauses are now **measured on the vocal that is sent** (50 ms windows,
  35 dB under the piece's own level, at least 0.5 s, 250 ms of voice kept around every sung sound), never from the
  timing; nothing is silenced in the 0.6 s before the first line's start; any error → nothing silenced. Everything
  sung inside the take (a previous line's tail, pickups) reaches the model; it breathes only in real pauses.
  node/singer.ts measureRests / voiceRests (rests measured when the take is made); test/breathing.test.ts.
- **The take player** (▶ in Lyrics Sync → Who sings, Paul: "display the lyrics she's singing, to check what the model
  thinks she should be singing"): under the take, the line being sung now (the next one dimmed) and a strip of the
  take: **blue** where the voice was sent, **grey** where it was silenced (she breathes there), each line's words at
  their time, the playhead. A word on grey was never heard. Browser test singer.e2e.ts (+1).
- **The lips first** (same day, Paul: yes): every singing take's direction now starts with "Clear, precise lip shapes on
  every syllable, in time with the voice", then the line's own expression from the script (emotion and intensity,
  face, body), then the persona's way of singing; clauses that limit the mouth ("lips barely part", "minimal mouth
  movement") are dropped, and on a close-up picture (its name says close-up / portrait) nothing about hands or
  gestures is sent (out of frame). src/persona.ts forSinging, isCloseUpPicture, LIPS_FIRST; node/persona.ts
  singingDirection. Tests: persona.test.ts (+1), performance-script.test.ts (Aiko close-up vs wide).
- Paul's first impression of the draft: "quite convincing", Aiko's face holds, teeth visible, the breath moves her
  chest.

### Lip-sync review, step 2: the de-reverbed vocal ✅ (to verify on the PC; install once)
- **Lips follow** (Lyrics Sync → Who sings, per group) has a third choice: **the stem, de-reverbed**. The echo of the
  vocal removed (UVR DeEcho-DeReverb, local, free), so the model hears crisper syllables. Compare it with "the vocal
  stem" and "the whole song" on the same line with Retake draft.
- The rule exception, agreed with Paul, is written into CLAUDE.md: the copy lives in the song's
  `.studio\lipsync-audio\` (made once per stem content), is sent only to the lip-sync model, the stem itself is never
  changed and the copy never goes into any video or output (also in docs/audio-and-output.md).
- **Install once on the PC:** `pnpm audio:setup --dereverb` (after the AI packages; the pinned versions stay: passed as
  constraints). The model (about 120 MB) downloads on first use into services/audio/models/uvr; the first copy takes
  seconds on the GPU, minutes on the CPU. Without it, a take asking for it fails in plain words before anything is sent
  ("run pnpm audio:setup --dereverb once"); the same without a vocal stem.
- services/audio/app/dereverb.py, scripts/dereverb.mjs, requirements-dereverb.txt (audio-separator 0.48.0), setup.mjs
  --dereverb; packages/video node/dereverb.ts; singer.ts (voice "dereverb", made once before the takes that ask for it).
- Tests: services/audio tests/test_dereverb.py (the dry output picked by name; the stand-in never touches the stem);
  animate.test.ts (+2: the copy made once in .studio\lipsync-audio\, the stem unchanged; no stem → fails, nothing sent);
  browser singer.e2e.ts (Lips follow has the three choices).

### Lip-sync review, step 1: drafts, verdicts, the free nudge, Make final ✅ (to verify on the PC)
Paul, 26 Nov 2026: "run a lip-sync test like my Lyrics Sync works: I visually verify, tweak until the model gets it
right; once validated apply it". Built into Lyrics Sync → Who sings (the Singer), on InfiniteTalk (chosen 17 Nov).
- **Make drafts (480p)** in the Singer bar (and **Retake draft** per group): $0.03/s instead of $0.06, marked **Draft**.
- Each take, with ▶ (with the song): **✓ Approve**, or **Redo…** with quick reasons (lips late / lips early / mouth too
  open / mouth too closed / wrong expression / face drifts / a few words). The bar: "review: N of M approved · K to
  redo · L not made".
- **Nudge −0.1 / +0.1 s** (free: nothing is made again): the take sits that much earlier or later on the song; a take
  in use moves on its lines at once; a final keeps it. Within ±1.5 s.
- **Lips follow**: per group, the vocal stem (default) or the whole song, from its next take on (to compare).
- **The acting direction** goes into InfiniteTalk's prompt automatically after the singing cue: who sings (the
  picture's Who is this, else the song's one character), their persona's singing (soft / high / held), gestures and
  Never, and the line's performance-script emotion, face and body (fresh lines only).
- **Make final** on an approved draft: the existing Draft → Final upscale (Video Upscaler Pro 1080p, $0.04/s) now also
  for singing takes: the final is a singing take of the same lines at the same (nudged) spot and takes the draft's
  place on its lines (the draft stays in Creation). It is placed before it shows as done (no stale "made" on the page).
- Cost for a song with ~77 s of singing: drafts ≈ $2.31, redo half ≈ $1.16, finals ≈ $3.08 (≈ $6.55; before ≈ $6.93
  with 720p retakes).
- node/singer.ts (draftUsd, reviewCounts, setSingingReview, nudgeSingingTake, setSingerVoice, placeSingingTake,
  singingTakeInUse; takes record quality "draft", voice, direction, review, nudge_ms), node/persona.ts
  singingDirection, node/final.ts (singing finals), API singer actions make/retake {draft}, review, nudge, voice, final.
- Tests: animate.test.ts (+5: draft price and prompt, nudge in use, verdicts and counts, Make final in place, voice);
  browser singer.e2e.ts (+8: Make drafts, Lips follow, 480p draft, Redo with reason, nudge, Approve, Make final).
- **Next (step 2, approved):** a de-reverbed vocal as a third "Lips follow" choice (UVR DeEcho-DeReverb, local), with
  the exception written into CLAUDE.md first. OmniHuman later.

### Make with references carries the acting direction ✅ (to verify on the PC)
Paul, 26 Nov 2026: "I can't do it from my app?" Creation → Production → a shot → **Make with references** now sends,
after the shot's description, an **Acting direction**: for each person in the shot their persona (traits, gestures,
movement, gaze, Never) and this line's direction from the performance script (meaning, emotion, action, Laban, face,
body; Sings to / Objective, camera, pace), else the persona's section map. No identity in it (the reference pictures
carry the face and outfit). A stale script line is not used (the card says so).
- On each shot: an **acting direction** tick (on by default; untick to make one take without it and compare in
  Compare) and **Show the prompt sent** (exactly what goes to Seedance, nothing sent; says whether the acting comes
  from the script or the section map) with **Copy performance prompt**. The confirm dialog and the notice say with or
  without. Each take records it (take.acting). Same price per take as before.
- node/persona.ts shotDirection, src/persona.ts actingDirection, node/shot-references.ts referencePrompt(…, direction),
  referencePreview; API pictures actions "references" {acting} and "references-preview".
- Tests: persona.test.ts (acting text: script vs section map, no identity, empty without persona), shot-production
  .test.ts (shot 3: persona in the direction, preview, takes with / without); browser creation-production.e2e.ts.

### Music analysis + Performance script (Part B) ✅ (to verify on the PC; cue table to check by ear)
The chain (Paul, 26 Nov 2026): the app hears the track → Claude reads the lyric's meaning → the persona decides how
this singer shows it → Paul approves → every shot prompt carries that direction. Lip-sync models move the mouth but do
not understand the lyrics: the feeling must come from the start image and the prompt.
- **Music cues** (local, free; services/audio/app/music_cues.py, node/music-cues.ts): per sung line and per
  instrumental gap (a pause of 2 s or more, the intro, the outro): level 1-5, energy trend (rising / falling / steady),
  arrangement density (sparse / medium / full), events (build, drop, breakdown, sudden silence, drums in / out,
  brighter / darker), the vocal-vs-music contrast ("soft vocal over a loud mix", "loud vocal over sparse music") and the
  vocal cues (loud / soft, a held note at the end). **Everything relative to the song's own range** (percentile ranks
  of 0.5 s blocks: Suno masters are heavily compressed), and the **density from the stems** (drums / bass / other
  energy), not the master's loudness. Stems: Demucs htdemucs (the aligner now keeps all four stems in
  workspace\cache\stems\; separated here when missing and the AI packages are installed), else the mix split by
  frequency (the result and the panel say which). The vocal: the Suno stem when it lines up as it is, else Demucs's.
  Cached in <song>\.studio\music-cues.json by the song's content, the vocal and the line timing.
  **`pnpm music:cues "<song title>"`** prints the cue table (time, section, line, level, trend, density, events,
  contrast) to check by ear.
- **Shape**: the music's energy as a band under the song track (data-energy-band), with drops (red), builds (dashed)
  and breakdowns / silences (blue), once the song was listened to.
- **Performance script** (Prepare → Production → Story tools → 5 Performance script; production\script.json;
  src/performance-script.ts, node/performance-script.ts, components/performance-script-panel.tsx):
  - **Copy script request** for **Whole song / Reel range** (the Reel's shot plan) **/ Singing slots only**: the lines
    with section and start time, the instrumental gaps, each one's music cues in a few words ("build → drop at 1:12;
    loud, rising; full; soft vocal over a loud mix"), each cast member's PERSONA and song note, and the rules: physical
    FACS-style direction; **repeats escalate** (each chorus numbered "chorus 1 of 3" / "final chorus", a repeated line
    names its first time: chorus 1 is not the final chorus); use the music cues; duets: who sings each line, and a
    **Reaction** direction for the one sung to (listener shots), through their persona.
  - Claude answers once per song **Sings to** and **Objective**, and per line / gap: singer, meaning, emotion,
    intensity 1-5, **beat change**, **action verb** ("to reassure"), **Laban** quality, **Face** (brows, eyes, cheeks,
    lip corners, jaw), **Body** (breath, hands, gaze, head), reaction, camera and pace.
  - **Paste script** reads it back (tolerant: bold keys, "Line 12", fields joined by "|", "4/5"); keys the song does
    not have and unknown labels are listed, never guessed; a new paste replaces only the entries it brings (the old file
    goes to Replaced files). Each entry is editable and can be marked **checked**.
  - **Stale**: when the lyrics or the line timing change after the paste (matched by the line's words and position: a
    timing move over 1 s, other words, or the words renumbered), the entry is marked stale with the reason and is
    **never** applied; "Still right for this line: use it again" re-attaches it after checking.
  - **Copy shot prompt** now uses the line's direction (meaning, emotion, beat change, action, Laban, face, body,
    camera, pace, Sings to / Objective; the reaction for the one sung to) when the script has a fresh entry for it, else
    the persona's section map, as before. Copy only: no cut, timing or render change (a test compares the render props).
- Nothing to install: librosa is already there. For the stems (better density), the AI packages: `pnpm audio:setup
  --ai` (already installed if Lyrics Sync's automatic alignment works on your PC).
- Tests: services/audio tests/test_music_cues.py (a compressed synthetic song: build, drop at 16 s and breakdown at
  26 s found; percentiles relative); packages/video test/performance-script.test.ts (7: request with cues, personas,
  escalation; parser clean and messy; staleness; direction vs section map; cues cached; scopes; render props
  unchanged); browser: e2e/performance-script.e2e.ts (in pnpm test:e2e).
- **Follow-ups the same day (Paul testing on the PC):**
  - Fix: **Copy shot prompt** said "Tag who is in this clip first" on a tagged clip. The clip's entry in clips.json
    was stored under a differently written name (upper / lower case, or accents encoded differently on Windows /
    macOS); clip names now match regardless of case and Unicode form everywhere (clip-edits.ts clipKey / sameClip;
    done by a Sonnet helper, checked). Test: a song with two characters, the tag stored as "02_RED.mp4".
  - The Persona's long fields **wrap and grow** with the text (no more text cut off at the box's edge).
  - **Sections in Lyrics Sync for every song style** (before: Mini film only), since the Persona's section map and the
    Performance script use them on Reels too.
  - Fix: **Copy script request** showed the OLD sections after they were changed in Lyrics Sync (the cached music
    analysis kept the section names it was made with). The request now always takes the song's current sections and
    words; the analysis is kept (sections do not change the audio measures). Done by a Sonnet helper, checked: its
    regression test fails on the old code.
  - Script panel: **Mark all checked** (stale lines wait for a look) and **Untick all**. "Checked" stays your review
    marker only (Paul, option 1): every fresh line's direction is used in shot prompts, ticked or not.
- **To validate on your songs** (point 2): `pnpm music:cues "<ballad title>"` and `pnpm music:cues "<build/drop song>"`,
  paste both tables in the chat; the limits get tuned on them.

### Persona on character cards (Part A) ✅ (to verify on the PC)
Paul, 26 Nov 2026: "my songs are mostly romantic; each singer needs her own personality and acting style, like a
video-game character profile, so shots show expression, not just a face". Three layers kept apart: Identity (card and
pack, locked), **Persona** (how the character acts and sings, across songs: this step), Performance script (per line,
Part B, next).
- **Persona section** on a character's card (components/persona-section.tsx; src/persona.ts; node/persona.ts):
  Archetype, Personality (3 traits), How she sings (soft lines / high notes / held notes), Signature gestures,
  Movement quality (Laban efforts: float, glide, dab, flick, press, wring, punch, slash), Favourite actions (action
  verbs: "to reassure", "to confess"), Gaze, Emotional range (rest → peak), Camera loves, Never, and the Section map
  (Verse / Pre-chorus / Chorus / Bridge / Final chorus, pre-filled with the defaults). The rule under it: "Describe what
  the face and body physically do (brows, eyes, breath, mouth, hands), not just feelings." Stored in card.json
  `persona`, outside the versions: **editable on a locked card**; each save keeps the text it replaces (History, the
  last 20, Restore); "Last edited" date. It is **never** used for the pack pictures or put in the description (a test
  checks every pack prompt).
- **Copy persona request** (for claude.ai, no API): identity, Notes, looks, the songs the character is in, the
  template and the physical rule. **Paste persona**: Claude's answer read back into the fields (tolerant: bold labels,
  "->" for "→", bullet lists, "Pre chorus"); what it does not recognise is listed; nothing is saved until Use these,
  then Save persona.
- **Per-song note**: Prepare → Production → Cast, one line per character ("Aiko, in this song: more playful");
  production.json `personaNotes`; used in that song's prompts only.
- **Copy character for Claude** now ends with the PERSONA block (after identity and wardrobe).
- **Copy shot prompt** (new) on every Storyboard clip card and on accepted singing slots: identity (description + this
  song's look) + persona (traits, how they sing, gestures, movement, actions, gaze, never) + the line for this part of
  the song (Section map: the clip's pinned line, else its first moment in the Reels shot plan, else its singing slot;
  the song's last chorus = Final chorus; intro / outro = Verse) + the song note + the lyric line + lip-sync framing for
  a sung shot (front or 3/4 medium close-up, mouth unobstructed, steady camera). Who: the clip's cast chips, else the
  song's one character. Copy only: no cut, timing or render changes (a test compares the render props).
- Tests: test\persona.test.ts (6: parser clean and messy, section lines, never in pack prompts, locked card + history,
  shot prompt chorus / verse / final chorus, render props unchanged); browser: characters.e2e.ts (Persona on a locked
  card, Paste persona, History → Restore, Copy character for Claude), clip-notes.e2e.ts (Copy shot prompt).

### Characters tidy-up ✅ (to verify on the PC)
Small urgent step before LatentSync (26 Nov 2026, Paul: "I'm cleaning up all my characters and I'm blocked because
locked cards can't be edited").
- **Edit → new version**: on a locked card, next to its name, and on the Locked badge (click it). It starts a v2 draft
  copied from v1 (texts and pictures; the existing New version, now visible at the top). v1 stays locked and unchanged.
  While v2 is a draft, **every song keeps v1's pictures** (before, a song's shots and Make with references already took
  the draft's close-up). Locking v2 keeps every song that uses the card on v1 and asks: "v2 is locked. These songs use
  v1: … Switch them to v2?" **Switch to v2** / **Keep on v1**. Later, "Songs using <card>" on the card lists each song
  with its version and a "Use v2" button. Stored per song in production\production.json ("versions": card → version;
  node/card-versions.ts). A song uses a card when its Cast lists it or its shot list names it.
- **Rename** (built earlier today): click the name or its pencil; only the display name changes, a duplicate name is
  refused in plain words.
- **Outfit texts**: an outfit that names no clothes shows "Outfit describes a face, not clothes" (on the pack's outfit
  and on each Wardrobe look). **Tidy texts** (draft only, free, local: src\card-text.ts) moves the face, hair, skin,
  makeup and age words from the Outfit and its "Close-ups show / Front shows / Back shows" to Notes; only clothes stay.
  The outfit split now never describes the face (its prompt says so, and face words it keeps anyway are dropped); an
  outfit with no clothes is not split at all. A locked version is left as it was: Edit → new version, then Tidy texts.
  Copy character for Claude also warns about a look whose outfit describes a face.
- **Card thumbnail**: your own reference picture until a version is locked (a half-made pack never stands for the
  card), or a cover you choose ("Use as cover" under any made view; "Use this picture again" to go back); once locked,
  the locked close-up. The picture refreshes as soon as its file changes (remade pack).
- **View tiles**: each face view (close-up, 3/4, side profile, teeth) shows its face score on the tile ("face 0.62";
  "face –" when no face was measured). Long file names: shortened in the middle, whole on hover (earlier today).
- **One pack grid** (same day, Paul: "why is the teeth close-up so small and not next to its peers"): the side profile,
  teeth close-up and full body with face are now tiles in the pack grid, next to the four views, the same size, with
  their light, face score, file name, ✕, "Make …" / "Make it again" and "Use my own picture". Order: Close-up · 3/4 ·
  Side profile · Teeth close-up · Full body front · Full body back · Full body with face. A not-made extra is a dashed
  tile saying what it is for. Still made only when asked (also on a locked card); Lock still needs only the four.
- **Copy character for Claude** (earlier today): description first, then the wardrobe; warnings for empty Notes or
  outfits; only existing reference pictures, then one "Missing: …" line; the closing "Attach …" line.
- **Reel singing target**: the exact part the Reel plays, from its saved shot plan (storyboards\reels-1.json; else
  TikTok's, else Shorts'). Until a Reel's shot plan exists, the old estimate stays and the note says "exact once the
  Reel's shot plan is made".
- **Browser tests brought up to date** (same day; done by a Sonnet helper, checked): Storyboard, Style lock, Videos/Post,
  Pairings, Clip notes, Themes now pass (Textboard passed alone). One was a real bug: the Reels loop ending (↻) was
  missed when an automatic dissolve led into the last shot, so a false "no seamless loop ending" warning could show
  (storyboard.ts storyShots, make.ts loopsSeamlessly now count the dissolve's frames). The others followed deliberate
  app changes (On-screen text switches, the Look viewer's size, the clip card's name field, the header menu).
  Videos/Post: Next 16.4.6 drops Content-Length from the video route's answers (players cope; noted under Known issues).
  Still red in the cloud only: new-song-every-platform (renders need remotion.media, blocked here).
- Tests: test\characters-tidy.test.ts (7); characters.e2e.ts (Locked badge, Edit → new version, outfit warning, Tidy
  texts, thumbnail of a card with a v2 draft).

### Nextgen sprint, step 2: Lip-sync readiness ✅ (to verify on the PC; thresholds to calibrate on your clips)
- Sprint order: 1 Cast Library ✅ → **2 Lip-sync readiness ✅** → next: **LatentSync spike**, then **Take history**, then
  **Consistency Score** (1b sheet generation stays planned).
- **Lip-sync check** (Prepare → Storyboard; local, free): "Check lip sync (all clips)" and "Check lip sync" on each video
  card. The face engine samples about 3 frames a second (face.py `lipsync`: face share of the frame, head turn, a hand
  over the mouth, the mouth region's light, face sharpness, face position); src\lipsync-check.ts judges them with every
  limit in LIPSYNC_LIMITS: ✅ Good / ⚠️ Risky / ❌ Not suitable, plain reasons with the time they start ("side profile
  from 2.1 s", "face too small (4 % of the frame height)") and the **best window** ("best 0.8–4.6 s"). Cached per clip
  by its SHA-256 (.studio\lipsync.json), checked again when the file changes. CPU, about 1-2 s a clip.
- **Singing slots + meter** (src\singing-slots.ts): from the Lyrics Sync sections (else the repetition / `*` hooks):
  chorus entries first, then peaks (long held lines); each slot starts on a sung line's start and ends on a sung line's
  end, about 8 s at most (a longer single line stays whole). Targets are **minimums**: 1/6 of a Reel (from just before
  the first chorus, about 90 s; TikTok / Shorts the same share), 1/3 of the whole song (YouTube, Mini film); never
  padded: "Singing: 9 s / 15 s · 2 slots need a clip". Each slot gets the best ✅ clip whose best window covers it,
  else a ⚠️ one, else the **best partial match** ("covers 4.2 of 6.1 s") with **Split after line N** (a sung-line
  boundary), else "needs a front or 3/4 medium close-up". **Accept** marks the clip in clips.json ("lipsync": slot,
  lines, times; display only), **Ignore** and **Split** go to .studio\singing.json; all read again after a reload.
  The Shape timeline shows the slots as bands on the song track (sky: suggested / accepted, amber: needs a clip).
- **Export performance excerpt** on an accepted slot: performance\<song> · <slot> · line N <first words>\ in the song
  folder (Windows-illegal characters stripped, parts shortened: paths stay well under 260): **vocal.wav** (the song's
  vocal stem as the singing clips use it, its offset applied; else the app's Demucs vocals from cache\stems; else none)
  and **mix.wav** (the song itself), both from 1 s before the first sung word to 1 s after the last, never processed (a
  WAV is copied sample for sample); **slot.txt** and **slot.json** (lyric lines, sung times, excerpt times and
  handles, duration, the clip, **which vocal source**, alignTo = the excerpt's start: a returned clip lines up with
  the song there). **Open folder** next to it.
- Nothing changes cutting, timing or rendering, nothing is generated: the plan cache key ignores the marks, and the
  video's props are identical with checks, an accepted slot and decisions (tested).
- **Calibration on your clips:** `pnpm lipsync:check "D:\path\to\clips"` (8-10 clips, --max 10; --frames prints every
  measured frame) prints the table (clip, verdict, head turn, face size, reasons, best window) and the current limits:
  paste it in the chat, the limits are set by eye before they are locked.
- Tests: lipsync-ready.test.ts (13: front ✅, profile ❌, turning ⚠️ with its window, tiny face ❌, cover / shadow / blur
  / movement; Reel slots on chorus lines and sung-line boundaries, 15 s target, split, shortfall, matching, partial
  match, accept / ignore), lipsync-song.test.ts (5: checks cached, slots, accept / ignore / split saved, the excerpt's
  files and lengths, the same props), lipsync e2e (the whole flow, the Shape bands). The real face engine was run in
  the cloud on test clips made from a sample portrait (a close-up ✅, a wide shot ❌ face too small, a fast pan ❌).
- After pulling: nothing to install (the face checks are already set up). Restart the app.

### Nextgen sprint, step 1: Cast Library ✅ (to verify on the PC)
- Sprint order (Paul, 26 Nov 2026): **1 Cast Library ✅ → 1b sheet generation (WaveSpeed) → 2 Lip-sync readiness →
  Take history → Consistency Score.** Decisions: no rename ("Characters" = the library, "Cast" = a song's list); face
  engine stays YuNet + SFace (commercial-friendly licences; InsightFace's models are non-commercial); SFace scores are
  calibrated on real takes in step 3 before they are relied on.
- The library is the existing **Characters** area (workspace\characters\<name>\card.json + pictures, every song). Remove
  card / Restore are the Card clean-up's (just below: characters\_removed\, the id kept in card.json). New here:
  - **Notes** on each card (look, outfit, vibe, age range: your words; kept on locked cards too).
  - **Copy character for Claude**: a clean character-lock block (name, notes, appearance, each look with its outfit,
    props, which reference pictures exist, locked or draft) on the clipboard. No API call.
    Reordered the same day (Paul): **Look** first (the Notes: face, hair, age range, vibe; then the card's own
    description), then the wardrobe; only the reference pictures that exist, then one "Missing: …" line; it ends
    "Attach the reference picture(s) listed above with this block." Empty Notes or a look without an outfit: copied all
    the same, with a warning on the page ("No description yet; add Notes for better prompts").
- **Rename** (same day, Paul): click a card's name (or its pencil), type, Enter (Esc cancels). Only the display name
  changes: id and folder stay, so cast chips, songs' Cast lists, face prints, pictures' "Who is this" and the Wardrobe
  choice keep working; **every song's shot list** (who is in each shot, its place, the look per person: stored by
  name) is updated with the new name, and the page says how many shots. Another card of the same kind with that name:
  refused, in plain words. The copy block and every screen use the new name at once (library.ts renameCard).
- **Long file names on the view tiles** (same day, Paul): an own picture's long name (e.g. Midjourney's
  "lifelyrics_cinematic_…_5813efa3_1.png") is shortened in the middle, keeping its start and end, so it no longer runs
  over the next tile's label and score; hover it to see the whole name. Same on the look tiles and the teeth row.
- **Reference check:** a character's reference picture with a second face at least a quarter the main one's size is
  now "Not suitable: More than one face …" (actions.ts strictFaces; reference pictures only, never clips or shots).
- **Face prints** (characters\face-prints.ts, face.json in the card folder): one SFace embedding (128 numbers) per face
  reference (reference picture, close-up, 3/4 face of the version in use) with the engine (YuNet 2023mar + SFace
  2021dec, version 1) and each picture's SHA-256: redone when a picture changes (after a check, a pack / remake, own
  pictures). New face-engine command "embed" (services\audio\app\face.py), tested on a real portrait in the cloud.
- **Cast chips on the Storyboard** (Prepare → Storyboard, the song's own clips): "+ cast" tags a character of the
  library; saved by **card id** in the song's clips.json ("cast": [ids]); a renamed character keeps its tags; a
  removed one shows greyed "(removed)" until restored (its id is read from characters\_removed\). **Display only**: the
  plan cache key ignores them, the video's props are identical with or without tags (tested).
- Tests: cast-library.test.ts (prints, rule, notes, block, tags across two songs, removed greyed and restored, same
  props), characters e2e (notes, copy), clip-notes e2e (3 tags, reload, removed greyed, restored, another song).
  Known: clip-notes e2e "the card shows no file name" is stale (the name field shows the file name until a short name
  is given), not from this step.
- Merged on top of 18 commits another session pushed meanwhile (Card clean-up's Remove card replaced this step's own).
- After pulling: nothing new to install (the face checks were set up with pnpm audio:setup --face). Restart the app.

### Card clean-up: ✕ on a picture, Replace picture, Remove card; own pictures for the extra views ✅ (to verify on the PC)
- Paul: "why can't I delete an old picture" / "I need a delete option". Nothing is ever deleted: each one is kept with
  a Restore (node/characters/cleanup.ts).
- ✕ on a pack picture (and Remove on an extra view): out of the card, kept in `v<n>\_aside\`; "Put aside (N)" under
  the pack with Restore (a picture now in that place is put aside in its turn). A locked version keeps its pack; its
  extra views can still change.
- Replace picture (draft): a new picture for the card, checked at once; the old one kept in `<card>\_replaced\<time>\`,
  "Earlier pictures" with Restore.
- Remove card (top right of a card): the folder moves to `characters\_removed\<name> <time>\` (or scenes); "Removed
  cards" on the Characters page with Restore (same id; refused while the name is taken).
- Side profile, full body with face and teeth close-up take "Use my own picture"; Add my pack takes up to 7 and puts
  "side profile", "full body with face", "teeth" pictures there by name (Paul's five Aiko views now go in one go).
  A picture with no place left gets a clear message, shown next to Add my pack (it was at the top, out of sight).
- Pack pictures are shown whole (full body no longer loses its feet in the 3:4 tile).
- Tests: characters-cleanup.test.ts (5), characters-own; characters e2e (+6 checks).

### Fix: pictures stay on their shot cards ✅ (to verify on the PC)
- Paul: "my pictures have stopped being saved at each card". From his song's files: (1) a picture dropped on a shot that
  was already in Creation (same bytes) was skipped as "already on the board" and never tied to the shot; (2) shots 4 and
  6-11 were filled, but their pictures had no "slot", so the cards looked empty.
- Now: a dropped picture already in Creation goes on that shot ("<name> was already in Creation: it is now on shot N";
  shot-production.ts placeDropped). A picture with no shot of its own sits on the shot its clip (or one of its takes)
  fills (animate.ts effectiveSlot; nothing written). ✕ on a shot stores slot "" so it stays loose.
- Tests: shot-production.test.ts "pictures and shots (25 Nov 2026)"; creation-production and pictures e2e.

## Nextgen sprint, step 2: Lip-sync readiness ✅ (to verify on the PC; thresholds to calibrate on your clips)
- Sprint order: 1 Cast Library ✅ → **2 Lip-sync readiness ✅** → next: **LatentSync spike**, then **Take history**, then
  **Consistency Score** (1b sheet generation stays planned).
- **Lip-sync check** (Prepare → Storyboard; local, free): "Check lip sync (all clips)" and "Check lip sync" on each video
  card. The face engine samples about 3 frames a second (face.py `lipsync`: face share of the frame, head turn, a hand
  over the mouth, the mouth region's light, face sharpness, face position); src\lipsync-check.ts judges them with every
  limit in LIPSYNC_LIMITS: ✅ Good / ⚠️ Risky / ❌ Not suitable, plain reasons with the time they start ("side profile
  from 2.1 s", "face too small (4 % of the frame height)") and the **best window** ("best 0.8–4.6 s"). Cached per clip
  by its SHA-256 (.studio\lipsync.json), checked again when the file changes. CPU, about 1-2 s a clip.
- **Singing slots + meter** (src\singing-slots.ts): from the Lyrics Sync sections (else the repetition / `*` hooks):
  chorus entries first, then peaks (long held lines); each slot starts on a sung line's start and ends on a sung line's
  end, about 8 s at most (a longer single line stays whole). Targets are **minimums**: 1/6 of a Reel (from just before
  the first chorus, about 90 s; TikTok / Shorts the same share), 1/3 of the whole song (YouTube, Mini film); never
  padded: "Singing: 9 s / 15 s · 2 slots need a clip". Each slot gets the best ✅ clip whose best window covers it,
  else a ⚠️ one, else the **best partial match** ("covers 4.2 of 6.1 s") with **Split after line N** (a sung-line
  boundary), else "needs a front or 3/4 medium close-up". **Accept** marks the clip in clips.json ("lipsync": slot,
  lines, times; display only), **Ignore** and **Split** go to .studio\singing.json; all read again after a reload.
  The Shape timeline shows the slots as bands on the song track (sky: suggested / accepted, amber: needs a clip).
- **Export performance excerpt** on an accepted slot: performance\<song> · <slot> · line N <first words>\ in the song
  folder (Windows-illegal characters stripped, parts shortened: paths stay well under 260): **vocal.wav** (the song's
  vocal stem as the singing clips use it, its offset applied; else the app's Demucs vocals from cache\stems; else none)
  and **mix.wav** (the song itself), both from 1 s before the first sung word to 1 s after the last, never processed (a
  WAV is copied sample for sample); **slot.txt** and **slot.json** (lyric lines, sung times, excerpt times and
  handles, duration, the clip, **which vocal source**, alignTo = the excerpt's start: a returned clip lines up with
  the song there). **Open folder** next to it.
- Nothing changes cutting, timing or rendering, nothing is generated: the plan cache key ignores the marks, and the
  video's props are identical with checks, an accepted slot and decisions (tested).
- **Calibration on your clips:** `pnpm lipsync:check "D:\path\to\clips"` (8-10 clips, --max 10; --frames prints every
  measured frame) prints the table (clip, verdict, head turn, face size, reasons, best window) and the current limits:
  paste it in the chat, the limits are set by eye before they are locked.
- Tests: lipsync-ready.test.ts (13: front ✅, profile ❌, turning ⚠️ with its window, tiny face ❌, cover / shadow / blur
  / movement; Reel slots on chorus lines and sung-line boundaries, 15 s target, split, shortfall, matching, partial
  match, accept / ignore), lipsync-song.test.ts (5: checks cached, slots, accept / ignore / split saved, the excerpt's
  files and lengths, the same props), lipsync e2e (the whole flow, the Shape bands). The real face engine was run in
  the cloud on test clips made from a sample portrait (a close-up ✅, a wide shot ❌ face too small, a fast pan ❌).
- After pulling: nothing to install (the face checks are already set up). Restart the app.

### Nextgen sprint, step 1: Cast Library ✅ (to verify on the PC)
- Sprint order (Paul, 26 Nov 2026): **1 Cast Library ✅ → 1b sheet generation (WaveSpeed) → 2 Lip-sync readiness →
  Take history → Consistency Score.** Decisions: no rename ("Characters" = the library, "Cast" = a song's list); face
  engine stays YuNet + SFace (commercial-friendly licences; InsightFace's models are non-commercial); SFace scores are
  calibrated on real takes in step 3 before they are relied on.
- The library is the existing **Characters** area (workspace\characters\<name>\card.json + pictures, every song). Remove
  card / Restore are the Card clean-up's (just below: characters\_removed\, the id kept in card.json). New here:
  - **Notes** on each card (look, outfit, vibe, age range: your words; kept on locked cards too).
  - **Copy character for Claude**: a clean character-lock block (name, notes, appearance, each look with its outfit,
    props, which reference pictures exist, locked or draft) on the clipboard. No API call.
    Reordered the same day (Paul): **Look** first (the Notes: face, hair, age range, vibe; then the card's own
    description), then the wardrobe; only the reference pictures that exist, then one "Missing: …" line; it ends
    "Attach the reference picture(s) listed above with this block." Empty Notes or a look without an outfit: copied all
    the same, with a warning on the page ("No description yet; add Notes for better prompts").
- **Rename** (same day, Paul): click a card's name (or its pencil), type, Enter (Esc cancels). Only the display name
  changes: id and folder stay, so cast chips, songs' Cast lists, face prints, pictures' "Who is this" and the Wardrobe
  choice keep working; **every song's shot list** (who is in each shot, its place, the look per person: stored by
  name) is updated with the new name, and the page says how many shots. Another card of the same kind with that name:
  refused, in plain words. The copy block and every screen use the new name at once (library.ts renameCard).
- **Long file names on the view tiles** (same day, Paul): an own picture's long name (e.g. Midjourney's
  "lifelyrics_cinematic_…_5813efa3_1.png") is shortened in the middle, keeping its start and end, so it no longer runs
  over the next tile's label and score; hover it to see the whole name. Same on the look tiles and the teeth row.
- **Reference check:** a character's reference picture with a second face at least a quarter the main one's size is
  now "Not suitable: More than one face …" (actions.ts strictFaces; reference pictures only, never clips or shots).
- **Face prints** (characters\face-prints.ts, face.json in the card folder): one SFace embedding (128 numbers) per face
  reference (reference picture, close-up, 3/4 face of the version in use) with the engine (YuNet 2023mar + SFace
  2021dec, version 1) and each picture's SHA-256: redone when a picture changes (after a check, a pack / remake, own
  pictures). New face-engine command "embed" (services\audio\app\face.py), tested on a real portrait in the cloud.
- **Cast chips on the Storyboard** (Prepare → Storyboard, the song's own clips): "+ cast" tags a character of the
  library; saved by **card id** in the song's clips.json ("cast": [ids]); a renamed character keeps its tags; a
  removed one shows greyed "(removed)" until restored (its id is read from characters\_removed\). **Display only**: the
  plan cache key ignores them, the video's props are identical with or without tags (tested).
- Tests: cast-library.test.ts (prints, rule, notes, block, tags across two songs, removed greyed and restored, same
  props), characters e2e (notes, copy), clip-notes e2e (3 tags, reload, removed greyed, restored, another song).
  Known: clip-notes e2e "the card shows no file name" is stale (the name field shows the file name until a short name
  is given), not from this step.
- Merged on top of 18 commits another session pushed meanwhile (Card clean-up's Remove card replaced this step's own).
- After pulling: nothing new to install (the face checks were set up with pnpm audio:setup --face). Restart the app.

### Card clean-up: ✕ on a picture, Replace picture, Remove card; own pictures for the extra views ✅ (to verify on the PC)
- Paul: "why can't I delete an old picture" / "I need a delete option". Nothing is ever deleted: each one is kept with
  a Restore (node/characters/cleanup.ts).
- ✕ on a pack picture (and Remove on an extra view): out of the card, kept in `v<n>\_aside\`; "Put aside (N)" under
  the pack with Restore (a picture now in that place is put aside in its turn). A locked version keeps its pack; its
  extra views can still change.
- Replace picture (draft): a new picture for the card, checked at once; the old one kept in `<card>\_replaced\<time>\`,
  "Earlier pictures" with Restore.
- Remove card (top right of a card): the folder moves to `characters\_removed\<name> <time>\` (or scenes); "Removed
  cards" on the Characters page with Restore (same id; refused while the name is taken).
- Side profile, full body with face and teeth close-up take "Use my own picture"; Add my pack takes up to 7 and puts
  "side profile", "full body with face", "teeth" pictures there by name (Paul's five Aiko views now go in one go).
  A picture with no place left gets a clear message, shown next to Add my pack (it was at the top, out of sight).
- Pack pictures are shown whole (full body no longer loses its feet in the 3:4 tile).
- Tests: characters-cleanup.test.ts (5), characters-own; characters e2e (+6 checks).

### Fix: pictures stay on their shot cards ✅ (to verify on the PC)
- Paul: "my pictures have stopped being saved at each card". From his song's files: (1) a picture dropped on a shot that
  was already in Creation (same bytes) was skipped as "already on the board" and never tied to the shot; (2) shots 4 and
  6-11 were filled, but their pictures had no "slot", so the cards looked empty.
- Now: a dropped picture already in Creation goes on that shot ("<name> was already in Creation: it is now on shot N";
  shot-production.ts placeDropped). A picture with no shot of its own sits on the shot its clip (or one of its takes)
  fills (animate.ts effectiveSlot; nothing written). ✕ on a shot stores slot "" so it stays loose.
- Tests: shot-production.test.ts "pictures and shots (25 Nov 2026)"; creation-production and pictures e2e.

### ♥ Favourites in Creation and Compare ✅ (to verify on the PC)
- Paul: "a little Favourite icon on top of any clip in the Creation so that when I'm comparing or reviewing I can easily
  spot my favs on/off". A ♡ on every picture (top right, beside ✕) and every finished take in Creation, and on every
  Compare tile; click = pink ♥, click again = off. Saved in pictures.json ("fav" on the picture or the take).
- "Favourites only (N)" switches: in Compare (just the favourites play side by side; Show all) and above the Creation
  shots (only pictures with a favourite, and only their favourite takes). Clean up never puts a favourite take aside.
- Code: animate.ts setFavourite, Take.fav / PictureRecord.fav / PictureView.fav; pictures route action "fav";
  pictures-board.tsx FavButton. Tests: animate.test.ts (favourites), creation-production e2e (Compare + Creation).

### Fix: a song opens where you left it, not on an empty Review ✅ (to verify on the PC)
- Before: any finished run opened the song on 4 Review, even when all its videos were discarded ("Something About You":
  Reels 0, "No video to show with these filters"), and Review remembered one platform for every song.
- Now: without ?tab= in the link, the song opens on the tab last used for THAT song (cookie ls-tab-<song id>, read on the
  server, so no flash). A first visit opens Review only when the song has a kept video; otherwise the Prepare to-do, else
  Make. Review opens on a platform that has videos (remembered per song); a platform you click still shows, even empty.
- Code: apps/studio/src/lib/opening-tab.ts (chooseOpeningTab, chooseReviewPlatform); test packages/video/test/opening-tab.test.ts;
  e2e song-stages (opens again on Make) and videos-post updated.

### Breathing room in singing clips; Copy the Gemini prompt; tags on every Compare tile ✅ (to verify on the PC)
- Breathing room (realism plan): the voice SENT to the lip-sync model is quiet outside the take's own sung lines (lead-in,
  gaps of 0.5 s or more between its lines, the tail), with 120 ms fades; the song and the video's sound are never touched.
  The singing prompt adds "Between sung lines the mouth closes and the singer takes a natural breath". Each new take
  records its rests (Take.rests); older takes are sent as before. singer.ts singingRests / restGain / cutVoice.
- Copy the Gemini prompt (Characters: next to Add my pack, and on each Wardrobe look): the app's own words per view
  (outdoors in soft daylight, natural skin, neck-cropped body views), numbered, for the packs Paul makes in Gemini.
- Compare: a video dropped on the shot that is a copy of a take (the draft test's "BridetestUpscale draft upscaled
  pro.mp4" …) shows that take's tag; any other video or picture says "Your video · <source>" / "Picture · <source>".
- Tests: test/breathing.test.ts; creation-production, singer, characters e2e.

### Readable take tags in Compare and Creation ✅ (to verify on the PC)
- Paul (25 Nov 2026): "how do I distinguish which take and run was it?" … "add timestamp".
- Every take gets one short tag, written by the app (take-facts.ts takeTag): its name (Paul's own name or the draft
  test's label first), what made it, its feeling, its cost and when: "Take 3 · Draft 480p · joy · $0.54 · 25 Nov, 11:06",
  "Take 4 · final of 3 · 1080p · $0.20 · …", "Take 5 · Jennifer's face · $1.62 · …", "singing, lines 9-11 · 480p".
- Compare shows it in full under each video (data-compare-tag), the picture's name smaller below; Creation's take row
  shows what made it (data-take-source) above its facts. Hover: service and model, facts, Film look, Feel, pictures sent.
- Tests: test/take-tag.test.ts; creation-production, pictures and singer e2e.

### Character sheet: side profile, full body with face, one picture of the views ✅ (to verify on the PC)
- Paul (25 Nov 2026, from the tutorial's worksheet: "several shots in one character picture"; "characters only").
- Characters → a character card gets two more extra views next to the teeth close-up, each one picture made from the
  card on its model (Gemini on Paul's key), outdoors in soft daylight like every view, also on a locked card:
  **Side profile** (a true side view) and **Full body with face** (head to toe, not cropped at the neck). Their face
  check only informs ("judge by eye"); they are never made again for it.
- **Character sheet**: the card's views side by side in one clean picture (close-up, side profile, 3/4, full body;
  the neck-cropped front until the full body with face is made), made on the PC with FFmpeg (free), v<n>\character_sheet.png,
  with **Save** (for Midjourney or Higgsfield). The contact sheet with scores stays as it was.
- Make with references: the face sheet now includes the side profile when it is made.
- Tests: characters-cards.test.ts (views, check, sheet), characters.e2e.ts (make both, the sheet, Save).
- Creation: **Who is this** on each picture (Who: nobody / one of the characters with a close-up). With a character,
  Animate sends the picture AND that character's face sheet (close-up, side profile, 3/4, teeth) to Seedance 2.5
  reference-to-video: "@Image 1 is the picture to bring to life … @Image 2 is Jennifer's face reference sheet … never
  change the clothes", then the usual prompt (realism rules, Feeling, Film look, mood). The model line shows "Seedance 2.5 ·
  with Jennifer's face" and the cost uses its price (about $1.62 for 5 s; no Draft for this route yet). Nobody: as before.
  picture-character.ts; pictures.json "who" (the card id); test/picture-character.test.ts.

### Feeling per section (realism plan step 3) ✅ (to verify on the PC)
- Lyrics Sync (Mini film songs): each section row gets **Feeling**: none, tender, longing, hope, joy, pride, defiance,
  grief, calm, or your own word. Saved with the sections in song.json; the chips show it.
- Prepare → Creation: each picture gets the same **Feeling** choice above its mood words (Paul, 25 Nov 2026: "what about
  my workflow"): loose Midjourney pictures get a feeling too. On a shot it shows its section's until you choose another.
- The app turns the word into small true-to-life face changes (eyes, brows, breath, chin), sent after the realism rules
  with every Animate take (the picture's own feeling, else its shot's section) and singing clip (its lines' section). A
  singing run that crosses into a section with another feeling turns halfway ("starts longing, then turns to hope").
- Each take records `feeling` / `feelingTo` and shows it in its facts ("5 s · longing → hope · about $0.54"); a later
  change remakes nothing; "none" sends exactly what was sent before.
- Tests: packages/video/test/feelings.test.ts (10), sections.e2e.ts and pictures.e2e.ts (feeling checks).
- Next (when Paul says): step 4, Scenes with automatic continuity references.

### Draft takes and Make final ✅ (to verify on the PC)
- Paul's draft test (25 Nov 2026, BridetestUpscale.png): the draft upscaled with Video Upscaler Pro was "very close" to a
  full-quality take, and sharper in the face and lace, at $0.74 instead of $1.62 for 5 s. Paul picked it.
- Creation's model list gets "WaveSpeed · Draft (cheap preview)": Seedance 2.5 Flash at 480p, $0.108 a second (about
  $0.54 for 5 s), with the same prompt as every take (realism rules, Film look, mood). Paul's saved default is unchanged.
- A finished Draft take shows **Make final · about $0.20**: the take's own file goes to Video Upscaler Pro at 1080p
  ($0.04 a second, at least 3 s). WaveSpeed's Seedance has no seed, so a re-run would move differently; the upscale
  keeps exactly the take Paul chose. The final is its own take ("Take N final", finalOf = the draft's number; the draft
  gets final = its number). The draft stays. One final per draft; a failed one can be made again; an interrupted one
  has Get result (free).
- Code: src/node/final.ts (new; startFinal, runFinal, finalUsd), animate.ts (Quality "draft", Model.resolution,
  waveSpeedTransport resolution, Take.finalOf / final), /api/songs/<id>/pictures action "final" (resume → runFinal),
  pictures-board.tsx (Make final button, data-take-final). In the stand-in mode the draft itself stands in for the final.
- Tests: vitest final (4: draft price and 480p, final filed once per draft, refused upscale, price). Studio build passes.

### Draft test: is an upscaled cheap draft good enough? ✅ (Paul to run on the PC, about $2.40)
- Paul (25 Nov 2026) approved spending about $3 to decide how "Draft, then Make final" should work. WaveSpeed's
  Seedance pages (read 25 Nov) have no seed, so a full-quality re-run never matches a draft: Make final can only be an
  upscale of the draft. Video Upscaler costs $0.005/s at 1080p, Video Upscaler Pro $0.04/s.
- `pnpm draft-test "<song>" "<picture>" [--yes]` (scripts/draft-test.ts, src/node/draft-test.ts): without --yes it only
  lists the four takes and their cost. With --yes, one picture becomes four takes in Creation, each with the normal
  Animate prompt (realism rules, Film look, mood): "Draft" (Seedance 2.5 Flash 480p, 5 s, $0.54), "Draft upscaled"
  (Video Upscaler 1080p, $0.03), "Draft upscaled Pro" (Video Upscaler Pro 1080p, $0.20), "Full quality" (Seedance 2.5
  720p, $1.62). Each request is sent once; a refused draft sends no upscale.
- Tests: vitest draft-test (3, a stand-in WaveSpeed, no network).
- Next: Paul compares the four; then build Draft, then Make final with the winning upscaler.

## What works
- `pnpm install`, `pnpm dev`, `pnpm test`, `pnpm typecheck`, `pnpm --filter @lyric/studio build`.
- `pnpm db:show` / `db:setup` / `db:migrate` / `db:seed`.
- `pnpm analyze <file>` (also `--click`, `--downbeat-offset`), `POST /analyze`, `pnpm test:audio`.
- `pnpm cuts <file> --section a-b`.
- `pnpm tap`, `pnpm render:test`, http://localhost:3000/preview.
- `pnpm make --platforms reels,tiktok,shorts,youtube` (or `all`), `--allow-fill`, photos in collections,
  YouTube cover / stills / clips layouts, thumbnails, publish.txt, .srt captions, Spotify Canvas loops, lyric effects (`--line-effect`, `--hook-effect`, `pnpm effects:preview`).
- `pnpm make` (verified on the Windows PC: 6 videos, all QA PASS, 444 s with --parallel 1; after 5d.1
  with the defaults: all 6 PASS, no memory errors, one at a time with a 2 GB clip cache, 469 s), `pnpm rerender`.
- `pnpm lrc:shift`, `pnpm lrc:hook`, `pnpm fonts`.
- `pnpm make "workspace\songs\<artist>\<title>"` (a song folder), `pnpm songs:migrate` (dry run / `--apply` / `--undo`).
- `pnpm audio:setup --ai`, `pnpm align` (GPU path to be verified on the Windows PC).
- http://localhost:3000 (Home / Studio / Library) and http://127.0.0.1:8001/health.

## Backlog (not scheduled yet)
- **MV Generator: "Silence pauses" per take** (Paul, 28 Nov 2026: keep the voice as it is for now; "if I later see the
  mouth moving between lines, add an option Silence pauses per take, off by default"). Only if his real takes show it.
- Characters, outfit split: hairstyle always to "Close-ups show" (and "Back shows" when visible from behind), earrings only to "Close-ups show" (seen on Bride No 1, 18 Nov 2026; Paul corrects by hand for now).
- **A shot ends where your trimmed clip ends** (2 Nov 2026): when a clip you trimmed in Edit clip is shorter than its shot, move the cut earlier to the last bar (else beat) the clip covers, the next shot starting earlier; needs the cut plan to know the clips (today cuts are fixed first).
- **Delete a song (cleanup; asked 30 Oct, after the freeze)**: the song card's ⋯ menu -> Delete (asks first), exactly like Collections (the user, 30 Oct):
  like Collections: the folder moves to songs\_removed\<title> (removed <date>), never deleted; its database
  rows hidden; "Removed songs" with Restore; not while it renders.
- **Colour grading (plan approved, not built yet)**: a look per brand -> collection (look.json) -> song
  (white balance, contrast, saturation, black level, warmth, optional vignette; presets warm cinematic,
  cool night, soft pastel, natural, film fade; optional .cube LUT); shot matching first (brightness and
  white balance per clip, a capped gentle correction toward the collection average); graded once per
  clip in the clip cache (clip + look + strength); readability rules applied after grading; Style tab
  on/off, preset, strength, before/after frames; QA "Shot colour" naming the clip; never the audio.
  **Default strength 40%** (the user's clips already have a strong look: matching matters more than
  restyling). Tests: matching on clips with different white balance/exposure, cache reuse, strength, QA.
- **Proposed Step 5j.1 — Lyric readability on bright clips** (reported on the wedding collection: the
  waiting next line and the pink karaoke highlight get lost on white / cream footage). Idea:
  - measure the brightness behind the lyric area per shot (FFmpeg on the prepared clip frames, cached
    like the posters) and pass it in the props, so preview and render stay identical;
  - when it is bright, automatically add a soft text shadow and/or a subtle scrim (a soft dark gradient
    behind the lyric band), faded in and out with the shot, never a hard box; strength per brand.json
    (e.g. `readability: { auto: true, shadow, scrim }`), overridable per platform and per run;
  - the karaoke highlight and the next line get extra contrast (a darker outline or a deeper accent tint)
    on bright shots;
  - QA "Lyric contrast": WARN naming the shot / line when the contrast between text and background stays
    too low (WCAG-style ratio on sampled frames), also for the waiting next line and the highlighted word;
  - tests: brightness measurement, the on/off decision with hysteresis (no flicker between shots), QA.
  - D1 (from the review): test on real wedding footage (white dresses, skin tones, soft focus), not only
    on synthetic frames.
  - Open questions: shadow vs scrim as the default; how strong the scrim may get before it looks like a
    box; one decision per shot or per line.
- **Proposed Step 7.1 — EP film for YouTube (16:9)** (D2): the songs of an EP (song.json `ep`) in a set
  order become one video. Intro card (EP title, artist, EP cover, written like a short letter from the
  artist); each song with its own stored alignment, lyrics, effects and layout plus a title card;
  transitions crossfade or a short silence (recipe choice), never a hard cut; audio levels matched;
  publish.txt with YouTube chapters (00:00 Intro + one per song, exact times), tracklist, EP thumbnail;
  one .srt / .lrc for the whole video with the right offsets; songs with low-confidence lines or missing
  clips flagged before rendering. Later the same as a vertical Reel EP film.
  Open questions: where the EP's order, intro text and cover live (an `eps\<name>\ep.json`?); loudness
  target (e.g. -14 LUFS for YouTube); length of the title cards; one render or songs rendered separately
  and joined (faster re-renders).
- **Proposed Step 7.2 — Song notes** (D3): notes.txt per song (1–2 sentences by the artist, in the
  song's language), editable in the Assets tab. In the EP film shown during the instrumental intro (or on
  the title card when the intro is too short), reading-speed timing (~3 words/s, at least 4 s), soft fade,
  brand fonts; also under each chapter in publish.txt. Note text is never generated automatically.
  Open questions: also in single-song YouTube videos?; position on screen (above the lyrics band?).
- **Proposed Step 7.3 — Line annotations** (D4): annotations.txt (line number + a short artist note),
  shown only in an "annotated" render, during the next instrumental gap after that line, never over sung
  lyrics; pnpm make can render a "clean" and an "annotated" version of the same run.
  Open questions: what happens when a gap is too short (skip with a warning, or the next gap?); line
  numbers vs the line's text as the key (numbers move when lyrics.txt changes).
- **Proposed Step 5g.5 — Full song as a Reel** (D5): confirm `--section full` works for Reels (a 4:01
  song) and passes QA (length vs the preset's target, the seamless-loop ending, file size / bitrate).
  Open question: should Reels allow a full song at all, or only with a confirmation?
- **Effects page**: a gallery of all lyric effects (later also ambient effects and loop scenes) with
  animated previews rendered on a line of the selected song (cached), an intensity selector, "set as
  default for <artist>" for verses and hooks (writes brand.json), effect descriptions and which
  platforms use each effect.
- **Effects Builder** (decided: when scheduled it goes straight to "v2"): a keyframe timeline with
  per-property keyframes, custom easing curves, word / letter targeting (incl. emphasis, odd / even,
  random), entrance / hold / exit phases, 3D tilt, masks / reveals, seeded randomness and beat
  reactivity; it saves versioned, data-only presets to the effects library. Not scheduled yet.

## Known issues
- Video files (Review → Videos) are sent without a Content-Length since Next 16.4.6 (it strips the header; ranges and
  Accept-Ranges still work, players cope). Pin Next 16.4.3 or serve media another way if a player ever needs the length.
- **Two stale browser tests (found 22 Nov 2026, not caused by the latest steps):** themes.e2e expects the top menu
  "Library · Themes · Collections · Releases" (Characters was added since); style-lock.e2e looks for
  [data-edit='titleOpening-default'], a row the Look panel no longer shows. Update both tests in a bug-fix pass.
- **`next build` stops after compiling** with a "SecurityFatalError". The studio's Next.js version (16.4.3) has a
  known vulnerability, so the build stops to recommend an upgrade. The build files are complete, so the studio runs.
  Upgrading Next.js is its own step, to agree with Paul (found 18 Nov 2026, during C1).
- **Already there before C1** (to fix in a bug-fix pass):
  - `tsc` in apps/studio reports `Cannot find name 'LayoutProps'` (layout.tsx).
  - `pnpm --filter @lyric/studio lint` reports 7 errors in files C1 did not touch.
- **Next bug-fix round (noted 30 Oct):** (1) the song page header chips still use the old colours (green "Standard 0",
  orange "Reels !"): show the Library card's chips (grey —, amber to review, green approved, red failed / stopped,
  Standard only when made); (2) old Tasks entries say "2 PASS" (messages written before the wording fix) and two
  old stopped runs have no Resume button; (3) lint: 3 errors in song-view.tsx / storyboard-tab.tsx (setState in an
  effect, a hook in a callback), already there before 30 Oct.
- Fixed (31 Oct): Make forgot the ticked platforms (e.g. YouTube) after a trip to Prepare and back. The Generate tab
  now stays loaded (hidden) while you are on the song page, so every choice in it survives; checked in song-stages e2e.
- Fixed: Videos tab polish. The platform heading shows the verdict of its videos ("All 3 ready to post" /
  "1 of 3 could be better" / "2 of 3 not ready"; nothing for one video) instead of the old WARN / PASS badge
  (interrupted / failed keep their own badge with Resume; Compare's QA row is now "Verdict"). Platform groups
  and runs without a finished video are hidden, with "Show N empty runs" (remembered in the browser; nothing
  deleted, Tasks > Resume unchanged). "1 differs from the recipe now". Old runs show the same verdict badge
  (assessment is computed from v<N>.qa.txt + manifest; checked with a manifest without settings / props).
  Fast clicks on Discard / Approve / Restore / favourite: marks are applied at once, sent one after the other
  in click order, the page is refreshed once after the last one, and a refresh can no longer undo a click;
  a failed save only drops that video's change and says so. New: click a tile's picture to watch it with
  sound (player dialog with Approve / Discard / Post); the Post dialog (now titled "Post Reels v1", so it is
  not mistaken for the "Ready to post" verdict) shows the video with controls at the top.
- Fixed: YouTube cover layout, lines near the end jumped to the top ("These Empty Roads", lines 35-37). The
  fixed 20 s end-screen window put any line reaching into it in the top band. Now the app chooses the
  window (from 0.5 s after the last lyric line has left, 5-20 s long, props endScreen.seconds); lines move
  only when the singing reaches into the last 5 s, and then the lyric area glides to the band instead of
  jumping. publish.txt gets "End screen: the last N s (from m:ss)" ({{endScreen}}, or an "== End screen =="
  note after the tags for older templates). Older manifests (no endScreen.seconds) render as before.
- TikTok (target 25 s) ended at 31.6 s like Reels on the user's song (most likely no bar inside a gap
  between lines). Since 5g.2 TikTok and Shorts may end on any beat, which should fix it.
- Full-song YouTube videos render slowly in the cloud check (cover layout ~1.5 s per second of video on
  4 threads); expect a few minutes for a 4-minute song on the PC.
- `pnpm make`: cinematic bars on every other variation together with Simple/Bold alternating means
  bars always come with Bold (v2, v4, v6). Easy to change if you want other pairs.
- `pnpm rerender` renders the stored props with the current composition; after a Lyric Studio update
  that changes the composition, the video can differ (a note with both git versions is printed).
- QA "frozen frames" also flags a clip that is truly still (e.g. a static shot) for 1 s or more.
- `pnpm cuts` does not read lyrics yet (`--rate off` / hold are available in render:test via the LRC).
- Only the Simple and Bold styles are implemented (any font can be used with them via --font).
- Hook lines change font only (same size, colour and animation).
- `pnpm tap` real playback and keys can only be tested on the PC (logic is tested with a simulated
  keyboard and clock); the cloud machine has no sound card.
- The preview shows Remotion's license note in the browser console (free for individuals).
- After `git pull`, run `pnpm db:setup` (or `pnpm dev`) before `pnpm analyze` so the new
  `downbeat_offset` column exists; otherwise `pnpm analyze` notes it and ignores project settings.
- Real sung vocals: verified on one song (the user's). Lines can still latch onto the wrong part of
  the vocal track when confidence is low; `--hint` with taps fixes that, and confidence < 0.7 is the
  signal to check.
- "Port 3000" render problem: reported by the user, but no details of it reached this session and it
  did not reproduce here (rendering works while `pnpm dev` holds port 3000). As a safeguard,
  Remotion's internal server now uses a free port chosen by the system instead of searching from
  3000. If it happens again, note the exact error message.
- The cloud session cannot download the AI models (network policy), so `pnpm align` is tested in the
  "AI alignment" GitHub workflow instead.
- Downbeats assume 4/4. When the kick is equally strong on beats 1 and 3 (and nothing else
  marks the bar), beat 1 vs 3 is a guess; the confidence value shows this.
- Beats are placed on the attack of each hit, typically within ~10 ms.
- Validated on a real song (acoustic, low energy) on the user's PC: 106.63 BPM vs 107 from an
  independent tool, duration 4:01 correct, downbeat confidence 0.14 (low, as expected for a track
  without a clear kick on beat 1). Low-confidence songs may need manual bar alignment later.
- shadcn/ui components (button, card, input, tabs) were added by hand in the same format the
  shadcn CLI produces, because the build environment could not reach the shadcn website.
  `pnpm dlx shadcn@latest add <name>` works normally on your PC for future components.
- FFmpeg (and ffprobe) must be on the PATH for adding clips and for the db tests.
- The workspace service is used by tests only so far; commands and UI that use it come in later steps.
- `pnpm songs:migrate --undo` replaces studio.db with the backup: stop Lyric Studio first (it asks).
  Runs made between --apply and --undo stay on disk but lose their database rows (jobs, marks).
- A song file replaced in the Assets tab keeps the stored alignment (keyed by lyrics + hints); if the new
  mix has different timing, use Generate -> advanced -> re-align.

## Next

**Request queue (Paul, 28 Nov 2026: "put in a queue my change request and don't overlap and tell me to wait if
needed").** One item at a time, never two at once; each is tested, built, pushed, then Paul restarts once. New
requests are added at the end and acknowledged with their place.
1. ✅ **Singing shots on the Reel** (done 28 Nov 2026, see Latest steps).
1b. ✅ (part) **Story clips back on their lyric lines** (Paul: "line 22 used to fall on b roll video 15"; 28 Nov
   2026): time freed when a singer ends at its footage is covered by the following B-roll starting earlier (no extra
   shot), else by the B-roll before the singer continuing, else (with a note) the next story clip. Lines 15-17 are back
   as before. The sliver between shots 5 and 7 came from a saved shot plan kept from a half-finished state (saved 17:02
   with the same plan key): plan v7 re-plans it once. **Open (Paul to choose): line 17** — Singer2 is 3.6 s shorter
   than its old frozen version, the next shot is the line-19 anchor (Worried Girl) and the B-roll before has only 1.6 s
   left, so the next story clip still fills it and every story clip after line 17 is one place early. Tests:
   singer-freed-time (3). Leftover to delete: the temp copy D:\tmpws_wd (~4 GB, outside the project).
1c. ✅ **Done 28 Nov 2026, verified by Paul ("now the timing is fixed and the lyrics stay on the right b roll"): your clips play in your order, on the same lines** (Paul: "if I put the clips in a certain sequence
   I expect them to play in that order, else I'm confused if the app makes decisions to cut them for me resulting in
   lines being not in sync"; "yes do 1c and start"). (1) Once Shape has shown a video, each story clip keeps its lyric
   line: a technical change may only lengthen / shorten neighbours, never add, skip or move a clip to another line; if
   it cannot, a note asks Paul (no silent decision). (2) Nothing changes silently: Shape lists any clip whose line
   changed against the plan Paul saw. (3) Line 17: the next clip in his order (Worried Girl, anchored on line 19)
   starts 3.6 s earlier; every later clip back on its line (toca_el_piano on line 22).
1e. ✅ **Done 28 Nov 2026: "Find its shots again" on a music video** (Paul: "i don't see the button"): once a video is matched
   to the song, Creation shows its panel and no way to find its shots again, so WeddingDaySingingClip1 keeps its old
   false split (2 shots). A button on the panel re-checks it with today's robust check (Clip1 → 1 shot), keeping takes
   and picks; then "Use on its lines" puts one continuous take on lines 15-16 (no blip between shots 5 and 6).
1f. ✅ **Done 28 Nov 2026: the music-video matcher said 0% on an exact excerpt** (Paul's "Wedding DayTake5 Ending.mp4", made
   on WaveSpeed from WeddingDayAudioTrim5 = master 3:33.90-3:51.64 exact: measured sample correlation 1.000 at offset 0,
   same polarity; the app says "its sound is not this song (it matches 0%)"). Blocks the ending.
1h. ✅ **Done 28 Nov 2026: after "Find its shots again", the new shot showed "Synced on its lines" while the old pieces
   were still there** (cause: a second "Find its shots again" compared the video with itself and made the old shot-1
   take current again; now a take counts only if its own piece matches the new shot, and wrongly current old takes are
   corrected when the panel loads) (WeddingDaySingingClip1: 1 shot, lines 15-16, but song.json still has line 15 "…shot 1.mp4" and line
   16 "…shot 2.mp4" from the earlier split; no "Use on its lines" button; "Use every singing shot" greyed).
1i. ✅ **Done 28 Nov 2026: calm singing lines** (Paul: "too many takes pollutes the panel, we must see only the asset
   in use and click a button to see production history or workflow to get WaveSpeed to work"). Lyrics Sync's Singing
   column per line: only the clip that sings there + "Takes & making (n)" ("Add singer" when none); the picture, what
   she does, Lips follow, Engine, scene, the make buttons, every take and the line's music-video shots are in the line's
   window. Nothing removed, only moved. Known: the browser test singer.e2e.ts still clicks the old in-row controls
   (it runs in the cloud check): to update so it opens the window first.
1k. ✅ **Done 28 Nov 2026: labels everywhere** (Paul, 28 Nov 2026: "let's build the storyboard with new naming"): B-roll =
   its Prepare → Storyboard card number (1, 2, 3… in story order), singers = S1, S2, S3… in song order; the same
   label on Storyboard cards and singer markers, Shape's shots (instead of the shot position) and Lyrics Sync's lines.
1j. ✅ **Done 28 Nov 2026: Bug: decimal comma** (Paul, 28 Nov 2026, line 32's cut-away "Hide from 10 to 13,8": Save greyed, nothing
   happens): every seconds field accepts "13,8" as well as "13.8" (Windows with a comma decimal); when Save cannot work
   the dialog says why next to the button; errors show in the dialog, not at the top of the page behind it. Also: the
   greyed Save gives no reason when no clip is picked yet ("Click a clip, then Save" is easy to miss): say "pick a clip".
1l. ✅ **Done 28 Nov 2026: Storyboard shows the singers in place** (Paul, 28 Nov 2026: "i want to see the singing part in the storyboard
   so it's clear where they are"): S1, S2… appear as cards in the Storyboard's sequence where they play (between the
   B-roll cards around their lines), with the same yellow outline as Shape; they are not dragged (locked to their
   lines) and the B-roll cards keep their numbers 1, 2, 3…. Replaces the separate "V1 Singer" marker line (Paul: "i
   don't care about the V1 singer line at the top"). The card's picture is the first frame of the singing take in use.
1m. ✅ **Done 28 Nov 2026: Singer card shows the words she sings** (Paul, 28 Nov 2026: "i want to see the lines she's singing only meaning
   what line 15 means"): on the Storyboard's S card, under "S1 · L15–16", the lyric text of each line it sings
   ("L15: You're beautiful…"), so the card says what is sung without opening Lyrics Sync. Nothing else added.
   Paul: "make the text align with the B roll card too so that looks good": the S card's text sits at the same heights
   as a B-roll card's (file-name row, then the title row in the same size and weight as the B-roll's note title, e.g.
   "The morning of the wedding"; the sung lines where the B-roll has its notes).
1g. **NEXT: design rethink session** (Paul, 28 Nov 2026: "we need to simplify this assembly line workflow, there has
   been too many little addons that confuses me"; "the app must identify each asset clearly and be able to assemble
   them in the right place according to the storyboard"). First an inventory of every button and panel, each marked
   main path / Advanced / parked against those two jobs (identify, assemble), for Paul to review; the CLAUDE.md wording
   of the two jobs is decided in that session. Parked meanwhile: one-button Singer, dry vocal from the master, Tools →
   Remove reverb (nothing removed).
   Paul's inputs for the session (28 Nov 2026):
   - A song overview (areas, not a fixed sequence; each status line opens the work; "out of date" tracked, Paul decides
     when to render), inspired by n8n's visibility.
   - One name per asset, shown the same everywhere (TheEnding.jpg was "Jennifer" on its card and "TheEnding.jpg" on a
     line; the picture for a line is picked in Lyrics Sync, not in Creation).
   - "I like to keep per line we see clearly the assets linked, but we should have a window that pilots the creation to
     WaveSpeed and clear all takes or at least organize them so that they don't pollute the lip sync panel": Lyrics
     Sync shows per line only what is on it (and "n other takes", folded); a creation window queues requests (line,
     picture, what she does, cost), follows them, reviews what came back with the song, organizes and clears takes
     (Removed, with Restore), and sends the chosen one to its line. Technical choices (engine, Lips follow, resolution,
     shape) automatic there, overrides under Advanced.
   - "this workflow too is not clear between draft, then approve then make final": one creative choice ("Use this
     take"); quality handled by the app: when Make finds a draft (480p) take in a video, it says so once with the cost
     ("line 32's take is a 480p draft: make it 1080p for this video, about $1.00?") and upscales it before rendering;
     no separate Draft / Approve / Make final buttons. Also: one readable name per asset ("Shot 1" on L15 and L17 are
     two different videos; take names cut to "T…"), and the timing details (readable / leaves / in the Reels, nudges)
     in a timing view, not in the assembly view. A final replacing a draft must keep the line's cut-aways.
   - "why is my storyboard then not aligned?": Prepare → Storyboard shows only the B-roll order (V2), numbered 1..n,
     while the singers sit by song time on their lines; whole music videos, an unmatched take and a picture sent there
     earlier sat at the end as story clips (could play as B-roll). The Storyboard should read like the video (song order,
     singers shown at their places) and a singing video should never land among the B-roll by accident.
   - Labels (Paul, 28 Nov 2026: "the cards keep their number while the singing cards have a different sequence", "call
     them S1, S2 etc"): B-roll cards 1, 2, 3… in his story order; singing clips S1, S2, S3… in song order; the same label
     on Shape's yellow shots, Lyrics Sync's lines and the Storyboard's singer markers. First step of the rethink.
     (Built as 1k.) Seen on Prepare → Storyboard after 1k: the "Singing: 0 s / 17 s · 2 slots need a clip" panel (the
     26 Nov lip-sync readiness suggestions) contradicts the S1–S5 markers above it (park or count V1 correctly); every
     card carries technical notes ("slowed to 90%… to fit the dissolve", go with 1d) and per-asset tools ("low
     resolution", "Copy shot prompt", "Check lip sync", "+ cast") that belong under the card's ⋯ / its details.
1d. **Your clips play at the speed you made them** (Paul, 28 Nov 2026: "normally I create the video with the right
   speed by using Canva, I hope the app is not slowing them itself?"; "the dissolve from Canva never alters the speed
   it just blends the clips"). The app never slows or speeds up a clip (today B-roll is slowed to 0.75-1.0x to fit a
   shot or a dissolve: "Slowed to 90% to fit the dissolve"). A dissolve blends the two clips' existing footage, like
   Canva; too little spare footage → a shorter dissolve or a cut. The app adapts the cuts instead (in his order, on his
   lines). Only a speed Paul sets himself (the clip's ⋯ menu) changes a clip's speed. Where something cannot fit at
   1.00x, Shape says so in plain words (e.g. "a longer clip would fill it").
   Also in 1d: the cut-away dialog (Hide a moment of the singing take) offers one clip for the whole stretch and slows it
   when it is short ("will be slowed to cover the line"): Paul's line 32 ending needed 10.9 s with 5.2 s clips (three
   cut-aways by hand). Instead: "hide from X to the end" fills the stretch at normal speed with clips of his story order,
   one after another (no slowing).
   Also in 1d (Paul: "the transitions at the start of the singing is still a bit rough but overall much better"): a
   longer, Canva-like soft entry into a singer (about 0.6-0.8 s instead of 0.4 s) where the B-roll before has spare
   footage, still ending on the beat; Paul to name the roughest singing starts (shot numbers).
2. **One-button Singer** (Paul: "it's too complex this workflow"): per line only the picture, one "What she does" box
   and "Make take · cost"; the app picks engine, voice, resolution, shape; the settings folded away. Needs Paul's OK.
3. **Preview playback**: the song keeps playing steadily instead of pausing while a clip loads (only if Paul confirms
   the problem is in the preview, not in a made MP4).
4. **Two-layer timeline, Part B2**: editing by layers (removing a B-roll leaves a gap, Close gap, a video's own B-roll).
5. **Dry vocal from the master** (vocal separated from the master, then de-reverbed) once Paul has listened to files 6
   and 7 in D:\LifeLyrics\Master\Wedding Day\Dry vocal compare; then **Tools → Remove reverb**.
6. **Save / Show in folder** for a take in Creation (asked, not yet confirmed).
7. Then the order below: keep generation prompts with each shot, in-app help, Parts C and D.

**Agreed order (Paul, 28 Nov 2026), one part at a time, push, wait for his OK:**
1. **Music Video Generator as a second singing engine** in the Singer panel (Engine per take: InfiniteTalk default /
   MV Generator; one picture; Lips follow voice + 1 s handles, trimmed back; cost first incl. the 3 s minimum; length
   and cut checks; "MV Generator" label). The voice goes as it is (no breathing-room silencing: a silent stretch can
   make the generator cut to a story scene).
2. **Two-layer timeline, Part A:** tracks.json per song (V1 Singer at song time, 1.00x; V2 B-roll), migration, compose
   reads the tracks. **Gate:** Paul runs `pnpm tracks:check` on his PC; Part B starts only after he confirms
   "identical" for all his videos.
3. **Part B** (split by Paul, 28 Nov 2026: B1 done, see Latest steps; **B2 next**: editing by layers): Shape shows Lyrics · V2 B-roll · V1 Singer · A1 Song and a "what plays" strip; removing V2 leaves a gap
   (Close gap explicit); the Storyboard shows V1 markers read-only. Tracks per song; **V2 may be overridden per video**
   (other B-roll at the same moment in the Reel and the 16:9 YouTube video). A gap with no singer under it: black, a
   warning, Close gap / Fill, never "Ready to post".
4. **Part C:** singer angles (several in-sync candidates per V1 segment, MV Generator takes among them).
5. **Part D:** safety checks (no singing clip on V2, V1 never slowed or frozen, flash frames under 1 s, out-of-sync
   badge from 0.15 s, the meter counts V1). Where renders change on purpose, `pnpm tracks:check` lists exactly which
   videos and moments will look different, for Paul to review before accepting.

**Tools → Remove reverb (vocal stem)** (Paul, 28 Nov 2026: "a separate tool under Tools menu to take a vocal stem and
remove reverb with best tool available"; place in the order before or after Part A: Paul to say). Plan:
1. Tools in the header menu (next to Tasks), first tool Remove reverb (vocal stem).
2. A song's vocal stem (Assets) or any vocal WAV dropped in → a new file "<name> (no reverb).wav"; the stem only read.
3. Model: Best = anvuew's BS-RoFormer de-reverb (SDR 22.5 vs 19.2 for his Mel-Band one; checked 28 Nov 2026), via
   audio-separator if it runs locally, else Mel-Band RoFormer, else UVR DeEcho-DeReverb; **Compare** makes two for
   ▶ A / ▶ B. MVSEP left out (online: the stem would leave the PC). Weights GPL-3.0 (fine for local use).
4. Local and free, in the Tasks menu; Open folder, Download, **Use for lip sync** (only on click); Remove → _removed\.
5. Not installed: the page shows the one setup command; the model downloads on first use only.
6. Tests (stem never written, file name, fallback order, not-installed message), browser test, docs/screens.md.
7. **Lyric timing from the de-reverbed stem** (Paul: "yes, add it"): first MEASURE on his songs: align with the plain
   stem and with the de-reverbed stem, compare both with the lines checked by ear / set by hand (hints.lrc); a short
   table per song. It becomes the default for timing only if it is closer on most lines. Already-timed songs keep
   their stored timing (only new timing or Time again uses it). Analysis only, in .studio, never in any video.
CLAUDE.md line to add when built: "Tools → Remove reverb makes a new, separate file from a vocal stem you choose; it
never writes into or replaces the song, its stems or any original, and nothing uses the result unless you choose it
(e.g. Use for lip sync)."

**In-app help for every task — MUST HAVE (Paul, 27 Nov 2026: "it is a must have"; next after his current tests of
the music-video steps).** The app explains itself where Paul is, so he never has to remember a workflow:
- a **?** on every tab and panel: a short card (what it is for, the steps in order, what it costs, what you should see);
- a **Help** icon at the top right, next to Tasks, with a **search box for how-tos** (Paul, 27 Nov 2026: "a help icon
  on top right next to tasks where we could search how tos"): type "music video", "lip sync", "1080p"… and get the
  matching how-tos, each opening its recipe. The how-tos are workflows as guided recipes ("Make a Reel from a new song", "Get a music video from WaveSpeed
  and use its best shots", "Lip-sync a line", "Post a video"), each step with **Take me there** to the right tab or panel;
- each step ticked when the app sees it done for this song, the next one highlighted;
- one help file in the project as the single source: every new feature adds its help card in the same step;
- local only (part of the app, no network). Start with the music-video recipe, then one recipe per workflow.

**Prompts travel with the shot list (Paul, 28 Nov 2026: "Yes, add it"; after In-app help, exact place to agree).**
Today a picture made on Midjourney / Higgsfield from a prompt written in a Claude chat (Shotcaller, Scenecraft,
Castkit) lands in Creation with only a label ("Midjourney"): the prompt, the shot it was made for and its cost stay in
the chat. Fits the app's purpose (where each asset came from, which prompt and look made it, which shot uses it).
Paul's spec, 28 Nov 2026: "Keep generation prompts with each shot":
1. **Import:** a Claude shot list may carry an image prompt and a video prompt per shot, both optional (a shot list
   without them imports as now). The Song brief's shot list format says so.
2. **Copy from the planned shot:** each planned shot shows its prompts with **Copy** (image / video).
3. **Importing a generated asset:** Paul can record the **prompt actually used** (it may differ from the planned one;
   the planned one offered to start from) and the **generation platform** (Midjourney, Higgsfield, WaveSpeed, …).
4. **Link to a shot on import or later:** pick the shot when adding the asset, or link / change it afterwards.
No AI calls, nothing spent. Not the dropped "Shot scripts per slot" (21 Nov): Claude writes the prompts in Paul's
own chats; the app keeps, shows and files them.

**Song creation workflow (Paul, 21 Nov 2026):** pictures, then clips, then play with the order (his real flow: no
preset storyboard, discovery against the music).
- ✅ (built 21 Nov, to verify) **G1 Story tools** (optional, folded away in Prepare → Pictures): cast from the shared
  library, story bible (song or EP), Song brief for Claude, paste the answer back.
- ✅ (built 21 Nov, to verify) **G2 Pictures + Animate:** picture board, WaveSpeed / Higgsfield image-to-video with
  his own key, cost first and a cap, 3 takes by default. G2b (21 Nov): renamed **Creation**, takes stay there and
  favourites are sent to the Storyboard; pictures and videos from anywhere (by hand, a link); your own defaults.
- ✅ (built 21 Nov, to verify) **G3 Singing lines:** tick lines in Lyrics Sync, WaveSpeed InfiniteTalk lip sync per
  line, each clip placed on its line and always in time with the song.
- ~~Shot scripts per slot~~ dropped by Paul on 21 Nov 2026 (not his way of working).
- Possible next (not agreed): the character's locked picture as a reference so faces stay the same; a quick
  "try it against the song" preview of the newest takes.

**Order from here (changed by Paul, 18 Nov 2026, after C2 worked):** his real workflow builds the storyboard from
Midjourney clips, so replacing the person in each clip with his main character comes first:
0. **Pack fixes + New version** (done 18 Nov 2026, above; to verify on the PC): make Bride No 2 v2, remake only the
   full-body views, lock v2.
1. **Recast spike** (BUILT 18 Nov 2026, above; to run on the PC once v2 is locked. Plan approved 18 Nov 2026; spikes/recast/, like spikes/lipsync: cost first, --max-cost (first run
   10), --yes, parallel jobs, report.md, comparison video, request IDs): song + locked character + clips (one, several
   or all Storyboard clips). References: close-up, 3/4 face and the reference picture only; v1's full-body views are
   NOT sent (wrong buttons, no veil), v2's once locked. Methods (endpoint IDs and schemas checked in current docs):
   (1) Wan 2.2 Animate Replace (fal), (2) MiniMax recast (fal), (3) Keyframe + Seedance: first frame → depth map → new
   first frame with the character (image edit, depth-guided) → Seedance 2.5 reference video-to-video, 480p draft,
   clip 7 only in the first run, (4) Runway Aleph 2.0 (skipped until Paul has a key); adapter ready for Higgsfield
   Genjutsu. Length, fps and aspect kept; originals never replaced. Judged per result: environment kept (background
   similarity outside the person, "repainted the scene" flag), face (raw SFace scores), motion kept, technical.
   Test: Wedding Day Storyboard cards 7 (close-up, looking up), 9 (medium, among flowers), 10 (wide, white dress on
   the road) as Bride No 2; the clip list is printed with card positions for Paul to confirm.
2. **Recast in the app** (a button on Storyboard clips).
3. **C4 face check.**
4. **Lip Sync step 2.**
5. **C3** (generate stills for slots).
Then Instagram Growth. C1 (done, verified 18 Nov) and C2 (done, verified 18 Nov) are finished. The Theme v2 order below
(2e-2 → O1 → 2c → …) waits until then.

**Characters roadmap (C1–C4: approved 17 Nov 2026 with the face models YuNet + SFace + MediaPipe (local, CPU, in the Python service), a Characters page in the header next to Collections (characters, scene cards, EP story bibles), a picker in Prepare → Storyboard to assign them to slots; the C1 spike is built, the rest is not).** Vision: Paul drops
ONE picture of a character; the app builds a locked character pack, turns an imported shot list into planned Storyboard
slots, generates consistent stills for every slot, checks them against the character's face and regenerates misses.
Paul only picks. Rendering stays local with zero network calls: generation is a separate, priced, opt-in step, and
its results are saved as ordinary photos in the song folder. Order:
- **C1 spike first** (BUILT 17 Nov 2026, to run on the PC; `spikes/characters/`, like spikes/lipsync): Paul's East Asian bride image → the C1.0 reference
  check → a 4-view pack (front portrait, 3/4, profile, full body on grey) from several fal image-edit models side by
  side → the face check of every view against the original, plus a contact sheet. It settles the look, the default
  model and the face stack before any app work.
- **C1.0 Reference check** (automatic on upload, local, free; the same face stack as C4). It measures:
  - exactly one face, with its confidence, and its size in px (target ≥ 512 tall);
  - blur on the face area and head pose (yaw / pitch);
  - which landmarks are visible (eyes / nose / mouth; a hidden mouth is flagged for lip sync);
  - expression (mouth / eye openness) and lighting (exposure, left / right balance on the face);
  - body visibility (pose keypoints).

  Verdict: Ready / Usable with fix / Not suitable, with reasons in plain words. One-click fixes: upscale, crop to the
  face, or add a second reference image of the same character. An AI vision opinion (paid) is off by default and
  shows its cost first.
- **C1 Character from one picture** (BUILT 18 Nov 2026, to verify; the groom's card and EP story bibles still to come):
  a Characters screen. The upload is the identity AND style reference for a pack
  made with a fal image-edit model. The app drafts a fixed description that Paul can edit. Each generated view is
  checked against the original and drifted views are regenerated automatically before approval. Approve → Lock
  (read-only, versioned). Stored in workspace\characters\<name>\ and the database; scope song / EP / artist.
- **Scene cards (with C1, same flow):** a pack for a location. From one picture, 3–4 angles of the same place,
  the same checks in spirit (sharpness, size, the place still recognisable), Approve → Lock. A planned slot names
  a character card AND a scene card; both packs go as references on every generation (C3).
- **Story bible (series scope):** the cast (character cards) and the places (scene cards) of an EP, with the songs
  as its episodes, so the cards carry across the songs. A song uses its EP's bible, plus cards of its own.
- **C2 Shot list import:** a JSON shot list (schema: slot id, order, characters, scene card, outfit, shot type,
  anchor lyric line, tag, animate with) becomes planned slots in Prepare → Storyboard. The story notes stay separate and are never read
  as instructions. ("Shot list" is Paul's input; the app's planned video stays the "shot plan".)
- **C3 Auto-generate stills:** 2–4 variants per slot, with the pack images as references; prompt = the fixed
  description + outfit + scene + shot type + style. A cost estimate and a --max-cost style cap come before any call.
  Same adapter pattern as spikes/lipsync, with a provider switch: Nano Banana, Seedream, GPT Image. Endpoints
  verified on fal's docs; FAL_KEY from .env only. The picked still becomes a photo of the slot.
- **C4 Consistency check:** a local face-embedding model scores each variant against the pack (green / amber /
  red, with a verdict in plain words). Red slots are regenerated automatically, at most 2 more times.
- **Model routing:** each slot has an "animate with" field. Its default comes from the shot type (emotion
  close-up / motion / wide → a model per kind); Paul can change it on the slot. It is used by C5.
- **Upscale pass before export:** Paul's Midjourney clips are 544×720. A pass makes upscaled copies of the clips
  and stills, cached and never replacing the originals, before Make uses them. Provider switch fal or local
  (RTX 5060), one setting per song, cost shown first for fal. It sits before rendering, so the render paths and
  the zero-network render rule do not change.
- **Recast: put a locked character into an existing clip** (designed 18 Nov 2026; nothing built; first as a spike
  `spikes/recast/`, later part of C5).
  - **What it does:** an existing clip (Midjourney, or a trend reference) keeps its motion, camera and timing; the
    person in it becomes the locked character. This is not C3 (stills) or C5 (animating a still).
  - **One adapter, two layers,** like `LipSyncProvider`:
    - `RecastProvider` describes a model: id, name, mode ("swap": replace the person, keep the scene; or "motion":
      the character performs the clip's motion), limits (min/max seconds, the part of the clip used, resolutions,
      fps), `estimateCost(seconds, resolution)`, and `input(job)`.
    - A `Transport` carries the requests: upload, submit, poll, download, cancel, request ID. The **fal**
      transport already exists. A **Higgsfield** transport (its own REST API and key) is added once.
    - Adding Genjutsu Light is then one transport plus one config entry. The pipeline, checks and report don't
      change.
  - **Job:** the clip (trimmed to the part used), the character's references from the locked pack (the close-up
    first, then the 3/4 face and the body views), the resolution, and an optional scene card.
  - **Providers to start with:**
    - **Baseline on fal:** Wan 2.2 Animate Replace (`fal-ai/wan/v2.2-14b/animate/replace`, inputs `video_url` +
      `image_url`, billed per frame at 16 frames per video second; also `/animate/move` for the "motion" mode).
    - **Higgsfield Genjutsu Light, as seen 18 Nov 2026 (to verify when built; open.higgsfield.ai is not reachable
      from the cloud session):** `higgsfield/genjutsu-light/object-swap/v1.0` ("swap") and
      `higgsfield/genjutsu-light/motion-transfer/v1.0` ("motion"). Inputs: a video URL, image URLs and a
      resolution. Listed price $0.0739/s at 480p, $0.1471/s at 720p, $0.2936/s at 1080p. It uses the first 15 s of
      the source and keeps the source audio, which is never used: a video's audio is always the song.
    - Check Higgsfield's API terms for commercial use of the outputs before it becomes a default.
  - **Hand benchmark first** (Paul may try Genjutsu Lite in Higgsfield's app before any API work).
    - `--import "<file made by hand>" --as genjutsu-lite [--cost 0.75]` runs a hand-made result through the same
      checks, the same comparison video and the same report as the API providers. Hand tests and API runs are
      therefore compared the same way.
  - **Checks, in plain words:**
    - The face is sampled across the clip (about 2 frames per second) and scored against the pack's close-up: the
      median and the lowest score, and a dip mid-clip means the identity flickers.
    - The length matches the source (±0.1 s); aspect and fps match, or differences are reported as information;
      the file plays.
  - **Rules:** a cost estimate and `--max-cost` before any call; keys from .env only (the Higgsfield key names are
    checked when built); nothing is sent without `--yes`.
  - **Reference rule (decided 18 Nov 2026):** motion references must be Paul's own (his Midjourney clips, footage
    he films himself), licensed, or public domain. Never a movie scene, another artist's music video or anyone
    else's footage, even when a tool accepts it: Higgsfield's own terms (s.4.2) make infringement the user's
    responsibility. Each reference keeps its source link and a mark: "made by me", "licensed" or "public domain".
    A trend's structure (hook, pacing, the move) is recreated, never its footage.
  - **Match-cut sequence (decided 18 Nov 2026):** one motion reference × several scene cards or outfits → one Recast
    clip each, with the same motion in another place or weather (stage, rain, snow, sun). Make assembles them as a
    match cut on the beat: the subject stays anchored while the world changes behind them. The per-scene prompts
    come from the scene cards (C2 fields), never typed by hand. It builds on the scene cards, the C2 slots and the
    cut planner (part of C5 / Recast).
- **Cast for Wedding Day:** a second character card is needed, the **groom** (same C1 flow: one picture → pack).
- **Animation prompt default (prompt builder, C5):** light breeze, hair and fabric movement, unless the slot says
  otherwise.
- List only, later: C5 pick & animate (export for Midjourney video; optional fal image-to-video), C6 a lip-sync
  button using the locked face portrait (builds on Lip Sync step 2: a whole-face model, InfiniteTalk or what the
  OmniHuman 1.5 / Kling Avatar evaluation picks), and a Midjourney prompt builder as a fallback.

**Lip Sync roadmap (agreed 17 Nov 2026; separate from the Theme v2 order below, which continues unaffected).**
Step 1 (the spike, three fal.ai models compared) is done, to verify. Next, each its own step, when the user decides:
- **Step 2:** a "Lip sync" button on Prepare → Storyboard clip cards. Singing defaults to InfiniteTalk (whole face),
  with Sync only as the automatic fallback; a provider switch stays as an override. The result becomes a variant of
  the clip on its card, or replaces it. **`--join`:** consecutive lines become one sung phrase of up to about 10 s
  (one clip, one request), with the prompt "single continuous shot, no cuts".
- **Evaluate for still-image characters** (one picture + the song → a singing shot, no clip needed). Endpoints seen
  on fal.ai, 17 Nov 2026; to verify when the step starts:
  - OmniHuman 1.5: `fal-ai/bytedance/omnihuman/v1.5`, $0.16/s.
  - Kling Avatar v2: `fal-ai/kling-video/ai-avatar/v2/standard` $0.0562/s and `/pro` $0.115/s.
  - For comparison, InfiniteTalk image-to-video: `fal-ai/infinitalk`, $0.20/s.
- **Step 3 (optional):** a local, free provider (MuseTalk or LatentSync) on the RTX 5060 8 GB, behind the same
  `LipSyncProvider` interface.

**Instagram Growth module (recorded 18 Nov 2026; nothing built).** It extends the planned Reverse Engineer (Theme v2)
and the planned Trend Scout.
- **Priority:** after Characters C1–C4 and Lip Sync step 2.
- **The current order stays:** Windows import fix → C1 spike → Paul's review.

The module's parts:
1. **Trend Scout, outlier rule.** Only propose Reels with **500K+ views**, from any genre (travel, weddings,
   K-drama, cinematic edits), not just music. Output: the link, the views, and why it is an outlier (hook, pacing,
   structure).
2. **Reverse Engineer, own outliers first.**
   - Import Paul's own top Reel, "Hujan in Jakarta" (about 1M views, against his usual 13K–90K).
   - Turn its pattern into a reusable template: the first-2-seconds hook, the story beats, the clip / lyric
     matches, the caption and the length.
   - Templates store **structure only**, never copyrighted characters or footage, and keep the source link for
     credit.
3. **Trial variants.** One click on a finished Reel gives 2–3 variants for Instagram Trial Reels.
   - What changes: the first clip / hook, the title or caption wording, a subtle zoom, a mirrored frame, or the
     length (90 s vs 60 s).
   - Clearly named files, same export preset.
4. **Export pack per Reel.** The 9:16 1080×1920 video, the chosen cover frame, the caption text, and an
   "AI-generated" reminder for the platform's label.
5. **Results tracking.**
   - Per Reel and per variant: views, shares, saves and profile visits, plus the song's Spotify streams and saves
     in the following 7 days.
   - **Shares + saves are the main score**, not likes or views.
   - Start with manual entry or a CSV import.
   - Verify what the Instagram Graph API allows (insights, publishing, Trial Reels) before designing any
     automation. (The Out of scope list in CLAUDE.md excludes social posting and analytics, so any API use needs
     Paul's explicit OK at that step.)
6. **Pattern report.** What the winning Reels have in common (hook type, length, first clip, caption style). It
   feeds back into the Theme rules and the templates.

**Navigation and the order from here (agreed with the user, 9 Nov 2026).** Rule: every setting lives in the stage
where the user looks for it, in ONE place. Order: **N1** (navigation, done, to verify; N1 polish: the four stages behave the same way, done, to verify) → story notes on clip cards
(done, to verify) → **2e-1** (done, to verify) → **2e-2 → O1 → 2c → M1 gate → 2f → 2g → 2h → 2i**; the theme editor moves to the Themes page
with or after 2i (§3.2). Decisions on the N1 proposal:
- **O1 (song-level look overrides, §3.1):** a small song.json layer between the theme and the storyboard for a fixed
  list (line shape, lines appear, bigger final chorus to start), edited in Shape → Look; the theme editor keeps the
  defaults; "Customized for this song" = the song has overrides. O1 also PROPOSES how to clean up the existing
  "<song> look" theme copies (fold them back into their base theme + song overrides, or keep them): proposal first,
  nothing deleted without the user's OK. Until O1, "Save as new theme" stays as it is.
- **Swaps (§3.4):** from 2f a swap in Shape changes this video only and says "this video only; song order unchanged";
  Prepare → Clips owns the song's order (then also for the collections' clips, which only Shape's strip orders today).
  Until 2f a swap changes the song's order and says so.
- **Word fixes in Shape (§3.5):** say whether the lyric timing is now stale and offer "Time the lyrics again"; never
  re-time silently. Done in N1 for Shape and Prepare; left for 2c: Make still times changed words again before it
  renders (announced in Tasks), the 2c gate decides whether stale timing blocks Make instead.
- **Locked values (§3.7):** keep their value and show "Set by me" (done in N1); they become storyboard locks in 2f.
- §3.3 (Shape's video list offers every platform, Make chooses what is rendered), §3.6 (readability = when, the
  theme's backing = what it looks like), §3.8 (brand settings later, a small Brand page under Themes): as proposed.
- **Try other looks and storyboards (plan for 2e-1).** Today a try (another theme for one run, compare themes,
  picture versions) is planned by Make at render time, without a storyboard the user has seen. In 2e-1 each try gets
  its own storyboard, made from the video's storyboard with only the theme or the picture set changed (same lyric
  timing, range, locks): `storyboards\<platform>-<n>~<try>.json` (e.g. `reels-1~theme-night-drive.json`,
  `reels-1~pictures-2.json`). Make renders from it, the run's manifest keeps a copy, and Shape's video list shows it
  ("Reels v1 · try: Night Drive") to open, check and compare. A try never replaces the video's own storyboard:
  "Use this look" goes through the Look bar's Apply (theme) and the clips through Prepare. Picture versions change
  the clips, so their shots differ; a locked shot whose clip is not in the set is marked "needs a clip" (as today).

**Storyboard architecture (agreed with the user, 9 Nov 2026; part of Theme v2, not a new phase).** Order inside
Theme v2: 2b part 2 (as planned) → **2d → 2e-1 → 2e-2 → 2c** → **M1 gate** (rendered from the storyboard) →
**2f → 2g → 2h → 2i** → T1-T4 and steps 3-8 as planned. Each step: plan first, the user tests on the PC, stop.
- **What it is.** The storyboard = Prepare (the user's inputs, song level) + Shape's plan (what the app decides,
  per video). Nothing is built next to them: Shape's plan (StoryboardView / StoryShot, a dry run of makeVideos)
  is saved as one versioned file per video, `<song folder>\storyboards\<platform>-<n>.json` (schemaVersion 1),
  plus `<platform>-<n>.previous.json` (one step back). Each run's manifest keeps a copy of the storyboard it
  rendered. Relative names only, no absolute paths (keeps a future one-off installer possible).
- **Contents (v1).** inputs (fingerprints of the Song / Vocals / Lyrics slots, the alignment used, clips.json);
  output (platform, 9:16 / 16:9, range full or startMs-endMs with its reason, theme name + version); analysis
  (bpm, beats, downbeats, sections: hook / verse from "* " until T1, then the Suno tags); text items with stable
  ids (kind lyric | story | card; lyric ids = textboard's `line-<n>` matched by words; cards e.g. card-cover);
  shots with stable ids (sh-NN: clip + clip fingerprint, trim in/out, startMs/endMs, transitionIn, motion
  ("theme" | "freeze"), effects, carries = a text item id, locked, assessment notes); the predicted assessment;
  history (generatedAt, app commit, previous, last change summary). All times are integer song milliseconds
  (audio = master clock; video time = song time - range.startMs); frames use the planner's own rounding
  (round trip tested frame-exact). Later, without changing v1: kind "ep" with segments (EP film + note cards),
  `<platform>-<n>.suggest.json` for AI Suggest (refers to shot ids, accepted shot by shot as locked edits).
  Not in v1: history beyond `.previous`, field-level provenance (an "Explain" view can compute it later).
- **Song level stays song level:** slots (`.studio\files.json`, v2), lyric timing (alignment + hints.lrc
  nudges, signed off; a storyboard shows it but never holds its own copy, `timing: "stem" | "hand" | "story"`),
  clip order + clip trims (clips.json, mechanism unchanged), card looks (textboard.json), theme and song.json
  settings with their locks.
- **Per video (D3):** moved cuts, slips, freeze, swaps, carries: this video only. The existing clips.json cuts /
  slips are imported once into each storyboard as locked fields; anchors become a locked `carries`.
- **One render path:** storyboard → LyricVideoProps (the contract, one pure compile) → HyperFrames for preview
  (Shape viewer, low res / fps, same composition) and export. Make never plans again at render time (today it
  does: the bypass this removes). **Remotion is frozen as is** (no adapter: it reads the same props), used only
  for what hyperframesGaps() lists (YouTube layouts, Canvas, logo…) until step 6, the reason said on the video;
  plus a one-click "Render with Remotion" escape hatch on studio Reels until the M1 gate passes.
- **Three layers:** global quality rules (platforms.json safe zones incl. Instagram's UI areas, Craft Rules,
  export specs) adjust and report ("Done for you") only app-generated values and only WARN on locked ones (D7);
  Theme (look and behaviour, referenced by name only); storyboard (per-video decisions; locked values always
  beat the Theme). The Reverse Engineer writes only themes\<name>\theme.json + analysis.json, never storyboards.
- **Locks and regeneration.** A change made in Shape locks that field automatically; ↺ Automatic unlocks.
  Regeneration rewrites only unlocked fields (locked ones are fixed points, like anchors today); shot ids kept
  by same clip + most overlap (the 200 ms matching of timeline-edits.ts), line ids by the textboard matcher;
  the old file becomes .previous (atomic write), "Back to previous version" swaps them; input fingerprint
  changes are reported, never regenerated silently; every regeneration shows a plain change summary ("12
  lyric timings moved, 2 locked shots kept, clip 07 missing"). Conflicts (locked wins, flagged in the
  assessment): (A) a new Theme's shot lengths: locked shots keep start / end / clip, only the gaps re-cut, a
  note when a gap can't meet the theme's range; (B) re-sync moves a line a locked shot carries: the text follows
  the sync (hand-set lines never move), a locked shot stays and gets "no longer carries line N" (a locked
  `carries` alone: the shot follows the line); (C) clip deleted: its shots marked missing, render blocked with
  Restore / re-plan; replaced (same name, new fingerprint): fitting trims kept with a note, a locked trim past
  the new end blocks that shot; new clip: end of the order as today, "not used until you regenerate".
- **Slots and input gate (Prepare).** Three slots (Song, Vocals, Lyrics) pre-filled by a simple guess (file
  type, "vocal" in the name, most recent file), confirmed or replaced by dragging / picking, saved in
  `.studio\files.json` v2 (confirmed, fingerprints, measured offset). Lyric sync waits for all three (Vocals
  optional for instrumentals; Lyrics holds the story, no longer the fixed name story.txt). The existing stem
  line-up (cross-correlation, mix-time copy, ±1% speed) stays the offset mechanism; the offset is shown in plain
  words ("the vocal file starts 1.2 s later than your trimmed song, aligned automatically"). Blocking: an empty
  slot; a stem that does not line up (no more silent Demucs fallback, D2) or that has no voice in it (a Suno
  instrumental stem lines up with the mix too); missing / unreadable media; invalid timing; lyrics that don't
  match the vocal = more than half of the sung lines below the aligner's existing "check this line" confidence
  (0.5), checked against the user's four timed songs in 2c (D9). Explicit opt-in on a blocked Vocals slot:
  "Use the app's own vocal separation for this song" (Demucs; never automatic, never silent; recorded in
  files.json and shown on the slot). Advisory only (notes on the shot): low resolution, aspect mismatch, heavy
  crop, softness, clip too short for its section. Old songs keep their stored timings and the fixed-name fallback.
- **Approval view (Shape).** A numbered shot list as the default view: per shot a HyperFrames thumbnail with
  its lyric / card, the time, the text it carries, 🔒 per locked choice, the notes; actions reorder, trim,
  freeze, swap, lock / unlock, Regenerate, Back to previous version. The timeline stays under "Advanced timeline".
- **Tests.** Golden: the manifest of the user's approved "Here with Me" Reel (copied by the user to
  packages/video/test/golden/here-with-me-reels.manifest.json) → storyboard → props gives identical lyric and
  cut frames. Slots: pre-fill, manual replacement, trimmed mix vs untrimmed stem offset, a stem from another
  song, an instrumental stem (synthetic Suno-named files in the cloud; the user's two full Suno stem sets in
  workspace\test-suno\ on the PC, names to be sent by the user). Regeneration keeps locked fields and ids; the
  change summary matches a computed diff; ms ↔ frames round trip.
- **Steps:**
  - **2d Save the plan:** storyboards written for every planned video, today's edits imported; any moved cut or
    slip that cannot be matched to a shot is listed for the user by song and shot (never dropped silently); no
    visible change otherwise; golden timing test.
  - **2e-1 Make reads the storyboard, still on Remotion:** Make, release pack and preview compile from the
    file; output identical to today (checked against the golden manifest and a re-render).
  - **2e-2 Studio Reels on HyperFrames:** fallback with the reason for what it can't draw; one-click "Render
    with Remotion" until M1.
  - **2c Slots and the blocking gate** (above), incl. the opt-in separation button and the D9 threshold.
  - **M1 gate** as in the plan, now rendered from the storyboard.
  - **2f Locks:** Shape's roll / slip / trim / freeze / swap / carries write into the storyboard and lock.
  - **2g Safe regeneration:** merge, conflict notes, change summary, Back to previous version.
  - **2h Per-shot assessment:** the advisory checks on each shot; blocking items in Prepare's to-do list.
  - **2i Approval view:** the numbered shot list; the Shape viewer on the HyperFrames composition (the Shape
    part of plan step 7).

**Theme Engine v2 on HyperFrames (adopted 6 Nov 2026; plan approved the same day).** The order is the plan
docs/theme-engine-v2-hyperframes-plan.md, section 6: step 0 ("break." fix, done) → 1 (renderer seam; D1 decided = (b), everything
in one pass; its speed and frame accuracy checked on the PC, causes fixed, (a) only a temporary fallback; zero network
calls when rendering; LGPL FFmpeg with NVENC timed; done: B 92% of Remotion's time on the PC) → 2a (picture for Reels, done, confirmed on the PC) → 2b (part 1 done: the lyrics and cards with the same code; part 2 done 9 Nov 2026, to verify: stacked lines, build up, bigger final hook, theme-rules.md) →
2b (the Reel word-by-word theme's text) → the storyboard steps 2d (done 9 Nov 2026, to verify) → 2e-1 → 2e-2 → 2c (above) → **M1: the Reel word-by-word theme ("Here with Me") usable for real
releases** → the storyboard steps 2f → 2g → 2h → 2i → the spec's T1-T4 → 3-8, the ballad and Pômé themes. GSAP / FFmpeg licences non-blocking: a short
note (docs/licences.md) before step 8. It replaces the T-list below as the order.


**Theme v2 (agreed 1 Nov 2026; lyric sync accepted by the user).** Comes first now; each item is its own step, plan
first, stop after each. Spec (agreed with the user, kept up to date in chat): "Videomaker — Theme Engine v2
Specification", https://claude.ai/artifact/Y3MPZSg6dpiocMWKGAVQG5. Principles: a Theme is only look and behaviour,
declarative (data, never code), deterministic, additive (v1 themes render identically), Craft Rules always win and
every adjustment is reported. Golden reference: the user's Reel "Here With Me".
- ✅ **T0. Reels length 90 s** (see Latest steps).
- **T1. Section tags kept:** Suno's [Verse] / [Chorus] / [Bridge] ... are stored with each line as its section
  (no longer flagged and removed from lyrics.txt); "* " hooks still work and count as chorus where no tag exists;
  the Lyrics tab shows the section map and lets the user correct a section.
- **T2. Theme v2 format, no visible change:** versioned schema (typography, composition, motion, pacing, finish,
  cards, rules) + an adapter that reads every v1 theme.json; regression frames prove the user's themes render
  identically.
- **T3. Rule engine:** Theme defaults -> platform -> section -> repeat (first / nth / last) -> moments (held note,
  emphasis word, peak) -> song overrides, as property patches; peaks capped per platform (Reels 1-2, Long story 2,
  YouTube 3).
- **T4. Craft Rules in one place:** presets/craft-rules.json + one checker; new rules (minimum time on screen,
  <= 17 characters/s, measured fit + 40-character ceiling, breath-aware line breaks without orphans, no text change
  on a cut frame, peak limits); the assessment lists "Done for you" adjustments in plain words.
- **T5. The user's Reel look:** stacked line shape (2-4 short lines chosen per phrase, never padded), line build-up
  (accumulation) independent of the letter animation, lyric colour "auto" per clip from the Theme palette.
- **T6. Pacing and story length:** Theme pacing (shot length range, dissolve / double exposure, cut on phrases),
  the "story" start (verse 1 through at least one full chorus) for Reels, the per-song "Long story" (up to 2 min).
- **T7. Cards:** Brand Kit slots ({song} {artist} {tagline} {ep}) and the song's {credits} line on title cards.
- **T8. Theme designer screen:** Themes -> a Theme -> Design (test song + preview, section timeline, the seven
  groups, Save as new theme); the song page keeps the quick Edit theme.
- **T9. Golden test:** "Here With Me" as a v2 Theme, regenerated next to the original Reel, plus a Life Lyrics
  ballad Theme and a Pômé Theme; the acceptance gate before any Reverse Engineer work.
Publishing (decided 1 Nov 2026): one 9:16 Reel file for Instagram + Facebook + YouTube Shorts (safe zones: the
strictest of the three); YouTube 16:9 = the whole song; TikTok stays available, not a default.
**Agreed order (30 Oct 2026, workflow review).** Follow it strictly; each item is its own step, plan first.

1. ✅ **Verification pass (done 30 Oct 2026: quick pass, bug-fix session, second pass; every step verified).** Feature freeze until done: run 2 songs end-to-end on the PC
   (checklist below), collect every issue in one list, then ONE bug-fix session (Sonnet) for the whole list.
2. ✅ **Tidy-up step (done 30 Oct 2026; no app changes):** CLAUDE.md down to ~3 pages (guiding principle, hard rules, stack, how to
   work with the user); each feature spec into its own file under docs/ (e.g. docs/endings.md,
   docs/lyric-timing.md, docs/collections.md), opened only when working on that feature; PROGRESS.md keeps the
   last 5 steps + open issues, older history to docs/history.md. Nothing may be lost: every rule moves, none is
   dropped.
3. ✅ **Step H: Library cards (verified 30 Oct)** — one status colour system (grey not made / amber to review / green approved /
   red failed), short platform labels that never truncate, a "4/6 ready · 1 error" line, 2-line titles, a
   Generate / Fix button on the card, filters (All · No videos · Needs review · Errors · Ready) and sorting,
   a warning when two songs share the same cover. The card becomes the entry to the song's stages (item 4).
4. ✅ **Four-stage song page (part 1 verified 30 Oct; part 2 built 30 Oct, to verify).** Part 2 was: "Ready to post" videos offered straight in
   Post; Style shows only what differs from the brand; "Try another take"; plus from the part 1 check: Make's
   status counts every kept video of the song, not only the latest run ("4 videos made", not "1"); the Generate
   panel's "More options" default to one video per platform, like the release pack (Reels showed "3 videos").
   Original description: a stage bar Prepare → Shape → Make → Review & Post over the existing tabs (they
   stay, as detail screens). Prepare shows a **to-do list** of only what needs the user's ears or eyes ("2 lines
   to check by ear", "Canvas needs a clip of 9 s+"). Make = one button **"Make release pack"** (all the
   recipe's platforms; advanced options folded away). Default one video per platform (the app's best plan);
   "Try another take" for more. A video judged ✅ Ready to post with no points goes straight to the Post list.
   Style tab shows only what differs from the artist's look ("differs" badge), the rest collapsed.
   Noted from the Step H check (30 Oct): the card's "0/5 ready" counts every platform; once a song has a
   recipe of platforms, count only those (e.g. "1/3 ready" when TikTok is not wanted for that song).
5. ✅ **Releases + Make all (step 1 built 30 Oct, to verify; step 2 next: per-artist looks applied to a release, the release status Draft → Ready → Scheduled → Published with a planned date and results noted by hand)** (replaces Step 6.3): a release (EP / batch) groups songs; a grid songs × platforms
   with ✅ / 🟡 / 🔴 / not made; "Make all" queues every missing video of the release (overnight); per-artist
   **looks** (named complete styles, e.g. "Life Lyrics Cinematic", "Pômé Polaroid") apply to a whole release;
   Scheduled / Published with manually entered results as planned for 6.3.

**Lyric timing first (agreed 31 Oct 2026; done 31 Oct: L1a verified on 4 songs, L1b dropped). Next: the UX
steps below (U2b first); the open decisions stay paused.**
- ✅ (verified 31 Oct: These Empty Roads "perfect"; then all 4 of the user's songs pass with the vocal stem) **L1a. Vocal stem (vocals.wav) as the main guide for lyric timing**; Demucs only
  the fallback (see Latest steps). Verify with `pnpm lyrics:compare-voice` on These Empty Roads.
- ✅ (verified 31 Oct) **Original file names + the vocal stem's timing as the base** (see Latest steps).
- ~~L1b. The Lyric Map~~ **dropped by the user on 31 Oct 2026** ("not needed anymore"): the vocal stem's timing
  plus the hand-set starts and "checked by ear" do the job (the idea, for reference: song sections as a map,
  the few points most worth checking by ear, confirmed points as fixed anchors, re-alignment between them).
- **L2 (later).** The user's confirmed songs become a test set to measure accuracy and to compare aligner models on
  his own songs. Candidates noted 31 Oct (from outside reviews): a phoneme-based or singing-trained aligner (DALI),
  a trained voice detector (Silero VAD) and pitch (pYIN) as a sign of quiet / breathy singing, snapping word starts
  to consonant attacks, a per-word confidence score. Skipped on purpose: parsing DAW screenshots, snapping lyrics to
  the beat, a spectrogram to drag by hand.

**UX order agreed 30 Oct 2026 (after the Style tab simplification and an outside UX review).** Do these
before Releases step 2 and the Lyric Sheet, one step each, plan first:
- ✅ (built 30 Oct, to verify) **U1. Simpler font cards (Shape):** each card = picture, name, ✓ when chosen; descriptions and font
  details on hover/click; warnings only on the chosen look, as one plain line; readability over the clips is
  the app's job (it adds the backing by itself when needed), not a setting for the user.
- ✅ (built 30 Oct, to verify) **U2. One big live preview that stays on screen (Shape):** fonts + effect + accent together on the song's
  own clip, updating at once with every choice; replaces the Set effect's small player (as built: the font
  cards keep their small pictures as the visual picker; pointing at a card tries it in the big preview).
  Fix 30 Oct: save buttons under the controls; preview fits narrower windows; long clip names shortened; font pairings as a dropdown with live preview (hover / arrow keys), card thumbnails removed (replaces the U1 card grid).
- **U2b. Storyboard simplified (Shape; added 30 Oct after an outside review):** header = a short summary of
  what the app decided (Pacing, Transitions, Ending, Section + the predicted verdict, e.g. "Ready to
  generate"); the detailed analysis lines folded under "View technical analysis" (no invented "mood": only
  what the app really decides); three clearly labelled tracks Music (taller waveform) / Lyrics / Video (shots
  with thumbnail + short name), same precise timing and dragging; click a lyric line = the preview jumps
  there, a selected shot is highlighted (check what already works, add only what is missing); a shorter
  selected-shot panel ("Shot 5: 01_dress · 5.6 s · speed 0.92× · best moment chosen automatically") with
  "Adjust shot" for in/out, speed and the rest. (31 Oct: Shape is now one page; "Next: Make →", the
  verdict under the viewer, the taller waveform and shots as drop targets are built; what is left is the
  folded analysis, labelled tracks and the shorter shot panel, on the left column.)
- **U3. Review & Post around the videos:** per platform, the approved (else the best) video first, then the
  alternatives; run-by-run history as a secondary view.
- **U4. Clearer wording:** one meaning each for made / ready / approved everywhere (Library, Releases, stages);
  verdict badge "Good · 1 to improve" with the point on hover; a one-line summary before Make starts (videos,
  platforms, length, clips); after generating, go straight to Review; Make's per-run choices clearly marked
  "this run only" vs saved to the song.
- **U5.** Then Releases step 2 (item 5 above) and the Lyric Sheet (item 6).
**Themes (approved by the user 31 Oct 2026, one step each, plan first):**
- ✅ (built 31 Oct, to verify) **T1. Theme foundation + Shape Theme panel** (see Latest steps).
- ✅ (built 31 Oct, to verify) **T1b. Building a theme:** + New theme and the theme editor with Save / Save as new / Cancel (see Latest steps).
- ✅ (built 31 Oct, to verify) **T2. Editable song title + Delete song** (moves to songs\_removed\ with Restore, like Collections).
- ✅ (built 31 Oct, to verify) **T3. Themes page** in the top nav (Library · Themes · Collections · Releases): Canva-style gallery (tall
  preview tiles that play on hover, filter chips) and a theme detail view (big preview on your own song, Use this
  theme, Duplicate / Edit, designer credit, favourite, more like this); create / duplicate / edit / delete (to
  `_removed\` with Restore); the artist's default theme. Library cards show each song's theme.
- **T4. Make:** Compare themes (up to 3); the font and effect dropdowns go; videos show their theme; reactions
  offer to fix the theme.
- Later, inside a theme: text auto-placement and placement presets per format; a **Hook card** and an **End card**
  (styled by the theme; text per song or artist such as "Stream on Spotify" or a link; per platform); a text
  section like Canva's Text panel (font search, brand fonts first, Title / Lyric line / Hook styles as live
  previews, recently used combinations); overlays; cover colours; starter themes; Phone check; drag and
  alignment; theme zip export / import (designers, resale).

**Open decisions (paused 30 Oct 2026, 23:40 — the user is rethinking the strategy; build nothing of this until he decides):**
- ✅ Style tab rebuild: decided and built 31 Oct 2026 as "Shape as one page" (see Latest steps); font
  pairings stay a dropdown.
- Canva: no Canva-style editor (too much, and against the guiding principle). Idea: design looks in Canva and
  import them (.pptx keeps text boxes with font, size, colour, position; SVG outlines text; Canva animations
  and Canva-only fonts don't transfer).
- The user's worry: being frozen in one style. Proposed answer: looks as a growing collection per artist, a look
  is only a starting point per song, "Try 3 looks" in Make, vary looks across a release, a nudge when the last
  posts all used the same look.
Later (not scheduled): Library "Continue working" section, auto-director (after complete looks), collection merge.
Product note: the app is for the user's own use; once fully tested on his own songs he may sell it to other
artists as a one-off purchase installed on their own PC (like Borumi). Not now — but avoid choices that would
block that (hard-coded personal paths, single-artist assumptions).

6. **Lyric Sheet + section retakes** (ideas from Borumi): the song as a page (sections as headed blocks, each
   line with the clip it plays over as a thumbnail; drag a clip onto a line, move it down a line); "Try another
   take" per section with a quick low-res preview, both takes kept. Later: a **clip shopping list** before
   gathering footage (what each section and the Canvas need).

**Targets, checked on every test pass:** the user's time per song (new song → posted Reel) under 15 min;
decisions asked of the user per song under 5, all creative; share of first renders "Ready to post" above 70%.
When a target misses, it decides what to improve next.
