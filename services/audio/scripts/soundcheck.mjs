// Sound Check (12 Dec 2026): technical audit of the masters. Reads the masters only, never changes them.
//   pnpm soundcheck                       every song folder of D:\LifeLyrics\Master (songs already measured are skipped)
//   pnpm soundcheck --only "Wedding Day"  one song (repeat --only for more); --redo measures again
//   pnpm soundcheck rescore               re-applies the hints and Claude's points (no re-measuring)
// Results: workspace\soundcheck\catalog.json and workspace\soundcheck\songs\<song>\ (facts.json, waveform.png, spectrogram.png).
import { spawn } from "node:child_process";
import path from "node:path";
import { serviceDir, venvPython, venvReady } from "./common.mjs";
import { setup } from "./setup.mjs";

if (!venvReady()) setup();
const out = process.env.SOUNDCHECK_OUT || path.resolve(serviceDir, "..", "..", "workspace", "soundcheck");
const args = process.argv.slice(2);
const cmd = args[0] === "rescore" ? ["rescore", "--out", out] : ["catalog", "--out", out, ...args];
const child = spawn(venvPython, ["-m", "app.soundcheck", ...cmd], { cwd: serviceDir, stdio: "inherit" });
child.on("exit", (code) => process.exit(code ?? 1));
