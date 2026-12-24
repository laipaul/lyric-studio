"""The desktop icon "Restart Lyric Studio" (restart.pyw): it never stops the app while something is being made or sent."""
import importlib.machinery
import importlib.util
import json
import os
import time
from pathlib import Path

import pytest

FILE = Path(__file__).resolve().parents[3] / "restart.pyw"


@pytest.fixture
def r(tmp_path, monkeypatch):
    loader = importlib.machinery.SourceFileLoader("restart_icon", str(FILE))
    m = importlib.util.module_from_spec(importlib.util.spec_from_loader("restart_icon", loader))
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
