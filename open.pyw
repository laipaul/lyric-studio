"""The one desktop icon of Lyric Studio (31 Dec 2026, Paul: "too many options need tidying up"). A double-click:
  - gets the newest version first when GitHub has one (about 3 minutes, with a note on screen), then opens it;
  - starts the app when it is off, and restarts it when it is stuck (it, or its audio part, no longer answers);
  - otherwise just brings its window to the front.
Work in progress (a video, a take, a bouquet, a scene card, a send to the website) is never stopped: then it only shows
the window. No internet, or an update that fails: the version on this PC opens.
--restart: stops and starts the app whatever its state (never during work). --check: only prints what it would wait for.
It runs scripts/app-update.mjs (the same update as the Update button) and Stop / Start Lyric Studio.cmd.
Test: services/audio/tests/test_open.py
"""
import ctypes
import json
import os
import socket
import sqlite3
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser
from ctypes import wintypes
from contextlib import closing
from pathlib import Path

ROOT, NAME = Path(__file__).resolve().parent, "Lyric Studio"
URL, HIDDEN = "http://127.0.0.1:3000/", 0x08000000
AGAIN = "Use this icon again when it is finished."
EDGE = [Path(rf"C:\{p}\Microsoft\Edge\Application\msedge.exe") for p in ("Program Files (x86)", "Program Files")]


def get(path: str, timeout: float = 15):
    try:
        with urllib.request.urlopen(URL + path, timeout=timeout) as r:
            return json.load(r)
    except (OSError, ValueError):
        return None


def making(tasks: dict | None) -> str:
    """What the Tasks menu (/api/tasks) shows as being made now, in plain words, or nothing. A waiting run is no reason: it is kept."""
    t = tasks or {}
    for r in t.get("runs", []):
        if r.get("status") == "running":
            return f"the videos of “{r.get('title')}”"
    for r in t.get("terminal", []):
        return f"the videos of “{r.get('title')}”"
    for r in t.get("takes", []):
        if r.get("status") == "running":
            return f"a clip for “{r.get('title')}”"
    for r in t.get("cards", []):
        if r.get("status") == "running":
            return f"the pictures of “{r.get('cardName')}”"
    for r in t.get("bouquets", []):
        if r.get("status") == "running":
            return f"the bouquet “{r.get('name')}”"
    return ""


def updating(now: float) -> bool:
    """The Update button's own window is at work (over 20 minutes: it was cut off, as the app itself reads it)."""
    f = ROOT / "logs" / "update-status.json"
    try:
        return json.loads(f.read_text("utf-8"))["state"] == "running" and now - f.stat().st_mtime < 20 * 60
    except (OSError, ValueError, KeyError):
        return False


def busy() -> str:
    if updating(time.time()):
        return f"{NAME} is being updated and restarts by itself. There is nothing to do."
    health = get("api/health", 5)
    if health is None:
        age = serving()
        if age is None:
            return ""        # off
        if age < 360:        # a new version is built first, 1-2 minutes
            return f"{NAME} is still starting. It opens by itself in a minute or two."
        return f"{NAME} is still making a video. {AGAIN}" if rendering() else ""
    if what := making(get("api/tasks")):
        return f"{NAME} is still working on {what}. {AGAIN}"
    # "working": requests at work, such as a send to the website. A page that is just loading is over in a moment.
    for _ in range(10):
        if not (health or {}).get("working"):
            return ""
        time.sleep(1)
        health = get("api/health", 5)
    return f"{NAME} is still sending or saving something. {AGAIN}"


def serving() -> int | None:
    """How many seconds ago the app's own process started, or None when there is none."""
    age = ps("$p = Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' -and $_.CommandLine -match 'app-serve\\.mjs' } | Select-Object -First 1; if ($p) { [int]((Get-Date) - $p.CreationDate).TotalSeconds }").strip()
    return int(age) if age.isdigit() else None


def rendering() -> bool:
    """The page is stuck, but its worker may still be making a video: the list of runs says so (read only)."""
    db = ROOT / "workspace" / "studio.db"
    try:
        with closing(sqlite3.connect(f"{db.as_uri()}?mode=ro", uri=True, timeout=5)) as c:
            return c.execute("select count(*) from make_run where status = 'running'").fetchone()[0] > 0
    except sqlite3.Error:
        return False


def stuck() -> bool:
    """The page does not answer, or the audio part is gone. A slow answer is not stuck: three tries."""
    for i in range(3):
        if i:
            time.sleep(2)
        if get("api/health", 5) is not None and listening(8001):
            return False
    return True


def listening(port: int) -> bool:
    try:
        with socket.create_connection(("127.0.0.1", port), timeout=3):
            return True
    except TimeoutError:
        return True      # there, only busy
    except OSError:
        return False


def git(*args: str, timeout: float = 20) -> str | None:
    try:
        r = subprocess.run(["git", "-c", "credential.interactive=never", *args], cwd=ROOT, capture_output=True, text=True, errors="replace", timeout=timeout,
                           stdin=subprocess.DEVNULL, creationflags=HIDDEN, env={**os.environ, "GIT_TERMINAL_PROMPT": "0"})
    except (OSError, subprocess.TimeoutExpired):
        return None
    return r.stdout.strip() if r.returncode == 0 else None


def new_version() -> bool:
    """GitHub has a newer version that can simply be put on top. No internet, or work of Claude's not sent yet: no."""
    if git("rev-parse", "--abbrev-ref", "HEAD") != "main":
        return False
    remote = "lyric" if "lyric" in (git("remote") or "").split() else "origin"
    if git("fetch", "--quiet", remote, "main") is None:
        return False
    ahead, _, behind = (git("rev-list", "--left-right", "--count", "HEAD...FETCH_HEAD") or "0\t0").partition("\t")
    return ahead == "0" and behind not in ("", "0")


def to_build() -> bool:
    """The code on this PC is newer than the last build: Start builds it first, which takes a few minutes."""
    try:
        code = subprocess.run(["node", str(ROOT / "scripts" / "app-version.mjs")], cwd=ROOT, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=30, creationflags=HIDDEN).stdout.split()
        built = (ROOT / "apps" / "studio" / ".next" / "lyric-studio-build.txt").read_text("utf-8").split()
    except (OSError, subprocess.TimeoutExpired):
        return False
    return bool(code and built) and code[0] != built[0]


def update() -> bool:
    r = subprocess.run(["node", str(ROOT / "scripts" / "app-update.mjs")], cwd=ROOT, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=HIDDEN)
    try:
        return r.returncode == 0 and json.loads((ROOT / "logs" / "update-status.json").read_text("utf-8"))["state"] == "done"
    except (OSError, ValueError, KeyError):
        return False


def ps(script: str) -> str:
    return subprocess.run(["powershell", "-NoProfile", "-Command", script], capture_output=True, text=True, errors="replace", creationflags=HIDDEN).stdout


def say(text: str, icon: int = 0x40) -> None:
    ctypes.windll.user32.MessageBoxW(0, text, NAME, icon | 0x10000)


def note(text: str) -> None:
    """A message that does not hold up the work; it goes away by itself when the app opens."""
    threading.Thread(target=say, args=(text,), daemon=True).start()


def forget_old_pid() -> None:
    """After the PC was switched off, logs\\lyric-studio.pid still names a number that another program may have now: Stop would end that one."""
    f = ROOT / "logs" / "lyric-studio.pid"
    pid = f.read_text().strip() if f.exists() else ""
    if pid and not (pid.isdigit() and "app-serve.mjs" in ps(f"(Get-CimInstance Win32_Process -Filter 'ProcessId={pid}').CommandLine")):
        f.unlink()


def windows() -> list[int]:
    """Its own windows (the title is exactly the app's name; a browser tab adds the browser's)."""
    user, found = ctypes.windll.user32, []

    @ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    def each(h, _):
        title, kind = ctypes.create_unicode_buffer(200), ctypes.create_unicode_buffer(100)
        user.GetWindowTextW(h, title, 200)
        user.GetClassNameW(h, kind, 100)
        if user.IsWindowVisible(h) and title.value == NAME and kind.value.startswith("Chrome_WidgetWin"):
            found.append(h)
        return True

    user.EnumWindows(each, 0)
    return found


def show() -> None:
    user = ctypes.windll.user32
    if h := next(iter(windows()), 0):
        if user.IsIconic(h):
            user.ShowWindow(h, 9)
        user.SetForegroundWindow(h)
    elif edge := next((e for e in EDGE if e.exists()), None):
        subprocess.Popen([str(edge), "--app=http://localhost:3000"])
    else:
        webbrowser.open("http://localhost:3000")


def close_windows() -> None:
    """They still show the old page."""
    found = windows()
    for h in found:
        ctypes.windll.user32.PostMessageW(h, 0x10, 0, 0)
    if found:
        time.sleep(1.5)   # it can still save what was just typed


def run(name: str, *args: str) -> int:
    """One of the .cmd files, minimised like the Lyric Studio icon; no input (<nul), so a "pause" never keeps it waiting unseen.
    Not stdin=DEVNULL: from pythonw that gives the .cmd a broken output and its first "echo" ends it."""
    look = subprocess.STARTUPINFO()
    look.dwFlags, look.wShowWindow = subprocess.STARTF_USESHOWWINDOW, 7
    line = " ".join([f'"{ROOT / name}"', *args, "<nul"])
    return subprocess.run(f'cmd /d /s /c "{line}"', cwd=ROOT, startupinfo=look, creationflags=0x10, env={**os.environ, "LYRIC_NO_OPEN": "1"}).returncode


def restart() -> bool:
    close_windows()
    forget_old_pid()
    run("Stop Lyric Studio.cmd", "quiet")
    return run("Start Lyric Studio.cmd") == 0


def main() -> int:
    if "--check" in sys.argv:
        print(busy() or "nothing to wait for")
        return 0
    lock = ctypes.WinDLL("kernel32", use_last_error=True)
    lock.CreateMutexW(None, False, "LyricStudioRestart")
    if ctypes.get_last_error() == 183:   # a second double-click while the first is at work
        say(f"{NAME} is already on its way. It opens by itself.")
        return 0
    why = busy()
    if "--restart" in sys.argv:
        if why:
            say(why)
            return 1
        ok = restart()
    elif why:
        if get("api/health", 5) is None:     # starting, or being updated
            say(why)
            return 1
        ok = True                            # at work: only show it
    else:
        ok = open_app()
    if not ok:
        say(f"{NAME} did not start. Please tell Claude.", 0x10)
        return 1
    show()
    return 0


def open_app() -> bool:
    if new_version():
        note(f"A new version of {NAME} is being installed. It opens by itself in about 3 minutes.")
        close_windows()
        forget_old_pid()
        if update():
            return True
        note("The new version could not be installed, so the one on this PC opens. Please tell Claude.")
    if to_build():
        note(f"{NAME} is getting its new version ready. It opens by itself in a few minutes.")
        return restart()
    if serving() is None or stuck():
        return restart()
    return True                              # on, answering and current


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:   # no black window here: without this a fault would show nothing at all
        say(f"{NAME} could not be opened: {e!r}. Please tell Claude.", 0x10)
        sys.exit(1)
