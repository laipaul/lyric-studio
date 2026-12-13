// Paul's YouTube channel, read-only (13 Dec 2026): after he uploads a lyric video in YouTube Studio, the app finds it
// on his channel and puts its link in the song's links. Nothing is uploaded from here yet: Google locks every video
// uploaded through the API private until the app passes Google's audit (then the upload step comes).
//
// Sign-in: Google's "Desktop app" OAuth client that Paul makes in his own Google Cloud project, saved as
// WORKSPACE_DIR\youtube\client.json (any client_secret*.json there works too). Connect opens Google's consent page;
// Google sends the browser back to this app (http://localhost:<port>/api/youtube/callback, allowed for desktop clients),
// and the refresh token is kept in WORKSPACE_DIR\youtube\token.json (the workspace is never committed). Scope:
// youtube.readonly only.
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

import type { ChannelVideo } from "../youtube-publish";

export const YOUTUBE_SCOPE = "https://www.googleapis.com/auth/youtube.readonly";
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const API = "https://www.googleapis.com/youtube/v3";

type Client = { client_id: string; client_secret: string };
type Token = { refresh_token: string; access_token?: string; expires_at?: number; channel?: { id: string; title: string } };

export const youtubeDir = (workspaceDir: string) => path.join(workspaceDir, "youtube");
const tokenFile = (dir: string) => path.join(youtubeDir(dir), "token.json");
const pendingFile = (dir: string) => path.join(youtubeDir(dir), "pending.json");

function readJson<T>(file: string): T | null {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as T;
  } catch {
    return null;
  }
}

function writeJson(file: string, data: unknown) {
  mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(data, null, 2));
  renameSync(tmp, file);
}

// The OAuth client Paul downloaded from Google Cloud: client.json, else the newest client_secret*.json.
export function readClient(workspaceDir: string): Client | null {
  const dir = youtubeDir(workspaceDir);
  if (!existsSync(dir)) return null;
  const names = ["client.json", ...readdirSync(dir).filter((n) => /^client_secret.*\.json$/i.test(n)).sort().reverse()];
  for (const n of names) {
    const raw = readJson<{ installed?: Client; web?: Client } & Partial<Client>>(path.join(dir, n));
    const c = raw?.installed ?? raw?.web ?? (raw?.client_id ? (raw as Client) : null);
    if (c?.client_id && c.client_secret) return { client_id: c.client_id, client_secret: c.client_secret };
  }
  return null;
}

export type YouTubeStatus = { folder: string; client: boolean; connected: boolean; channel: { id: string; title: string } | null };

export function youtubeStatus(workspaceDir: string): YouTubeStatus {
  const token = readJson<Token>(tokenFile(workspaceDir));
  return { folder: youtubeDir(workspaceDir), client: !!readClient(workspaceDir), connected: !!token?.refresh_token, channel: token?.channel ?? null };
}

const b64url = (b: Buffer) => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

// Google's consent page for this app (PKCE + state, offline access so a refresh token comes back).
export function connectUrl(workspaceDir: string, redirectUri: string): string {
  const client = readClient(workspaceDir);
  if (!client) throw new Error(`No Google OAuth client yet: save the "Desktop app" client JSON from Google Cloud in ${youtubeDir(workspaceDir)} as client.json.`);
  const state = b64url(randomBytes(16));
  const verifier = b64url(randomBytes(32));
  writeJson(pendingFile(workspaceDir), { state, verifier, redirectUri, at: Date.now() });
  const q = new URLSearchParams({
    client_id: client.client_id,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: YOUTUBE_SCOPE,
    access_type: "offline",
    prompt: "consent",
    state,
    code_challenge: b64url(createHash("sha256").update(verifier).digest()),
    code_challenge_method: "S256",
  });
  return `${AUTH_URL}?${q}`;
}

async function tokenRequest(body: Record<string, string>): Promise<{ access_token: string; expires_in: number; refresh_token?: string }> {
  const r = await fetch(TOKEN_URL, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body) });
  const j = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; refresh_token?: string; error?: string; error_description?: string };
  if (!r.ok || !j.access_token) {
    if (j.error === "invalid_grant") throw new Error("Google no longer accepts the saved sign-in: connect YouTube again.");
    throw new Error(`Google sign-in failed: ${j.error_description ?? j.error ?? r.status}`);
  }
  return { access_token: j.access_token, expires_in: j.expires_in ?? 3600, refresh_token: j.refresh_token };
}

// Google sent the browser back with ?code&state: swap the code for tokens and remember the channel.
export async function finishConnect(workspaceDir: string, code: string, state: string): Promise<{ id: string; title: string }> {
  const pending = readJson<{ state: string; verifier: string; redirectUri: string; at: number }>(pendingFile(workspaceDir));
  if (!pending || pending.state !== state || Date.now() - pending.at > 15 * 60_000) throw new Error("This sign-in link is old: click Connect YouTube again.");
  const client = readClient(workspaceDir);
  if (!client) throw new Error("The Google OAuth client file is missing.");
  const t = await tokenRequest({ code, client_id: client.client_id, client_secret: client.client_secret, redirect_uri: pending.redirectUri, grant_type: "authorization_code", code_verifier: pending.verifier });
  if (!t.refresh_token) throw new Error("Google sent no refresh token: remove Lyric Studio's access in your Google account, then connect again.");
  const token: Token = { refresh_token: t.refresh_token, access_token: t.access_token, expires_at: Date.now() + (t.expires_in - 60) * 1000 };
  writeJson(tokenFile(workspaceDir), token);
  writeJson(pendingFile(workspaceDir), {});
  const channel = await myChannel(workspaceDir);
  writeJson(tokenFile(workspaceDir), { ...readJson<Token>(tokenFile(workspaceDir)), channel: { id: channel.id, title: channel.title } });
  return channel;
}

async function accessToken(workspaceDir: string): Promise<string> {
  const token = readJson<Token>(tokenFile(workspaceDir));
  if (!token?.refresh_token) throw new Error("YouTube is not connected yet.");
  if (token.access_token && token.expires_at && token.expires_at > Date.now()) return token.access_token;
  const client = readClient(workspaceDir);
  if (!client) throw new Error("The Google OAuth client file is missing.");
  const t = await tokenRequest({ refresh_token: token.refresh_token, client_id: client.client_id, client_secret: client.client_secret, grant_type: "refresh_token" });
  writeJson(tokenFile(workspaceDir), { ...token, access_token: t.access_token, expires_at: Date.now() + (t.expires_in - 60) * 1000, ...(t.refresh_token ? { refresh_token: t.refresh_token } : {}) });
  return t.access_token;
}

async function get<T>(workspaceDir: string, pathAndQuery: string): Promise<T> {
  const r = await fetch(`${API}/${pathAndQuery}`, { headers: { Authorization: `Bearer ${await accessToken(workspaceDir)}` } });
  const j = (await r.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!r.ok) throw new Error(`YouTube said: ${j.error?.message ?? r.status}`);
  return j;
}

async function myChannel(workspaceDir: string): Promise<{ id: string; title: string; uploads: string }> {
  const j = await get<{ items?: { id: string; snippet: { title: string }; contentDetails: { relatedPlaylists: { uploads: string } } }[] }>(workspaceDir, "channels?part=snippet,contentDetails&mine=true");
  const c = j.items?.[0];
  if (!c) throw new Error("This Google account has no YouTube channel: connect with the account that owns the Life Lyrics channel.");
  return { id: c.id, title: c.snippet.title, uploads: c.contentDetails.relatedPlaylists.uploads };
}

// The channel's latest uploads (private, unlisted and scheduled ones too: the owner sees them), newest first.
// 1 quota unit per page of 50; `pages` pages at most.
export async function recentUploads(workspaceDir: string, pages = 4): Promise<ChannelVideo[]> {
  const { uploads } = await myChannel(workspaceDir);
  const out: ChannelVideo[] = [];
  let pageToken = "";
  for (let i = 0; i < pages; i++) {
    type Item = { snippet: { title: string; publishedAt: string; resourceId: { videoId: string }; thumbnails?: { medium?: { url: string } } }; status?: { privacyStatus?: string } };
    const j = await get<{ items?: Item[]; nextPageToken?: string }>(workspaceDir, `playlistItems?part=snippet,status&maxResults=50&playlistId=${encodeURIComponent(uploads)}${pageToken ? `&pageToken=${pageToken}` : ""}`);
    for (const it of j.items ?? []) out.push({ id: it.snippet.resourceId.videoId, title: it.snippet.title, publishedAt: it.snippet.publishedAt, privacy: it.status?.privacyStatus, thumbnail: it.snippet.thumbnails?.medium?.url });
    if (!j.nextPageToken) break;
    pageToken = j.nextPageToken;
  }
  return out.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}
