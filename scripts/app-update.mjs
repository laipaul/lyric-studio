// "Update" inside Lyric Studio (11 Dec 2026, Paul: "how would i remember all these cmds"): the header's Update button
// starts this in its own window, apart from the app (which it stops and starts again). It runs the same update as
// "Get Latest Lyric Studio.cmd" (scripts/update.mjs --from lyric --copy-to origin: your changes kept, keys rescued,
// pnpm install, rebuild, restart) without opening a new window at the end, and writes how it went to
// logs/update-status.json (the button reads it) and every line to logs/update.log.
import { spawn } from "node:child_process";
import { mkdirSync, openSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const logs = path.join(ROOT, "logs");
mkdirSync(logs, { recursive: true });
const status = (state, extra = {}) => writeFileSync(path.join(logs, "update-status.json"), JSON.stringify({ state, at: new Date().toISOString(), pid: process.pid, ...extra }));
status("running");
const out = openSync(path.join(logs, "update.log"), "w");
const child = spawn(process.execPath, [path.join(ROOT, "scripts", "update.mjs"), "--from", "lyric", "--copy-to", "origin"], { cwd: ROOT, stdio: ["ignore", out, out], env: { ...process.env, LYRIC_NO_OPEN: "1" }, windowsHide: true });
child.on("exit", (code) => status(code === 0 ? "done" : "failed", { code }));
