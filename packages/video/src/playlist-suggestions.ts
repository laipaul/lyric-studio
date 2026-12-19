// The ten moment playlists suggested on 19 Dec 2026 from the Moments of life map (only songs live on the website then),
// refined with Paul's adviser: launch five first (launch: true), keep the others as drafts. "Add the suggested drafts"
// on the Playlists page makes each one that is not there yet, with its songs in this order; nothing is sent until
// Paul presses Send to website. Songs are found by title in the Library.
export type PlaylistAudience = "someone" | "me" | "both";
export type PlaylistSuggestion = { name: string; moments: string[]; audience: PlaylistAudience; intro: string; launch: boolean; songs: string[] };

export const PLAYLIST_SUGGESTIONS: PlaylistSuggestion[] = [
  {
    name: "I Love You",
    moments: ["Love"],
    audience: "someone",
    intro: "For all the little things I feel and sometimes forget to say.",
    launch: true,
    songs: ["All Of You", "Love Letter", "A Heart For Two", "Angel In The Light", "All I Know Is Mahal Kita", "Let It Be Love"],
  },
  {
    name: "Our Wedding Day",
    moments: ["Wedding"],
    audience: "someone",
    intro: "From the morning of the wedding to the last dance of the night.",
    launch: true,
    songs: ["Wedding Day", "Something About You And Me", "Just Your Hand", "If You Love Her", "We're Beautiful"],
  },
  {
    name: "Still Choosing You",
    moments: ["Anniversary", "Love"],
    audience: "someone",
    intro: "After all these years, it’s still you.",
    launch: true,
    songs: ["More Than I Do", "The Silent Prayer", "We Keep Going", "We Danced Alone", "Something About You And Me", "Just Your Hand"],
  },
  {
    name: "I'm Here For You",
    moments: ["Hard days", "Comfort"],
    audience: "both",
    intro: "Sometimes there’s nothing to say. Just someone to be there.",
    launch: true,
    songs: ["I'll Be There", "Let My Love Carry You", "I Am Still Here", "This Mad World", "For The Lost & Broken Souls"],
  },
  {
    name: "In Loving Memory",
    moments: ["In loving memory"],
    audience: "both",
    intro: "For those who are no longer here, and yet never really leave us.",
    launch: true,
    songs: ["Echoes Of Grace", "Beyond The Sky", "I Feel You In My Heart", "Here With Me", "Afternoon Dream"],
  },
  {
    name: "Will You Marry Me",
    moments: ["Proposal", "Love"],
    audience: "someone",
    intro: "For the question you have been carrying in your pocket.",
    launch: false,
    songs: ["Promise Me", "It Was You", "I Finally Found You", "Marry Me If"],
  },
  {
    name: "Missing You",
    moments: ["Missing you", "Long distance"],
    audience: "someone",
    intro: "For the miles between us, and the nights they feel longest.",
    launch: false,
    songs: ["Thinking Of You", "All I Know Is Mahal Kita", "Hujan In Jakarta", "A Place Called Home"],
  },
  {
    name: "Words I Never Said",
    moments: ["Secret love"],
    audience: "someone",
    intro: "For the feelings that stayed quiet for too long.",
    launch: false,
    songs: ["This Was Always Yours", "Shape Of Silence", "Familiar Strangers", "Don't Let Me Go"],
  },
  {
    name: "Healing A Broken Heart",
    moments: ["Heartbreak", "Healing"],
    audience: "me",
    intro: "For the days it still hurts, and the morning it starts to hurt a little less.",
    launch: false,
    songs: ["I'm Not Okay Today", "Me And My Broken Heart (Revisited)", "Not Happy But Not Sad", "Let's Say Goodbye", "My Heart Will Love Again"],
  },
  {
    name: "Lonely Nights",
    moments: ["Lonely nights"],
    audience: "me",
    intro: "For the late hours when nobody is there to hear it but you.",
    launch: false,
    songs: ["I'm The Girl Next Door", "Maybe It Was Me", "I Feel And I'm Here"],
  },
];

// Titles compared without case, quotes, "&"/"and" and a trailing "(Revisited)"-style part, so "Im Not Okay Today" or
// "Me And My Broken Heart" in the Library still match.
export const titleKey = (t: string) =>
  t
    .toLowerCase()
    .replace(/[’'`]/g, "")
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
export const baseTitleKey = (t: string) => titleKey(t.replace(/\s*\([^)]*\)\s*$/, ""));

export const AUDIENCES: { value: PlaylistAudience; label: string }[] = [
  { value: "someone", label: "For someone" },
  { value: "me", label: "For myself" },
  { value: "both", label: "Both" },
];
