"""The one desktop icon of Lyric Studio (open.pyw): it opens, updates or un-sticks the app, and never stops work in progress."""
import importlib.machinery
import importlib.util
import json
import os
import sqlite3
import subprocess
import time
from pathlib import Path

import pytest

FILE = Path(__file__).resolve().parents[3] / "open.pyw"


@pytest.fixture
def r(tmp_path, monkeypatch):
    loader = importlib.machinery.SourceFileLoader("open_icon", str(FILE))
    m = importlib.util.module_from_spec(importlib.util.spec_from_loader("open_icon", loader))
    loader.exec_module(m)
    monkeypatch.setattr(m, "ROOT", tmp_path)
    monkeypatch.setattr(m.time, "sleep", lambda s: None)
    monkeypatch.setattr(m, "ps", lambda script: "")
    return m


def answers(m, monkeypatch, health, tasks=None):
    h = list(health)
    monkeypatch.setattr(m, "get", lambda path, timeout=15: (h.pop(0) if len(h) > 1 else h[0]) if path == "api/health" else tasks)


@pytest.mark.parametrize("tasks, words", [
    ({"runs": [{"status": "running", "title": "Wedding Day"}]}, "the videos of “Wedding Day”"),
    ({"terminal": [{"title": "Wedding Day"}]}, "the videos of “Wedding Day”"),
    ({"takes": [{"status": "running", "title": "Wedding Day"}]}, "a clip for “Wedding Day”"),
    ({"cards": [{"status": "running", "cardName": "Bride"}]}, "the pictures of “Bride”"),
    ({"bouquets": [{"status": "running", "name": "Winter roses"}]}, "the bouquet “Winter roses”"),
])
def test_waits_for_what_is_being_made(r, monkeypatch, tasks, words):
    answers(r, monkeypatch, [{"ok": True, "working": 0}], tasks)
    assert words in r.busy()


def test_finished_and_waiting_work_is_no_reason(r, monkeypatch):
    answers(r, monkeypatch, [{"ok": True}], {"runs": [{"status": "done"}, {"status": "queued"}], "takes": [{"status": "interrupted"}]})
    assert r.busy() == ""


def test_a_send_to_the_website_waits_but_a_page_loading_does_not(r, monkeypatch):
    answers(r, monkeypatch, [{"working": 1}], {})
    assert "sending or saving" in r.busy()
    answers(r, monkeypatch, [{"working": 1}, {"working": 0}], {})
    assert r.busy() == ""


def test_not_answering_restarts_unless_it_is_still_starting(r, monkeypatch):
    answers(r, monkeypatch, [None])
    assert r.busy() == ""
    monkeypatch.setattr(r, "ps", lambda script: "40\n")
    assert "still starting" in r.busy()
    monkeypatch.setattr(r, "ps", lambda script: "9000\n")
    assert r.busy() == ""


def test_an_update_in_progress(r, monkeypatch, tmp_path):
    answers(r, monkeypatch, [None])
    f = tmp_path / "logs" / "update-status.json"
    f.parent.mkdir()
    f.write_text(json.dumps({"state": "running"}))
    assert "being updated" in r.busy()
    os.utime(f, (time.time() - 3000,) * 2)
    assert r.busy() == ""
    f.write_text(json.dumps({"state": "done"}))
    assert r.busy() == ""


def test_an_old_process_number_is_forgotten_so_stop_never_ends_another_program(r, monkeypatch, tmp_path):
    f = tmp_path / "logs" / "lyric-studio.pid"
    f.parent.mkdir()
    f.write_text("20260\n")
    monkeypatch.setattr(r, "ps", lambda script: "node scripts/app-serve.mjs")
    r.forget_old_pid()
    assert f.exists()
    monkeypatch.setattr(r, "ps", lambda script: "notepad.exe")
    r.forget_old_pid()
    assert not f.exists()


def test_a_stuck_page_waits_for_a_video_still_being_made(r, monkeypatch, tmp_path):
    answers(r, monkeypatch, [None])
    monkeypatch.setattr(r, "ps", lambda script: "9000")
    (tmp_path / "workspace").mkdir()
    c = sqlite3.connect(tmp_path / "workspace" / "studio.db")
    c.execute("create table make_run (status text)")
    c.execute("insert into make_run values ('running')")
    c.commit()
    assert "still making a video" in r.busy()
    c.execute("update make_run set status = 'done'")
    c.commit()
    c.close()
    assert r.busy() == ""


@pytest.fixture
def did(r, monkeypatch):
    """The app is on, healthy and up to date; what the icon does is written down, nothing real is started."""
    d = []
    monkeypatch.setattr(r, "busy", lambda: "")
    monkeypatch.setattr(r, "new_version", lambda: False)
    monkeypatch.setattr(r, "serving", lambda: 9000)
    monkeypatch.setattr(r, "stuck", lambda: False)
    monkeypatch.setattr(r, "to_build", lambda: False)
    monkeypatch.setattr(r, "get", lambda path, timeout=15: {"build": "a"})
    monkeypatch.setattr(r, "update", lambda: d.append("update") or True)
    monkeypatch.setattr(r, "run", lambda name, *a: d.append(name.split()[0]) or 0)
    for f in ("say", "note"):
        monkeypatch.setattr(r, f, lambda text, icon=0: d.append(text))
    for f in ("show", "close_windows", "forget_old_pid"):
        monkeypatch.setattr(r, f, lambda f=f: d.append(f))
    monkeypatch.setattr(r.sys, "argv", ["open.pyw"])
    monkeypatch.setattr(r.ctypes, "get_last_error", lambda: 0)
    return d


def test_running_and_up_to_date_only_shows_the_window(r, did):
    assert r.main() == 0
    assert did == ["show"]


def test_a_new_version_is_installed_then_shown(r, did, monkeypatch):
    monkeypatch.setattr(r, "new_version", lambda: True)
    assert r.main() == 0
    assert "about 3 minutes" in did[0] and did[-2:] == ["update", "show"] and "Stop" not in did


def test_a_failed_update_opens_the_version_on_this_pc(r, did, monkeypatch):
    monkeypatch.setattr(r, "new_version", lambda: True)
    monkeypatch.setattr(r, "update", lambda: False)
    monkeypatch.setattr(r, "serving", lambda: None)   # the update had stopped it
    assert r.main() == 0
    assert did[-2:] == ["Start", "show"]


def test_stuck_is_restarted(r, did, monkeypatch):
    monkeypatch.setattr(r, "stuck", lambda: True)
    assert r.main() == 0
    assert [x for x in did if x in ("Stop", "Start", "show")] == ["Stop", "Start", "show"]


def test_code_not_built_yet_says_that_it_takes_a_while(r, did, monkeypatch):
    monkeypatch.setattr(r, "to_build", lambda: True)
    assert r.main() == 0
    assert "few minutes" in did[0] and did[-2:] == ["Start", "show"]


def test_work_in_progress_is_never_updated_or_restarted(r, did, monkeypatch):
    monkeypatch.setattr(r, "busy", lambda: "working")
    monkeypatch.setattr(r, "new_version", lambda: True)
    assert r.main() == 0
    assert did == ["show"]
    monkeypatch.setattr(r.sys, "argv", ["open.pyw", "--restart"])
    assert r.main() == 1
    assert did == ["show", "working"]


def test_new_version_only_when_it_simply_goes_on_top(r, monkeypatch, tmp_path):
    g = lambda cwd, *a: subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", *a], cwd=cwd, check=True, capture_output=True)
    hub, pc = tmp_path / "hub", tmp_path / "pc"
    hub.mkdir()
    g(hub, "init", "-q", "-b", "main")
    g(hub, "commit", "-q", "--allow-empty", "-m", "1")
    g(tmp_path, "clone", "-q", str(hub), str(pc))
    monkeypatch.setattr(r, "ROOT", pc)
    assert r.new_version() is False
    g(hub, "commit", "-q", "--allow-empty", "-m", "2")
    assert r.new_version() is True
    g(pc, "commit", "-q", "--allow-empty", "-m", "not sent yet")
    assert r.new_version() is False
    g(pc, "reset", "-q", "--hard", "HEAD~1")
    g(pc, "remote", "set-url", "origin", str(tmp_path / "no-internet"))
    assert r.new_version() is False
