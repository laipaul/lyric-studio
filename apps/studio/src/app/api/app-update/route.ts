// The header's Update button (11 Dec 2026, Paul: "how would i remember all these cmds").
//   GET  → { behind, changes: [subject], state: idle | running | done | failed, log }: how many new versions GitHub has
//          (lyric-studio, where Claude pushes; checked at most every 5 minutes) and how the last update went.
//   POST → starts scripts/app-update.mjs in its own window (it stops this app, updates, rebuilds and starts it again).
import { execFile, spawn } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { connection } from "next/server";

const exec = promisify(execFile);
const ROOT = path.resolve(process.cwd(), "..", "..");
const LOGS = path.join(ROOT, "logs");
const git = async (args: string[]) => (await exec("git", args, { cwd: ROOT, timeout: 30_000, windowsHide: true })).stdout.trim();

let checked: { at: number; behind: number; changes: string[]; error?: string } | null = null;
async function check(force: boolean) {
  if (!force && checked && Date.now() - checked.at < 5 * 60_000) return checked;
  try {
    const remotes = (await git(["remote"])).split(/\s+/);
    const remote = remotes.includes("lyric") ? "lyric" : "origin";
    await git(["fetch", "--quiet", remote, "main"]);
    const range = `HEAD..${remote}/main`;
    const behind = Number(await git(["rev-list", "--count", range])) || 0;
    const changes = behind ? (await git(["log", "--format=%s", "-n", "8", range])).split("\n").filter(Boolean) : [];
    checked = { at: Date.now(), behind, changes };
  } catch (e) {
    checked = { at: Date.now(), behind: 0, changes: [], error: (e as Error).message.split("\n")[0].slice(0, 200) };
  }
  return checked;
}
// The app that answers now was built after the update began, from the newest code: the update did its job, even when
// its own window was closed before it could say so (12 Dec 2026: it stopped after "Stopping Lyric Studio...", Paul
// started the app with the desktop shortcut, and the banner kept saying "Update stopped").
async function runningNewBuild(since: string): Promise<boolean> {
  try {
    const stamp = path.join(process.cwd(), ".next", "lyric-studio-build.txt");
    if (!existsSync(stamp) || statSync(stamp).mtimeMs < Date.parse(since)) return false;
    const commit = readFileSync(stamp, "utf8").trim().split(/\s+/)[1];
    return !!commit && commit === (await git(["rev-parse", "--short", "HEAD"]));
  } catch {
    return false;
  }
}
async function lastRun() {
  const f = path.join(LOGS, "update-status.json");
  if (!existsSync(f)) return { state: "idle" as const, log: "" };
  try {
    const s = JSON.parse(readFileSync(f, "utf8")) as { state: string; at: string };
    const log = existsSync(path.join(LOGS, "update.log")) ? readFileSync(path.join(LOGS, "update.log"), "utf8").split(/\r?\n/).filter(Boolean).slice(-12).join("\n") : "";
    if (s.state !== "done" && (await runningNewBuild(s.at))) return { state: "done", at: s.at, log };
    // A run marked running for over 20 minutes did not finish (the PC slept or the window was closed).
    const stale = s.state === "running" && Date.now() - Date.parse(s.at) > 20 * 60_000;
    return { state: stale ? "failed" : s.state, at: s.at, log };
  } catch {
    return { state: "idle" as const, log: "" };
  }
}

export async function GET(request: Request) {
  await connection();
  const c = await check(new URL(request.url).searchParams.has("now"));
  return Response.json({ behind: c.behind, changes: c.changes, error: c.error ?? null, ...(await lastRun()) }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST() {
  await connection();
  if ((await lastRun()).state === "running") return Response.json({ ok: true, already: true });
  const script = path.join(ROOT, "scripts", "app-update.mjs");
  if (process.platform === "win32") {
    // Started by Windows itself (WMI Win32_Process.Create), so it is no child of this app in any way. 13 Dec 2026: started
    // with "cmd /c start" from here, the update was still killed together with the app by "Stop Lyric Studio" (taskkill
    // of the app's process tree), right after "Stopping Lyric Studio...", and the app stayed down (also 12 Dec).
    const q = (s: string) => s.replace(/'/g, "''");
    const command = [
      `$si = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]7 };`,
      `$r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = '"${q(process.execPath)}" "${q(script)}"'; CurrentDirectory = '${q(ROOT)}'; ProcessStartupInformation = $si };`,
      `exit $r.ReturnValue`,
    ].join(" ");
    const code = await new Promise<number | null>((resolve) => {
      const ps = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", command], { cwd: ROOT, stdio: "ignore", windowsHide: true });
      ps.on("exit", resolve);
      ps.on("error", () => resolve(null));
    });
    if (code !== 0) {
      // WMI refused (rare): the old way, which works when the app is not stopped from under it.
      spawn("cmd.exe", ["/c", "start", '"LyricStudioUpdate"', "/min", `"${process.execPath}"`, `"${script}"`], { cwd: ROOT, detached: true, stdio: "ignore", windowsHide: true, windowsVerbatimArguments: true }).unref();
    }
  } else {
    spawn(process.execPath, [script], { cwd: ROOT, detached: true, stdio: "ignore" }).unref();
  }
  return Response.json({ ok: true });
}
