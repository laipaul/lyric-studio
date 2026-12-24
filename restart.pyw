"""The desktop icon "Restart Lyric Studio" (24 Dec 2026, like Podcast Studio's and Production Studio's): stops Lyric Studio
and nothing else, starts it again and opens it in its own window. Not running: it only starts it.
Never while something is being made (a video, a take, a bouquet, a scene card), sent to the website, or updated.
It uses "Stop Lyric Studio.cmd" and "Start Lyric Studio.cmd", so it gets no new code (that is the Update button).
--check only prints what it would wait for. Test: services/audio/tests/test_restart.py
"""
import ctypes
import json
import subprocess
import sys
import time
import urllib.request
from ctypes import wintypes
from pathlib import Path

ROOT, NAME = Path(__file__).resolve().parent, "Lyric Studio"
URL, HIDDEN = "http://127.0.0.1:3000/", 0x08000000
AGAIN = "Use this icon again when it is finished."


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
        # Not answering: stopped, stuck, or still starting (a new version is built first, 1-2 minutes).
        age = ps("$p = Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' -and $_.CommandLine -match 'app-serve\\.mjs' } | Select-Object -First 1; if ($p) { [int]((Get-Date) - $p.CreationDate).TotalSeconds }").strip()
        return f"{NAME} is still starting. It opens by itself in a minute or two." if age.isdigit() and int(age) < 360 else ""
    if what := making(get("api/tasks")):
        return f"{NAME} is still working on {what}. {AGAIN}"
    # "working": requests at work, such as a send to the website. A page that is just loading is over in a moment.
    for _ in range(10):
        if not (health or {}).get("working"):
            return ""
        time.sleep(1)
        health = get("api/health", 5)
    return f"{NAME} is still sending or saving something. {AGAIN}"


def ps(script: str) -> str:
    return subprocess.run(["powershell", "-NoProfile", "-Command", script], capture_output=True, text=True, errors="replace", creationflags=HIDDEN).stdout


def say(text: str, icon: int = 0x40) -> None:
    ctypes.windll.user32.MessageBoxW(0, text, NAME, icon | 0x10000)


def forget_old_pid() -> None:
    """After the PC was switched off, logs\\lyric-studio.pid still names a number that another program may have now: Stop would end that one."""
    f = ROOT / "logs" / "lyric-studio.pid"
    pid = f.read_text().strip() if f.exists() else ""
    if pid and not (pid.isdigit() and "app-serve.mjs" in ps(f"(Get-CimInstance Win32_Process -Filter 'ProcessId={pid}').CommandLine")):
        f.unlink()


def close_windows() -> None:
    """Its own windows (the title is exactly the app's name; a browser tab adds the browser's), which still show the old page."""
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
    for h in found:
        user.PostMessageW(h, 0x10, 0, 0)
    if found:
        time.sleep(1.5)   # it can still save what was just typed


def run(name: str, *args: str) -> int:
    """One of the .cmd files, minimised like the Lyric Studio icon; no input (<nul), so a "pause" never keeps it waiting unseen.
    Not stdin=DEVNULL: from pythonw that gives the .cmd a broken output and its first "echo" ends it."""
    look = subprocess.STARTUPINFO()
    look.dwFlags, look.wShowWindow = subprocess.STARTF_USESHOWWINDOW, 7
    line = " ".join([f'"{ROOT / name}"', *args, "<nul"])
    return subprocess.run(f'cmd /d /s /c "{line}"', cwd=ROOT, startupinfo=look, creationflags=0x10).returncode


def main() -> int:
    if "--check" in sys.argv:
        print(busy() or "nothing to wait for")
        return 0
    lock = ctypes.WinDLL("kernel32", use_last_error=True)
    lock.CreateMutexW(None, False, "LyricStudioRestart")
    if ctypes.get_last_error() == 183:   # a second double-click while the first is at work
        return 0
    if why := busy():
        say(why)
        return 1
    close_windows()
    forget_old_pid()
    run("Stop Lyric Studio.cmd", "quiet")
    if run("Start Lyric Studio.cmd"):
        say(f"{NAME} did not start. Please tell Claude.", 0x10)
        return 1
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:   # no black window here: without this a fault would show nothing at all
        say(f"{NAME} was not restarted: {e!r}. Please tell Claude.", 0x10)
        sys.exit(1)
