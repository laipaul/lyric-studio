// "Preview on card" (11 Dec 2026, Paul: "i can't judge by pictures only i need to see the full user experience").
// The real love card and the real flowers picker of lifelyricsmusic.com, shown inside Lyric Studio with a bouquet's
// pictures and videos from here instead of the site's: the live page is fetched, a <base> makes its scripts, styles,
// song preview and fonts load from the site, and only the bouquet data (and, for a weekly collection, the picker's
// week) is replaced. Nothing is sent to the website and the live card does not change.
// Videos are a preview of what the card could do (the live card shows pictures only): the Opening clip plays when the
// bouquet is opened, then the card goes on as usual; the Loop replaces the open bouquet's picture.
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";

import { CLIPS, latest, usable, WEB_VIEWS, type BouquetFile, type ClipKind, type Version, type WebView, type Week } from "../bouquets";
import { SITE_SONGS } from "../bouquets";
import { bouquetDir, listCompare, painterFor, readBouquet, siteReader, viewFile, webCutFrom } from "./bouquets";

export const CARD_SITE = "https://lifelyricsmusic.com";
export const cardSite = (env: NodeJS.ProcessEnv = process.env) => (env.BOUQUET_CARD_SITE?.trim() || CARD_SITE).replace(/\/+$/, "");

// ---- what a card shows -------------------------------------------------------------------------------------------

// A variant: "v<n>" (that version's pictures and chosen videos; "v<n>@<k>" with its Opening take k), "use" (the version in use) or "compare:<file>" (a
// picture to compare as the open bouquet, cut out on first use; wrapped and half-open stay the version in use's).
export type CardPictures = { name: string; petal: string; pictures: Partial<Record<WebView, string>>; sharp?: Partial<Record<WebView, string>>; clips: Partial<Record<ClipKind, { file: string; poster: string }>>; label: string };

function versionPictures(wsDir: string, b: BouquetFile, v: Version, openingTake?: number): Pick<CardPictures, "pictures" | "clips" | "sharp"> {
  const pictures: CardPictures["pictures"] = {};
  const sharp: CardPictures["sharp"] = {};
  for (const view of WEB_VIEWS) {
    const f = viewFile(wsDir, b.slug, v, view);
    if (f) pictures[view] = f.rel;
    if (existsSync(path.join(bouquetDir(wsDir, b.slug), `v${v.n}`, `${view}_cut2x.webp`))) sharp[view] = `v${v.n}/${view}_cut2x.webp`;
  }
  const clips: CardPictures["clips"] = {};
  for (const c of CLIPS) {
    const k = c.id === "opening" && openingTake ? openingTake : v.chosenClips?.[c.id];
    const clip = (v.clips ?? []).find((x) => x.kind === c.id && x.k === k);
    if (clip) clips[c.id] = { file: `v${v.n}/${clip.file}`, poster: `v${v.n}/${clip.poster}` };
  }
  return { pictures, clips, sharp };
}

export async function cardPictures(wsDir: string, slug: string, variant: string, env: NodeJS.ProcessEnv = process.env): Promise<CardPictures> {
  const b = readBouquet(wsDir, slug);
  const base = { name: b.name, petal: b.petal };
  // v<n>@<k>: that version with its Opening take k (to compare one video model against another on the card).
  const m = /^v(\d+)(?:@(\d+))?$/.exec(variant);
  if (m) {
    const v = b.versions.find((x) => x.n === Number(m[1]));
    if (!v) throw new Error(`${b.name} has no v${m[1]}.`);
    return { ...base, ...versionPictures(wsDir, b, v, m[2] ? Number(m[2]) : undefined), label: `v${v.n}${v.status === "locked" ? "" : " draft"}${m[2] ? ` · Opening take ${m[2]}` : ""}` };
  }
  if (variant.startsWith("compare:")) {
    const pic = listCompare(wsDir, slug).find((x) => x.file === variant.slice(8));
    if (!pic) throw new Error("That picture to compare is not there any more.");
    const cut = path.join(bouquetDir(wsDir, slug), "compare", ".cut", `${path.basename(pic.file).replace(/\.[^.]+$/, "")}.webp`);
    if (!existsSync(cut)) {
      mkdirSync(path.dirname(cut), { recursive: true });
      await webCutFrom(path.join(bouquetDir(wsDir, slug), pic.file), cut, painterFor(env));
    }
    const own = versionPictures(wsDir, b, usable(b));
    return { ...base, pictures: { ...own.pictures, open: path.relative(bouquetDir(wsDir, slug), cut).split(path.sep).join("/") }, sharp: { ...own.sharp, open: undefined }, clips: {}, label: pic.label };
  }
  const v = variant === "latest" ? latest(b) : usable(b);
  return { ...base, ...versionPictures(wsDir, b, v), label: `v${v.n}` };
}

// ---- the live page -------------------------------------------------------------------------------------------------

const pages = new Map<string, { at: number; html: string }>();
export async function livePage(url: string, f: typeof fetch = (...a) => globalThis.fetch(...a)): Promise<string> {
  const hit = pages.get(url);
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit.html;
  let r: Response;
  try {
    r = await f(url, { headers: { "User-Agent": "LyricStudio-preview" } });
  } catch {
    throw new Error(`The website cannot be reached (${new URL(url).host}). Check the internet connection and try again.`);
  }
  if (r.status === 404) throw new Error(`The website has no page ${new URL(url).pathname}: is the song published?`);
  if (!r.ok) throw new Error(`The website answered ${r.status} for ${new URL(url).pathname}.`);
  const html = await r.text();
  pages.set(url, { at: Date.now(), html });
  return html;
}

const jsonIn = (html: string, cls: string): { start: number; end: number; data: unknown } | null => {
  const open = new RegExp(`<script type="application/json" class="${cls}">`).exec(html);
  if (!open) return null;
  const start = open.index + open[0].length;
  const end = html.indexOf("</script>", start);
  try {
    return { start, end, data: JSON.parse(html.slice(start, end)) };
  } catch {
    return null;
  }
};
const scriptJson = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");
const withBase = (html: string, pageUrl: string) => html.replace(/<head([^>]*)>/i, `<head$1><base href="${pageUrl}">`);

// The card's own data for a bouquet: { n, p, closed, half, open } (the site's bouquetData), from Studio's files.
export type CardBouquet = { n: string; p: string; closed: string; half: string; open: string };
export const cardBouquet = (c: CardPictures, fileUrl: (rel: string) => string): CardBouquet => {
  const open = c.pictures.open ?? c.pictures.half ?? c.pictures.closed ?? "";
  return { n: c.name, p: c.petal, closed: fileUrl(c.pictures.closed ?? open), half: fileUrl(c.pictures.half ?? open), open: fileUrl(open) };
};

// The love card (/songs/<song>/for/) with this bouquet: the site's page, its bouquet data replaced, and the videos.
export function patchCard(html: string, o: { pageUrl: string; slug: string; bouquet: CardBouquet; sharp?: Record<string, string>; opening?: string | null; openingPoster?: string | null; loop?: string | null }): string {
  const j = jsonIn(html, "bouquets");
  if (!j) throw new Error("The card on the website has changed shape (no bouquet data found): tell Claude.");
  const all = { ...(j.data as Record<string, unknown>), [o.slug]: o.bouquet };
  let out = html.slice(0, j.start) + scriptJson(all) + html.slice(j.end);
  out = withBase(out, o.pageUrl);
  return out.replace(/<\/body>/i, `${sharpScript(o.sharp ?? {})}${clipScript({ opening: o.opening ?? null, poster: o.openingPoster ?? null, loop: o.loop ?? null, open: o.bouquet.open })}</body>`);
}

// Preview of the sharp copies: each bouquet picture gets its 1620 x 1820 copy for high-resolution screens (srcset 2x),
// as the website would with it. sharp: the 810 x 910 picture's address → the sharp copy's.
function sharpScript(sharp: Record<string, string>): string {
  if (!Object.keys(sharp).length) return "";
  return `<script>(function(){var S=${scriptJson(sharp)};function fix(im){var s=im.getAttribute('src');if(S[s]){var v=s+' 1x, '+S[s]+' 2x';if(im.getAttribute('srcset')!==v)im.setAttribute('srcset',v)}else if(im.hasAttribute('srcset'))im.removeAttribute('srcset')}
function all(){document.querySelectorAll('img[data-bq]').forEach(fix)}new MutationObserver(function(l){for(var r of l)if(r.target.tagName==='IMG'&&r.target.hasAttribute('data-bq'))fix(r.target)}).observe(document.documentElement,{subtree:true,attributes:true,attributeFilter:['src']});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',all);else all()})();</script>`;
}

// Preview only: the Opening video plays inside the bouquet when it is opened, then the card goes on; the Loop takes
// the open bouquet's place. Runs after the site's own script.
// After the Opening video the card goes on with the open picture only: the site copies the bouquet into its opening
// scene (and would show the wrapped first frame of the video, and fade closed -> half -> open a second time), so all
// three pictures are the open one until Replay.
function clipScript(c: { opening: string | null; poster: string | null; loop: string | null; open: string }): string {
  if (!c.opening && !c.loop) return "";
  // The videos are painted on charcoal: "lighten" lets the card's own background show through the dark around the
  // flowers, and a soft edge hides the frame.
  return `<style>.studio-clip{display:block;width:100%;height:auto;max-width:100%;object-fit:contain;mix-blend-mode:lighten;filter:contrast(1.15);-webkit-mask-image:radial-gradient(ellipse 72% 70% at 50% 50%,#000 62%,transparent 100%);mask-image:radial-gradient(ellipse 72% 70% at 50% 50%,#000 62%,transparent 100%)}.bq .studio-clip{position:absolute;inset:0;width:100%;height:100%;mix-blend-mode:normal;opacity:0}.bq.studio-playing{mix-blend-mode:lighten}.bq.studio-playing .studio-clip{opacity:1}</style><script>(function(){var C=${scriptJson(c)};
function vid(src,poster){var v=document.createElement('video');v.src=src;if(poster)v.poster=poster;v.muted=true;v.playsInline=true;v.setAttribute('playsinline','');v.preload='auto';v.className='studio-clip';return v}
function go(){var g=document.querySelector('[data-giftpage]');if(!g)return;
if(C.loop){var im=g.querySelector('.g-flowers');if(im){var lv=vid(C.loop);lv.loop=true;lv.autoplay=true;lv.className+=' '+im.className;im.style.display='none';im.after(lv);new MutationObserver(function(){if(!g.querySelector('.g-open').hidden)lv.play().catch(function(){})}).observe(g.querySelector('.g-open'),{attributes:true})}}
if(C.opening){var bq=g.querySelector('.bq');if(!bq)return;var ov=vid(C.opening,C.poster);bq.style.position='relative';bq.append(ov);var done=false,busy=false;
g.addEventListener('click',function(e){var t=e.target.closest('[data-open]');if(!t||done)return;e.preventDefault();e.stopImmediatePropagation();if(busy)return;busy=true;
bq.classList.add('studio-playing');for(var i of bq.querySelectorAll('img'))i.style.visibility='hidden';ov.currentTime=0;ov.play().catch(function(){});
ov.onended=function(){done=true;for(var i of bq.querySelectorAll('img')){if(!i.dataset.studioSrc)i.dataset.studioSrc=i.getAttribute('src')||'';i.src=C.open;i.style.visibility=''}ov.remove();bq.classList.remove('studio-playing');t.click()}},true);
var again=g.querySelector('[data-again]');if(again)again.addEventListener('click',function(){done=false;busy=false;for(var i of bq.querySelectorAll('img')){if(i.dataset.studioSrc){i.src=i.dataset.studioSrc;delete i.dataset.studioSrc}i.style.visibility=''}ov.currentTime=0;if(!ov.isConnected)bq.append(ov)},true)}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go()})();</script>`;
}

// The song page (/songs/<song>/) with its flowers picker showing a weekly collection as this week's: the week's
// bouquets with Studio's pictures (the ones not on the site yet are added), "Preview the gift" opening Studio's card.
export function patchPicker(html: string, o: { pageUrl: string; week: Week; bouquets: Record<string, CardBouquet & { thumb: string; meaning: string }>; cardUrl: (slug: string) => string }): string {
  const wk = jsonIn(html, "weekly");
  if (!wk) throw new Error("The song page on the website has no flowers picker (no weekly data found): tell Claude.");
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const mon = new Date(today);
  mon.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const day = `${mon.getFullYear()}-${String(mon.getMonth() + 1).padStart(2, "0")}-${String(mon.getDate()).padStart(2, "0")}`;
  const data = wk.data as { weeks?: { w: string; n: string; s: string; b: string[] }[]; fb?: string[] };
  const weeks = [{ w: day, n: o.week.name || "This week", s: o.week.story || "", b: o.week.bouquets }, ...(data.weeks ?? []).filter((w) => w.w > day)];
  let out = html.slice(0, wk.start) + scriptJson({ ...data, weeks }) + html.slice(wk.end);
  const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  // Each bouquet's choice in the picker: its pictures replaced, or added under See all.
  const added: string[] = [];
  for (const [slug, b] of Object.entries(o.bouquets)) {
    const label = new RegExp(`<label class="fl" data-fl="${slug}"[^>]*>[\\s\\S]*?</label>`).exec(out);
    const html1 = `<label class="fl" data-fl="${esc(slug)}"><input type="radio" name="flowers" value="${esc(slug)}" data-open="${esc(b.open)}" data-name="${esc(b.n)}"><img src="${esc(b.thumb)}" alt="" width="240" height="270" loading="lazy"><b>${esc(b.n)}</b>${b.meaning ? `<span>${esc(b.meaning)}</span>` : ""}</label>`;
    if (label) out = out.slice(0, label.index) + html1 + out.slice(label.index + label[0].length);
    else added.push(html1);
  }
  if (added.length) out = out.replace(/(<details class="fl-more"[^>]*>[\s\S]*?<div class="fl-row">)/, `$1${added.join("")}`);
  out = withBase(out, o.pageUrl);
  // The composer's own card preview and its links: Studio's card with these bouquets.
  const map = Object.fromEntries(Object.keys(o.bouquets).map((s) => [s, o.cardUrl(s)]));
  return out.replace(/<\/body>/i, `<script>(function(){var M=${scriptJson(map)};var re=/\\/songs\\/[^/]+\\/for\\/?(#.*)?$/;
function fix(fr){var s=fr.getAttribute('src')||'';var m=re.exec(s);if(!m)return;var b='';try{var p=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob((/m=([A-Za-z0-9_-]+)/.exec(s)||[])[1].replace(/-/g,'+').replace(/_/g,'/')),function(c){return c.charCodeAt(0)})));b=p.b||''}catch(e){}
var u=M[b];if(u&&s.indexOf(u)!==0)fr.setAttribute('src',u+(m[1]||''))}
new MutationObserver(function(l){for(var r of l)if(r.target.tagName==='IFRAME')fix(r.target)}).observe(document.body,{subtree:true,attributes:true,attributeFilter:['src']})})();</script></body>`);
}

// The website's songs that can be sent (content/songs, read like Import): Wedding Day first, then by title. "lines":
// the song has personal lines (the verse with the name), so the card's message uses the first one.
export type CardSong = { slug: string; title: string; lines: boolean };
export async function cardSongs(wsDir: string, env: NodeJS.ProcessEnv = process.env): Promise<CardSong[]> {
  const reader = siteReader(wsDir, env);
  const out: CardSong[] = [];
  for (const p of (await reader.list(SITE_SONGS)).filter((x) => x.endsWith(".json"))) {
    try {
      const j = JSON.parse(String(await reader.read(p))) as Record<string, unknown>;
      if (j.sendMessage === false || typeof j.slug !== "string") continue;
      out.push({ slug: j.slug, title: String(j.title ?? j.slug), lines: !!String(j.personalLines ?? "").trim() });
    } catch {
      // a song file that does not read is left out
    }
  }
  return out.sort((a, b) => Number(b.slug === "wedding-day") - Number(a.slug === "wedding-day") || a.title.localeCompare(b.title));
}

export const songCardUrl = (site: string, song: string) => `${site}/songs/${encodeURIComponent(song)}/for/`;
export const songPageUrl = (site: string, song: string) => `${site}/songs/${encodeURIComponent(song)}/`;
export { readBouquet };
